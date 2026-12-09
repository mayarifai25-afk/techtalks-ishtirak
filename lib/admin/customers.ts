import { and, asc, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { customers } from "@/db/customer-table";
import { bills, meters, subscriptions, tariffs } from "@/db/ishtirak-tables";
import { users } from "@/db/schema";
import { HttpError, isUniqueViolation, likePattern, type Db } from "./util";

export type CustomerListQuery = { search?: string; status?: "ACTIVE" | "DEACTIVATED"; area?: string; page: number; pageSize: number };

export async function listCustomers(db: Db, q: CustomerListQuery) {
  const conds: SQL[] = [];
  if (q.search) {
    const p = likePattern(q.search);
    conds.push(or(ilike(customers.fullName, p), ilike(customers.phone, p), ilike(customers.address, p), ilike(customers.area, p))!);
  }
  if (q.status) conds.push(eq(customers.customerStatus, q.status));
  if (q.area) conds.push(eq(customers.area, q.area));
  const where = conds.length ? and(...conds) : undefined;

  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(customers).where(where);
  const items = await db
    .select({
      id: customers.id, fullName: customers.fullName, phone: customers.phone, address: customers.address,
      area: customers.area, customerStatus: customers.customerStatus, registrationDate: customers.registrationDate,
      meterCount: sql<number>`(select count(*)::int from ${meters} where ${meters.customerId} = ${customers.id})`,
    })
    .from(customers)
    .where(where)
    .orderBy(desc(customers.registrationDate), asc(customers.fullName), asc(customers.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  const areaRows = await db.selectDistinct({ area: customers.area }).from(customers).where(isNotNull(customers.area)).orderBy(asc(customers.area));
  return { items, total, page: q.page, pageSize: q.pageSize, areas: areaRows.map((r) => r.area as string) };
}

export async function createCustomer(db: Db, input: { fullName: string; phone: string; address: string; area?: string }) {
  try {
    const [row] = await db
      .insert(customers)
      .values({ fullName: input.fullName, phone: input.phone, address: input.address, area: input.area ?? null })
      .returning();
    return row;
  } catch (e) {
    if (isUniqueViolation(e)) throw new HttpError(409, "PHONE_EXISTS", { phone: "PHONE_EXISTS" });
    throw e;
  }
}

export async function updateCustomer(
  db: Db,
  id: string,
  input: { fullName?: string; phone?: string; address?: string; area?: string | null; customerStatus?: "ACTIVE" | "DEACTIVATED" },
) {
  const patch = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  try {
    return await db.transaction(async (tx) => {
      if (Object.keys(patch).length === 0) {
        const [row] = await tx.select().from(customers).where(eq(customers.id, id)).limit(1);
        if (!row) throw new HttpError(404, "NOT_FOUND");
        return row;
      }
      const [row] = await tx.update(customers).set(patch).where(eq(customers.id, id)).returning();
      if (!row) throw new HttpError(404, "NOT_FOUND");
      // A deactivated customer can no longer sign in; reactivation restores the login.
      // NOTE: `users` has no updated_at column in the schema, so it is not set here.
      if (input.customerStatus) {
        await tx
          .update(users)
          .set({ accountStatus: input.customerStatus })
          .where(eq(users.customerId, id));
      }
      return row;
    });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (isUniqueViolation(e)) throw new HttpError(409, "PHONE_EXISTS", { phone: "PHONE_EXISTS" });
    throw e;
  }
}

export async function getCustomerDetail(db: Db, id: string) {
  const [customer] = await db.select().from(customers).where(eq(customers.id, id)).limit(1);
  if (!customer) throw new HttpError(404, "NOT_FOUND");
  const meterRows = await db
    .select({
      id: meters.id, meterNumber: meters.meterNumber, meterStatus: meters.meterStatus,
      installationDate: meters.installationDate, tariffName: tariffs.tariffName,
    })
    .from(meters)
    .leftJoin(subscriptions, and(eq(subscriptions.meterId, meters.id), eq(subscriptions.subscriptionStatus, "ACTIVE")))
    .leftJoin(tariffs, eq(tariffs.id, subscriptions.tariffId))
    .where(eq(meters.customerId, id))
    .orderBy(desc(meters.createdAt));
  const billRows = await db
    .select({
      id: bills.id, billingPeriod: bills.billingPeriod, consumptionKwh: bills.consumptionKwh,
      amount: bills.amount, billStatus: bills.billStatus, dueDate: bills.dueDate, meterNumber: meters.meterNumber,
    })
    .from(bills)
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .where(eq(meters.customerId, id))
    .orderBy(desc(bills.billingPeriod), desc(bills.issueDate))
    .limit(12);
  return { customer, meters: meterRows, bills: billRows };
}