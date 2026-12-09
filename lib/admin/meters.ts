import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { customers } from "@/db/customer-table";
import { meterReadings, meters, subscriptions, tariffs } from "@/db/ishtirak-tables";
import { getCurrentTariff } from "./tariffs";
import { HttpError, isUniqueViolation, likePattern, pgError, todayBeirut, type Db } from "./util";

export type Install = { meterNumber: string; baselineReading: string; installationDate: string };
export type MeterListQuery = { search?: string; status?: "AWAITING_INSTALLATION" | "INSTALLED" | "INACTIVE"; page: number; pageSize: number };

const dupMeter = (e: unknown) => {
  if (!isUniqueViolation(e)) return;
  const c = pgError(e).constraint ?? "";
  throw new HttpError(409, c.includes("meter_number") ? "METER_EXISTS" : "CONFLICT", c.includes("meter_number") ? { meterNumber: "METER_EXISTS" } : undefined);
};

/** Marks the meter installed, writes the photo-less baseline reading, and starts the subscription. */
async function applyInstall(tx: Db, adminId: string, meterId: string, i: Install) {
  const tariff = await getCurrentTariff(tx);
  if (!tariff) throw new HttpError(422, "NO_ACTIVE_TARIFF");
  await tx
    .update(meters)
    .set({
      meterNumber: i.meterNumber, baselineReading: i.baselineReading, installationDate: i.installationDate,
      installedBy: adminId, meterStatus: "INSTALLED",
    })
    .where(eq(meters.id, meterId));
  await tx.insert(meterReadings).values({
    meterId, readingValue: i.baselineReading, readingDate: i.installationDate,
    isBaseline: true, status: "ACCEPTED", submittedBy: adminId,
  });
  await tx.insert(subscriptions).values({ meterId, tariffId: tariff.id, startDate: i.installationDate });
}

async function activeCustomer(tx: Db, customerId: string) {
  const [c] = await tx.select({ id: customers.id, status: customers.customerStatus }).from(customers).where(eq(customers.id, customerId)).limit(1);
  if (!c) throw new HttpError(404, "NOT_FOUND", { customerId: "NOT_FOUND" });
  if (c.status !== "ACTIVE") throw new HttpError(422, "CUSTOMER_INACTIVE", { customerId: "CUSTOMER_INACTIVE" });
}

export async function registerMeter(db: Db, adminId: string, input: { customerId: string; meterType?: string; install?: Install }) {
  try {
    return await db.transaction(async (tx) => {
      await activeCustomer(tx, input.customerId);
      const [m] = await tx.insert(meters).values({ customerId: input.customerId, meterType: input.meterType ?? null }).returning();
      if (input.install) await applyInstall(tx, adminId, m.id, input.install);
      return m.id;
    });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    dupMeter(e);
    throw e;
  }
}

export async function updateMeter(
  db: Db,
  adminId: string,
  id: string,
  input: { customerId?: string; meterType?: string | null; action?: "INSTALL" | "DEACTIVATE" | "REACTIVATE"; install?: Install },
) {
  try {
    await db.transaction(async (tx) => {
      const [m] = await tx.select().from(meters).where(eq(meters.id, id)).for("update").limit(1);
      if (!m) throw new HttpError(404, "NOT_FOUND");
      const today = todayBeirut();

      if (input.customerId !== undefined && input.customerId !== m.customerId) {
        const [{ n }] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(meterReadings)
          .where(and(eq(meterReadings.meterId, id), eq(meterReadings.isBaseline, false)));
        if (n > 0) throw new HttpError(422, "HAS_HISTORY", { customerId: "HAS_HISTORY" });
        await activeCustomer(tx, input.customerId);
        await tx.update(meters).set({ customerId: input.customerId }).where(eq(meters.id, id));
      }
      if (input.meterType !== undefined) await tx.update(meters).set({ meterType: input.meterType }).where(eq(meters.id, id));

      if (input.action === "INSTALL") {
        if (m.meterStatus !== "AWAITING_INSTALLATION") throw new HttpError(422, "BAD_STATE");
        if (!input.install) throw new HttpError(400, "VALIDATION", { meterNumber: "REQUIRED" });
        await applyInstall(tx, adminId, id, input.install);
      } else if (input.action === "DEACTIVATE") {
        if (m.meterStatus === "INACTIVE") throw new HttpError(422, "BAD_STATE");
        await tx
          .update(subscriptions)
          .set({ subscriptionStatus: "ENDED", endDate: sql`greatest(${subscriptions.startDate}, ${today}::date)` })
          .where(and(eq(subscriptions.meterId, id), eq(subscriptions.subscriptionStatus, "ACTIVE")));
        await tx.update(meters).set({ meterStatus: "INACTIVE" }).where(eq(meters.id, id));
      } else if (input.action === "REACTIVATE") {
        if (m.meterStatus !== "INACTIVE") throw new HttpError(422, "BAD_STATE");
        const installed = m.meterNumber !== null && m.baselineReading !== null && m.installationDate !== null && m.installedBy !== null;
        await activeCustomer(tx, m.customerId);
        if (installed) {
          const tariff = await getCurrentTariff(tx);
          if (!tariff) throw new HttpError(422, "NO_ACTIVE_TARIFF");
          await tx.update(meters).set({ meterStatus: "INSTALLED" }).where(eq(meters.id, id));
          await tx.insert(subscriptions).values({ meterId: id, tariffId: tariff.id, startDate: today });
        } else {
          await tx.update(meters).set({ meterStatus: "AWAITING_INSTALLATION" }).where(eq(meters.id, id));
        }
      }
    });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    dupMeter(e);
    throw e;
  }
}

const currentReading = sql<string | null>`coalesce((select r.reading_value from meter_readings r where r.meter_id = ${meters.id} and r.status in ('ACCEPTED','APPROVED') order by r.reading_date desc, r.created_at desc limit 1), ${meters.baselineReading})`;
const lastReadingDate = sql<string | null>`(select r.reading_date from meter_readings r where r.meter_id = ${meters.id} and r.status in ('ACCEPTED','APPROVED') order by r.reading_date desc, r.created_at desc limit 1)`;

export async function listMeters(db: Db, q: MeterListQuery) {
  const conds: SQL[] = [];
  if (q.search) {
    const p = likePattern(q.search);
    conds.push(or(ilike(meters.meterNumber, p), ilike(customers.fullName, p))!);
  }
  if (q.status) conds.push(eq(meters.meterStatus, q.status));
  const where = conds.length ? and(...conds) : undefined;

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(meters)
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(where);
  const items = await db
    .select({
      id: meters.id, meterNumber: meters.meterNumber, meterType: meters.meterType, meterStatus: meters.meterStatus,
      customerId: customers.id, customerName: customers.fullName, tariffName: tariffs.tariffName,
      currentReading: currentReading, lastReadingDate: lastReadingDate,
    })
    .from(meters)
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .leftJoin(subscriptions, and(eq(subscriptions.meterId, meters.id), eq(subscriptions.subscriptionStatus, "ACTIVE")))
    .leftJoin(tariffs, eq(tariffs.id, subscriptions.tariffId))
    .where(where)
    .orderBy(desc(meters.createdAt), asc(meters.id))
    .limit(q.pageSize)
    .offset((q.page - 1) * q.pageSize);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function getMeterDetail(db: Db, id: string) {
  const [row] = await db
    .select({
      id: meters.id, meterNumber: meters.meterNumber, meterType: meters.meterType, meterStatus: meters.meterStatus,
      installationDate: meters.installationDate, baselineReading: meters.baselineReading,
      customerId: customers.id, customerName: customers.fullName, customerPhone: customers.phone,
    })
    .from(meters)
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(eq(meters.id, id))
    .limit(1);
  if (!row) throw new HttpError(404, "NOT_FOUND");
  const [subscription] = await db
    .select({ id: subscriptions.id, startDate: subscriptions.startDate, tariffName: tariffs.tariffName, pricePerKwh: tariffs.pricePerKwh, fixedFee: tariffs.fixedFee })
    .from(subscriptions)
    .innerJoin(tariffs, eq(tariffs.id, subscriptions.tariffId))
    .where(and(eq(subscriptions.meterId, id), eq(subscriptions.subscriptionStatus, "ACTIVE")))
    .limit(1);
  const readings = await db
    .select({
      id: meterReadings.id, readingValue: meterReadings.readingValue, readingDate: meterReadings.readingDate,
      status: meterReadings.status, isBaseline: meterReadings.isBaseline,
    })
    .from(meterReadings)
    .where(and(eq(meterReadings.meterId, id), inArray(meterReadings.status, ["ACCEPTED", "APPROVED", "FLAGGED"])))
    .orderBy(desc(meterReadings.readingDate), desc(meterReadings.createdAt))
    .limit(12);
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(meterReadings)
    .where(and(eq(meterReadings.meterId, id), eq(meterReadings.isBaseline, false)));
  return { meter: row, subscription: subscription ?? null, readings, hasReadings: n > 0 };
}
