import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { customers } from "@/db/customer-table";
import { meters, subscriptions, tariffs } from "@/db/ishtirak-tables";
import { getCurrentTariff } from "./tariffs";
import { HttpError, isUniqueViolation, likePattern, todayBeirut, type Db } from "./util";

export type SubscriptionListQuery = { search?: string; status?: "ACTIVE" | "ENDED"; page: number; pageSize: number };

export async function listSubscriptions(db: Db, q: SubscriptionListQuery) {
  const conds: SQL[] = [];
  if (q.search) {
    const p = likePattern(q.search);
    conds.push(or(ilike(meters.meterNumber, p), ilike(customers.fullName, p))!);
  }
  if (q.status) conds.push(eq(subscriptions.subscriptionStatus, q.status));
  const where = conds.length ? and(...conds) : undefined;
  const base = db
    .select({ n: sql<number>`count(*)::int` })
    .from(subscriptions)
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(where);
  const [{ n: total }] = await base;
  const items = await db
    .select({
      id: subscriptions.id, startDate: subscriptions.startDate, endDate: subscriptions.endDate,
      status: subscriptions.subscriptionStatus, meterId: meters.id, meterNumber: meters.meterNumber,
      customerName: customers.fullName, tariffName: tariffs.tariffName,
      pricePerKwh: tariffs.pricePerKwh, fixedFee: tariffs.fixedFee,
    })
    .from(subscriptions)
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .innerJoin(tariffs, eq(tariffs.id, subscriptions.tariffId))
    .where(where)
    .orderBy(desc(subscriptions.startDate), asc(subscriptions.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);

  // Installed meters that are not being billed (no ACTIVE subscription): the Admin can start one.
  const unsubscribed = await db
    .select({ meterId: meters.id, meterNumber: meters.meterNumber, customerName: customers.fullName })
    .from(meters)
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(and(
      eq(meters.meterStatus, "INSTALLED"),
      sql`not exists (select 1 from ${subscriptions} s where s.meter_id = ${meters.id} and s.subscription_status = 'ACTIVE')`,
    ))
    .orderBy(asc(meters.meterNumber))
    .limit(50);
  return { items, total, page: q.page, pageSize: q.pageSize, unsubscribed };
}

export async function startSubscription(db: Db, meterId: string) {
  try {
    return await db.transaction(async (tx) => {
      const [m] = await tx.select().from(meters).where(eq(meters.id, meterId)).for("update").limit(1);
      if (!m) throw new HttpError(404, "NOT_FOUND");
      if (m.meterStatus !== "INSTALLED") throw new HttpError(422, "BAD_STATE");
      const tariff = await getCurrentTariff(tx);
      if (!tariff) throw new HttpError(422, "NO_ACTIVE_TARIFF");
      const [s] = await tx.insert(subscriptions).values({
  meterId,
  tariffId: tariff.id,
  startDate: todayBeirut(),
  subscriptionStatus: "ACTIVE",
}).returning();
    });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (isUniqueViolation(e)) throw new HttpError(409, "CONFLICT");
    throw e;
  }
}

export async function endSubscription(db: Db, id: string) {
  const today = todayBeirut();
  const [s] = await db
    .update(subscriptions)
    .set({ subscriptionStatus: "ENDED", endDate: sql`greatest(${subscriptions.startDate}, ${today}::date)` })
    .where(and(eq(subscriptions.id, id), eq(subscriptions.subscriptionStatus, "ACTIVE")))
    .returning();
  if (!s) {
    const [exists] = await db.select({ id: subscriptions.id }).from(subscriptions).where(eq(subscriptions.id, id)).limit(1);
    throw new HttpError(exists ? 422 : 404, exists ? "BAD_STATE" : "NOT_FOUND");
  }
  return s;
}
