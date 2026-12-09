import "server-only";
import { randomUUID } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  notExists,
  isNull,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { ApiError } from "./api";
import { db } from "./db";
import {
  addCalendarDays,
  billingPeriodFromDate,
  calculateBillAmount,
  calculateConsumption,
  tariffIsEffectiveOn,
} from "./billing-domain";
import { areReadingsApprovedForBilling } from "./reading-domain";
import {
  bills,
  customers,
  meterReadings,
  meters,
  payments,
  subscriptions,
  tariffs,
  users,
} from "@/db/schema";
import type { billingListQuery } from "./validation";
import type { z } from "zod";

type BillingTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type BillingQuery = z.infer<typeof billingListQuery>;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function previousApprovedReadingIdSql() {
  return sql<string | null>`(
    SELECT prior.id
    FROM meter_readings AS prior
    WHERE prior.meter_id = ${meterReadings.meterId}
      AND prior.status = 'APPROVED'
      AND prior.reading_date < ${meterReadings.readingDate}
    ORDER BY prior.reading_date DESC, prior.created_at DESC
    LIMIT 1
  )`;
}

function previousApprovedReadingValueSql() {
  return sql<string | null>`(
    SELECT prior.reading_value
    FROM meter_readings AS prior
    WHERE prior.meter_id = ${meterReadings.meterId}
      AND prior.status = 'APPROVED'
      AND prior.reading_date < ${meterReadings.readingDate}
    ORDER BY prior.reading_date DESC, prior.created_at DESC
    LIMIT 1
  )`;
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (
      typeof current === "object" &&
      "code" in current &&
      current.code === "23505"
    ) {
      return true;
    }
    current =
      typeof current === "object" && "cause" in current
        ? current.cause
        : undefined;
  }
  return false;
}

function billConditions(query: BillingQuery): SQL[] {
  const conditions: SQL[] = [];
  if (query.search) {
    const pattern = `%${escapeLike(query.search)}%`;
    conditions.push(
      or(
        ilike(customers.fullName, pattern),
        ilike(meters.meterNumber, pattern),
        sql`${bills.id}::text ILIKE ${pattern}`,
      )!,
    );
  }
  if (query.customerId) conditions.push(eq(customers.id, query.customerId));
  if (query.billingPeriod) {
    conditions.push(eq(bills.billingPeriod, `${query.billingPeriod}-01`));
  }
  if (query.status) conditions.push(eq(bills.billStatus, query.status));
  return conditions;
}

function activePaymentAmountSql() {
  return sql`coalesce((
    select sum(${payments.amountPaid})
    from ${payments}
    where ${payments.billId} = ${bills.id}
      and ${payments.voidedAt} is null
      and ${payments.paymentMethod} = 'CASH'
  ), 0)`;
}

export async function getBillingStats() {
  const [stats] = await db
    .select({
      total: count(),
      unpaid: sql<number>`count(*) filter (where ${bills.billStatus} = 'UNPAID')::int`,
      paid: sql<number>`count(*) filter (where ${bills.billStatus} = 'PAID')::int`,
      totalAmount: sql<string>`coalesce(sum(${bills.amount}), 0)::text`,
      outstandingAmount: sql<string>`coalesce(sum(${bills.amount}) filter (where ${bills.billStatus} = 'UNPAID'), 0)::text`,
      paidAmount: sql<string>`coalesce(sum(${bills.amount}) filter (where ${bills.billStatus} = 'PAID'), 0)::text`,
    })
    .from(bills);

  return stats;
}

export async function listBills(query: BillingQuery) {
  const conditions = billConditions(query);
  const where = conditions.length ? and(...conditions) : undefined;
  const [[{ total }], items, customersWithBills] = await Promise.all([
    db
      .select({ total: count() })
      .from(bills)
      .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
      .innerJoin(meters, eq(meters.id, subscriptions.meterId))
      .innerJoin(customers, eq(customers.id, meters.customerId))
      .where(where),
    db
      .select({
        id: bills.id,
        billingPeriod: bills.billingPeriod,
        consumptionKwh: bills.consumptionKwh,
        pricePerKwhSnapshot: bills.pricePerKwhSnapshot,
        fixedFeeSnapshot: bills.fixedFeeSnapshot,
        amount: bills.amount,
        issueDate: bills.issueDate,
        dueDate: bills.dueDate,
        billStatus: bills.billStatus,
        paidAmount: sql<string>`${activePaymentAmountSql()}::text`,
        remainingAmount: sql<string>`(${bills.amount} - ${activePaymentAmountSql()})::text`,
        customerId: customers.id,
        customerName: customers.fullName,
        meterId: meters.id,
        meterNumber: meters.meterNumber,
      })
      .from(bills)
      .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
      .innerJoin(meters, eq(meters.id, subscriptions.meterId))
      .innerJoin(customers, eq(customers.id, meters.customerId))
      .where(where)
      .orderBy(desc(bills.issueDate), desc(bills.billingPeriod), asc(bills.id))
      .limit(query.pageSize)
      .offset((query.page - 1) * query.pageSize),
    db
      .selectDistinct({
        id: customers.id,
        fullName: customers.fullName,
      })
      .from(bills)
      .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
      .innerJoin(meters, eq(meters.id, subscriptions.meterId))
      .innerJoin(customers, eq(customers.id, meters.customerId))
      .orderBy(asc(customers.fullName)),
  ]);

  return {
    items: items.map((item) => ({
      ...item,
      billingPeriod: item.billingPeriod.slice(0, 7),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    customers: customersWithBills,
  };
}

export async function listBillGenerationOptions() {
  const activeSubscription = alias(subscriptions, "generation_subscription");
  const otherActiveSubscription = alias(
    subscriptions,
    "other_generation_subscription",
  );
  const effectiveTariff = alias(tariffs, "generation_tariff");
  const period = sql`date_trunc('month', ${meterReadings.readingDate})::date`;

  const items = await db
    .select({
      id: meterReadings.id,
      readingDate: meterReadings.readingDate,
      readingValue: meterReadings.readingValue,
      previousReadingId: previousApprovedReadingIdSql(),
      previousReadingValue: previousApprovedReadingValueSql(),
      customerName: customers.fullName,
      meterNumber: meters.meterNumber,
    })
    .from(meterReadings)
    .innerJoin(meters, eq(meters.id, meterReadings.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .innerJoin(
      activeSubscription,
      and(
        eq(activeSubscription.meterId, meters.id),
        eq(activeSubscription.subscriptionStatus, "ACTIVE"),
      ),
    )
    .innerJoin(
      effectiveTariff,
      and(
        eq(effectiveTariff.id, activeSubscription.tariffId),
        lte(effectiveTariff.effectiveFrom, meterReadings.readingDate),
        or(
          isNull(effectiveTariff.effectiveTo),
          gte(effectiveTariff.effectiveTo, meterReadings.readingDate),
        ),
      ),
    )
    .where(
      and(
        eq(meterReadings.status, "APPROVED"),
        sql`${previousApprovedReadingIdSql()} IS NOT NULL`,
        sql`${meterReadings.readingValue} >= ${previousApprovedReadingValueSql()}`,
        notExists(
          db
            .select({ id: otherActiveSubscription.id })
            .from(otherActiveSubscription)
            .where(
              and(
                eq(otherActiveSubscription.meterId, meters.id),
                eq(otherActiveSubscription.subscriptionStatus, "ACTIVE"),
                sql`${otherActiveSubscription.id} <> ${activeSubscription.id}`,
              ),
            ),
        ),
        notExists(
          db
            .select({ id: bills.id })
            .from(bills)
            .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
            .where(
              and(
                eq(subscriptions.meterId, meters.id),
                eq(bills.billingPeriod, period),
              ),
            ),
        ),
      ),
    )
    .orderBy(desc(meterReadings.readingDate), asc(customers.fullName));

  return {
    items: items.map((item) => ({
      ...item,
      billingPeriod: item.readingDate.slice(0, 7),
    })),
  };
}

export async function listUnpaidBillOptions(search?: string) {
  const conditions: SQL[] = [
    eq(bills.billStatus, "UNPAID"),
    notExists(
      db
        .select({ id: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.billId, bills.id),
            isNull(payments.voidedAt),
          ),
        ),
    ),
  ];

  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    conditions.push(
      or(
        ilike(customers.fullName, pattern),
        ilike(meters.meterNumber, pattern),
        sql`${bills.id}::text ILIKE ${pattern}`,
      )!,
    );
  }

  const items = await db
    .select({
      id: bills.id,
      billingPeriod: bills.billingPeriod,
      amount: bills.amount,
      customerName: customers.fullName,
    })
    .from(bills)
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(and(...conditions))
    .orderBy(desc(bills.issueDate), desc(bills.billingPeriod), asc(bills.id))
    .limit(50);

  return {
    items: items.map((item) => ({
      ...item,
      billingPeriod: item.billingPeriod.slice(0, 7),
    })),
  };
}

export async function getBillDetails(id: string) {
  const currentReading = alias(meterReadings, "current_reading");
  const previousReading = alias(meterReadings, "previous_reading");
  const [bill] = await db
    .select({
      id: bills.id,
      billingPeriod: bills.billingPeriod,
      consumptionKwh: bills.consumptionKwh,
      pricePerKwhSnapshot: bills.pricePerKwhSnapshot,
      fixedFeeSnapshot: bills.fixedFeeSnapshot,
      amount: bills.amount,
      issueDate: bills.issueDate,
      dueDate: bills.dueDate,
      billStatus: bills.billStatus,
      customerId: customers.id,
      customerName: customers.fullName,
      customerPhone: customers.phone,
      customerAddress: customers.address,
      customerArea: customers.area,
      meterId: meters.id,
      meterNumber: meters.meterNumber,
      meterType: meters.meterType,
      meterStatus: meters.meterStatus,
      installationDate: meters.installationDate,
      currentReadingId: bills.currentReadingId,
      currentReadingDate: currentReading.readingDate,
      currentReadingValue: currentReading.readingValue,
      previousReadingId: bills.previousReadingId,
      previousReadingDate: previousReading.readingDate,
      previousReadingValue: previousReading.readingValue,
      paidAmount: sql<string>`${activePaymentAmountSql()}::text`,
      remainingAmount: sql<string>`(${bills.amount} - ${activePaymentAmountSql()})::text`,
    })
    .from(bills)
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .leftJoin(currentReading, eq(currentReading.id, bills.currentReadingId))
    .leftJoin(previousReading, eq(previousReading.id, bills.previousReadingId))
    .where(eq(bills.id, id))
    .limit(1);

  if (!bill) throw new ApiError(404, "NOT_FOUND", "Bill not found.");

  const payments = await getBillPaymentHistory(id);
  return {
    bill: {
      ...bill,
      billingPeriod: bill.billingPeriod.slice(0, 7),
    },
    payments,
  };
}

export async function getBillPaymentHistory(billId: string) {
  const recorder = alias(users, "recorded_by");
  const voider = alias(users, "voided_by");
  const [bill] = await db
    .select({ id: bills.id })
    .from(bills)
    .where(eq(bills.id, billId))
    .limit(1);
  if (!bill) throw new ApiError(404, "NOT_FOUND", "Bill not found.");

  return db
    .select({
      id: payments.id,
      amountPaid: payments.amountPaid,
      paymentDate: payments.paymentDate,
      paymentMethod: payments.paymentMethod,
      recordedByName: recorder.fullName,
      voidedAt: payments.voidedAt,
      voidReason: payments.voidReason,
      voidedByName: voider.fullName,
    })
    .from(payments)
    .leftJoin(recorder, eq(recorder.id, payments.recordedBy))
    .leftJoin(voider, eq(voider.id, payments.voidedBy))
    .where(eq(payments.billId, billId))
    .orderBy(desc(payments.paymentDate));
}

export async function generateBillForApprovedReading(
  tx: BillingTransaction,
  input: {
    id: string;
    meterId: string;
    readingDate: string;
    readingValue: string;
    currentStatus: string;
    previous: { id: string; readingValue: string; status: string } | null;
  },
) {
  if (input.currentStatus !== "APPROVED") {
    throw new ApiError(
      409,
      "READING_NOT_APPROVED",
      "The current reading must be approved before billing.",
    );
  }

  if (!input.previous) {
    return { generated: false as const, reason: "BASELINE" as const };
  }

  if (
    !areReadingsApprovedForBilling(
      input.currentStatus,
      input.previous.status,
    )
  ) {
    throw new ApiError(
      409,
      "READING_NOT_APPROVED",
      "Both readings must be approved before billing.",
    );
  }

  const consumptionKwh = calculateConsumption(
    input.readingValue,
    input.previous.readingValue,
  );
  if (consumptionKwh === null) {
    return { generated: false as const, reason: "BASELINE" as const };
  }

  const [subscription, ...extraSubscriptions] = await tx
    .select({
      id: subscriptions.id,
      tariffId: subscriptions.tariffId,
    })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.meterId, input.meterId),
        eq(subscriptions.subscriptionStatus, "ACTIVE"),
      ),
    )
    .limit(2);
  if (extraSubscriptions.length) {
    throw new ApiError(
      409,
      "AMBIGUOUS_ACTIVE_SUBSCRIPTION",
      "This meter has multiple active subscriptions; no bill was created.",
    );
  }
  if (!subscription) {
    return { generated: false as const, reason: "NO_ACTIVE_SUBSCRIPTION" as const };
  }

  const billingPeriod = billingPeriodFromDate(input.readingDate);
  const [existingBill] = await tx
    .select({ id: bills.id })
    .from(bills)
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .where(
      and(
        eq(subscriptions.meterId, input.meterId),
        eq(bills.billingPeriod, billingPeriod),
      ),
    )
    .limit(1);
  if (existingBill) {
    return { generated: false as const, reason: "METER_MONTH_ALREADY_BILLED" as const };
  }

  const [tariff] = await tx
    .select({
      id: tariffs.id,
      pricePerKwh: tariffs.pricePerKwh,
      fixedFee: tariffs.fixedFee,
      effectiveFrom: tariffs.effectiveFrom,
      effectiveTo: tariffs.effectiveTo,
    })
    .from(tariffs)
    .where(
      and(
        eq(tariffs.id, subscription.tariffId),
        lte(tariffs.effectiveFrom, input.readingDate),
        or(
          isNull(tariffs.effectiveTo),
          gte(tariffs.effectiveTo, input.readingDate),
        ),
      ),
    )
    .limit(1);
  if (
    !tariff ||
    !tariffIsEffectiveOn(
      input.readingDate,
      tariff.effectiveFrom,
      tariff.effectiveTo,
    )
  ) {
    throw new ApiError(
      409,
      "TARIFF_NOT_EFFECTIVE",
      "The subscription tariff was not effective on the reading date.",
    );
  }

  const amount = calculateBillAmount(
    consumptionKwh,
    tariff.pricePerKwh,
    tariff.fixedFee,
  );
  const issueDate = new Date().toISOString().slice(0, 10);
  const dueDate = addCalendarDays(issueDate, 10);
  const [created] = await tx
    .insert(bills)
    .values({
      id: randomUUID(),
      subscriptionId: subscription.id,
      billingPeriod,
      currentReadingId: input.id,
      previousReadingId: input.previous.id,
      consumptionKwh,
      pricePerKwhSnapshot: tariff.pricePerKwh,
      fixedFeeSnapshot: tariff.fixedFee,
      amount,
      issueDate,
      dueDate,
      billStatus: "UNPAID",
    })
    .returning({ id: bills.id });

  return {
    generated: true as const,
    id: created.id,
    billingPeriod,
    consumptionKwh,
    amount,
    pricePerKwhSnapshot: tariff.pricePerKwh,
    fixedFeeSnapshot: tariff.fixedFee,
  };
}

export async function generateBillForApprovedReadingById(readingId: string) {
  try {
    return await db.transaction(async (tx) => {
      const [reference] = await tx
        .select({ meterId: meterReadings.meterId })
        .from(meterReadings)
        .where(eq(meterReadings.id, readingId))
        .limit(1);
      if (!reference) {
        throw new ApiError(404, "NOT_FOUND", "Reading not found.");
      }

      const [meter] = await tx
        .select({ id: meters.id })
        .from(meters)
        .where(eq(meters.id, reference.meterId))
        .for("update")
        .limit(1);
      if (!meter) throw new ApiError(404, "NOT_FOUND", "Meter not found.");

      const [reading] = await tx
        .select({
          id: meterReadings.id,
          meterId: meterReadings.meterId,
          readingDate: meterReadings.readingDate,
          readingValue: meterReadings.readingValue,
          status: meterReadings.status,
        })
        .from(meterReadings)
        .where(eq(meterReadings.id, readingId))
        .for("update")
        .limit(1);
      if (!reading) {
        throw new ApiError(404, "NOT_FOUND", "Reading not found.");
      }
      if (reading.status !== "APPROVED") {
        throw new ApiError(
          409,
          "READING_NOT_APPROVED",
          "Only approved readings can generate bills.",
        );
      }

      const [previous] = await tx
        .select({
          id: meterReadings.id,
          readingValue: meterReadings.readingValue,
          status: meterReadings.status,
        })
        .from(meterReadings)
        .where(
          and(
            eq(meterReadings.meterId, reading.meterId),
            eq(meterReadings.status, "APPROVED"),
            lt(meterReadings.readingDate, reading.readingDate),
          ),
        )
        .orderBy(desc(meterReadings.readingDate), desc(meterReadings.createdAt))
        .limit(1);
      if (!previous) {
        throw new ApiError(
          409,
          "BASELINE_READING",
          "A baseline reading cannot generate a bill.",
        );
      }

      const result = await generateBillForApprovedReading(tx, {
        ...reading,
        currentStatus: reading.status,
        previous,
      });
      if (!result.generated) {
        const code =
          result.reason === "NO_ACTIVE_SUBSCRIPTION"
            ? "NO_ACTIVE_SUBSCRIPTION"
            : result.reason === "METER_MONTH_ALREADY_BILLED"
              ? "METER_MONTH_ALREADY_BILLED"
              : "BASELINE_READING";
        throw new ApiError(409, code, "This reading is not eligible for billing.");
      }
      return result;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(
        409,
        "METER_MONTH_ALREADY_BILLED",
        "A bill already exists for this meter and billing month.",
      );
    }
    throw error;
  }
}

// Exact money math from main, kept in its own file.
export { computeBillAmount, computeConsumption, billingPeriod, dueDate } from "./billing-money";
