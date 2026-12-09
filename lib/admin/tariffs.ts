import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { tariffs, subscriptions } from "@/db/ishtirak-tables";
import { users } from "@/db/schema";
import { addDays, HttpError, isUniqueViolation, todayBeirut, type Db } from "./util";

export async function getCurrentTariff(db: Db) {
  const [row] = await db.select().from(tariffs).where(isNull(tariffs.effectiveTo)).limit(1);
  return row ?? null;
}

export async function getTariffOverview(db: Db) {
  const current = await getCurrentTariff(db);
  const history = await db
    .select({
      id: tariffs.id, tariffName: tariffs.tariffName, pricePerKwh: tariffs.pricePerKwh,
      fixedFee: tariffs.fixedFee, effectiveFrom: tariffs.effectiveFrom, effectiveTo: tariffs.effectiveTo,
      description: tariffs.description, createdAt: tariffs.createdAt, createdByName: users.fullName,
    })
    .from(tariffs)
    .innerJoin(users, eq(users.id, tariffs.createdBy))
    .orderBy(desc(tariffs.effectiveFrom), desc(tariffs.createdAt));
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(subscriptions)
    .where(eq(subscriptions.subscriptionStatus, "ACTIVE"));
  return { current, history, activeSubscriptions: n };
}

/**
 * Edit = new version. In ONE transaction: lock the current tariff, close it, insert the new
 * one (effective today) and move every ACTIVE subscription to it. Issued bills keep their
 * own snapshot, so they never change.
 */
export async function createTariffVersion(
  db: Db,
  adminId: string,
  input: { tariffName: string; pricePerKwh: string; fixedFee: string; description?: string },
) {
  const today = todayBeirut();
  try {
    return await db.transaction(async (tx) => {
      const [current] = await tx.select().from(tariffs).where(isNull(tariffs.effectiveTo)).for("update").limit(1);
      if (current) {
        const same =
          Number(current.pricePerKwh) === Number(input.pricePerKwh) &&
          Number(current.fixedFee) === Number(input.fixedFee);
        if (same) throw new HttpError(422, "NO_CHANGE");
        const closeOn = addDays(today, -1) < current.effectiveFrom ? current.effectiveFrom : addDays(today, -1);
        await tx.update(tariffs).set({ effectiveTo: closeOn }).where(eq(tariffs.id, current.id));
      }
      const [created] = await tx
        .insert(tariffs)
        .values({
          tariffName: input.tariffName,
          pricePerKwh: input.pricePerKwh,
          fixedFee: input.fixedFee,
          description: input.description ?? null,
          effectiveFrom: today,
          createdBy: adminId,
        })
        .returning();
      const moved = await tx
        .update(subscriptions)
        .set({ tariffId: created.id })
        .where(and(eq(subscriptions.subscriptionStatus, "ACTIVE")))
        .returning({ id: subscriptions.id });
      return { tariff: created, movedSubscriptions: moved.length };
    });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (isUniqueViolation(e)) throw new HttpError(409, "CONFLICT");
    throw e;
  }
}

