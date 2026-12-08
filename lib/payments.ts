import "server-only";
import { randomUUID } from "node:crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  isNull,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { ApiError } from "./api";
import { db } from "./db";
import {
  bills,
  customers,
  meters,
  payments,
  subscriptions,
  users,
  workers,
} from "@/db/schema";
import {
  calculatePaymentBalance,
  paymentAmountMatchesBill,
} from "./payment-domain";
import {
  validateFullCashPayment,
  validatePaymentVoid,
} from "./billing-domain";
import type { cashPaymentSchema, paymentListQuery } from "./validation";
import type { z } from "zod";

type CashPaymentInput = z.infer<typeof cashPaymentSchema>;
type PaymentQuery = z.infer<typeof paymentListQuery>;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, "\\$&");

function activePaymentAmountSql() {
  return sql`coalesce((
    select sum(${payments.amountPaid})
    from ${payments}
    where ${payments.billId} = ${bills.id}
      and ${payments.voidedAt} is null
      and ${payments.paymentMethod} = 'CASH'
  ), 0)`;
}

function paymentConditions(query: PaymentQuery): SQL[] {
  const conditions: SQL[] = [eq(payments.paymentMethod, "CASH")];
  if (query.search) {
    const pattern = `%${escapeLike(query.search)}%`;
    conditions.push(
      or(
        ilike(customers.fullName, pattern),
        sql`${bills.id}::text ILIKE ${pattern}`,
      )!,
    );
  }
  if (query.workerId) {
    conditions.push(
      eq(payments.recordedBy, query.workerId),
      eq(users.role, "WORKER"),
    );
  }
  if (query.date) {
    conditions.push(sql`DATE(${payments.paymentDate}) = ${query.date}`);
  }
  if (query.status === "ACTIVE") conditions.push(isNull(payments.voidedAt));
  if (query.status === "VOIDED") conditions.push(isNotNull(payments.voidedAt));
  return conditions;
}

export async function listPayments(query: PaymentQuery) {
  const voider = alias(users, "voided_by");
  const conditions = paymentConditions(query);
  const where = conditions.length ? and(...conditions) : undefined;
  const [collectedResult, billStatsResult, [{ total }], rawItems, recorders] =
    await Promise.all([
      db
        .select({
          collected: sql<string>`coalesce(sum(${payments.amountPaid}) filter (where ${payments.voidedAt} is null and ${payments.paymentMethod} = 'CASH'), 0)::text`,
        })
        .from(payments),
      db
        .select({
          outstanding: sql<string>`coalesce(sum(${bills.amount} - ${activePaymentAmountSql()}) filter (where ${bills.billStatus} = 'UNPAID'), 0)::text`,
        })
        .from(bills),
      db
        .select({ total: count() })
        .from(payments)
        .innerJoin(bills, eq(bills.id, payments.billId))
        .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
        .innerJoin(meters, eq(meters.id, subscriptions.meterId))
        .innerJoin(customers, eq(customers.id, meters.customerId))
        .innerJoin(users, eq(users.id, payments.recordedBy))
        .where(where),
      db
        .select({
          id: payments.id,
          billId: bills.id,
          billingPeriod: bills.billingPeriod,
          billStatus: bills.billStatus,
          billAmount: bills.amount,
          customerName: customers.fullName,
          meterNumber: meters.meterNumber,
          amountPaid: payments.amountPaid,
          paymentDate: payments.paymentDate,
          paymentMethod: payments.paymentMethod,
          recordedByName: users.fullName,
          recordedByRole: users.role,
          voidedAt: payments.voidedAt,
          voidReason: payments.voidReason,
          voidedByName: voider.fullName,
        })
        .from(payments)
        .innerJoin(bills, eq(bills.id, payments.billId))
        .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
        .innerJoin(meters, eq(meters.id, subscriptions.meterId))
        .innerJoin(customers, eq(customers.id, meters.customerId))
        .innerJoin(users, eq(users.id, payments.recordedBy))
        .leftJoin(voider, eq(voider.id, payments.voidedBy))
        .where(where)
        .orderBy(desc(payments.paymentDate), asc(payments.id))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      db
        .selectDistinct({
          id: users.id,
          name: users.fullName,
        })
        .from(workers)
        .innerJoin(users, eq(workers.userId, users.id))
        .where(eq(users.role, "WORKER"))
        .orderBy(asc(users.fullName)),
    ]);

  return {
    items: rawItems.map((item) => ({
      ...item,
      billingPeriod: item.billingPeriod.slice(0, 7),
      amountMatchesBill: paymentAmountMatchesBill(
        item.amountPaid,
        item.billAmount,
      ),
    })),
    total,
    page: query.page,
    pageSize: query.pageSize,
    workers: recorders,
    stats: {
      collected: collectedResult[0]?.collected ?? "0.00",
      outstanding: billStatsResult[0]?.outstanding ?? "0.00",
    },
  };
}

export async function getPaymentDetails(paymentId: string) {
  const recorder = alias(users, "payment_recorder");
  const voider = alias(users, "payment_voider");
  const [payment] = await db
    .select({
      id: payments.id,
      billId: bills.id,
      billingPeriod: bills.billingPeriod,
      billAmount: bills.amount,
      billStatus: bills.billStatus,
      customerName: customers.fullName,
      paymentAmount: payments.amountPaid,
      paymentDate: payments.paymentDate,
      paymentMethod: payments.paymentMethod,
      recordedByName: recorder.fullName,
      recordedByRole: recorder.role,
      activePaymentAmount: sql<string>`${activePaymentAmountSql()}::text`,
      voidedAt: payments.voidedAt,
      voidReason: payments.voidReason,
      voidedByName: voider.fullName,
    })
    .from(payments)
    .innerJoin(bills, eq(bills.id, payments.billId))
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .innerJoin(recorder, eq(recorder.id, payments.recordedBy))
    .leftJoin(voider, eq(voider.id, payments.voidedBy))
    .where(
      and(
        eq(payments.id, paymentId),
        eq(payments.paymentMethod, "CASH"),
      ),
    )
    .limit(1);

  if (!payment) throw new ApiError(404, "NOT_FOUND", "Payment not found.");

  const { activePaymentAmount, ...details } = payment;
  return {
    ...details,
    billingPeriod: details.billingPeriod.slice(0, 7),
    remainingBalance: calculatePaymentBalance(
      payment.billAmount,
      activePaymentAmount,
    ),
    amountMatchesBill: paymentAmountMatchesBill(
      payment.paymentAmount,
      payment.billAmount,
    ),
  };
}

function isUniqueConstraint(error: unknown, constraintName: string): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current; depth += 1) {
    if (
      typeof current === "object" &&
      "code" in current &&
      current.code === "23505" &&
      "constraint_name" in current &&
      current.constraint_name === constraintName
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

export async function recordCashPayment(
  billId: string,
  input: CashPaymentInput,
  adminUserId: string,
) {
  try {
    return await db.transaction(async (tx) => {
      const [bill] = await tx
        .select({
          id: bills.id,
          amount: bills.amount,
          billStatus: bills.billStatus,
        })
        .from(bills)
        .where(eq(bills.id, billId))
        .for("update")
        .limit(1);
      if (!bill) throw new ApiError(404, "NOT_FOUND", "Bill not found.");

      const [activePayment] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.billId, billId), isNull(payments.voidedAt)))
        .limit(1);
      const rejection = validateFullCashPayment({
        billStatus: bill.billStatus,
        activePaymentExists: Boolean(activePayment),
        amountPaid: input.amountPaid,
        billAmount: bill.amount,
      });
      if (rejection === "PAYMENT_ALREADY_RECORDED") {
        throw new ApiError(
          409,
          rejection,
          "An active payment is already recorded for this bill.",
        );
      }
      if (rejection === "BILL_ALREADY_PAID") {
        throw new ApiError(409, rejection, "This bill is already paid.");
      }
      if (rejection) {
        throw new ApiError(
          400,
          rejection,
          "The cash payment must equal the full bill amount.",
        );
      }

      const [payment] = await tx
        .insert(payments)
        .values({
          id: randomUUID(),
          billId,
          amountPaid: input.amountPaid,
          paymentMethod: "CASH",
          recordedBy: adminUserId,
        })
        .returning({
          id: payments.id,
          amountPaid: payments.amountPaid,
          paymentDate: payments.paymentDate,
        });
      const [updatedBill] = await tx
        .update(bills)
        .set({ billStatus: "PAID" })
        .where(and(eq(bills.id, billId), eq(bills.billStatus, "UNPAID")))
        .returning({ id: bills.id });
      if (!updatedBill) {
        throw new ApiError(
          409,
          "BILL_ALREADY_PAID",
          "This bill is already paid.",
        );
      }

      return { payment, billStatus: "PAID" as const };
    });
  } catch (error) {
    if (
      isUniqueConstraint(
        error,
        "payments_one_active_per_bill_unique",
      )
    ) {
      throw new ApiError(
        409,
        "PAYMENT_ALREADY_RECORDED",
        "An active payment is already recorded for this bill.",
      );
    }
    throw error;
  }
}

export async function voidCashPayment(
  paymentId: string,
  reason: string,
  adminUserId: string,
) {
  const normalizedReason = reason.trim();
  if (!normalizedReason) {
    throw new ApiError(400, "REQUIRED", "A void reason is required.");
  }

  return db.transaction(async (tx) => {
    const [paymentReference] = await tx
      .select({ billId: payments.billId })
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    if (!paymentReference) {
      throw new ApiError(404, "NOT_FOUND", "Payment not found.");
    }

    const [bill] = await tx
      .select({
        id: bills.id,
        billStatus: bills.billStatus,
      })
      .from(bills)
      .where(eq(bills.id, paymentReference.billId))
      .for("update")
      .limit(1);
    if (!bill) throw new ApiError(404, "NOT_FOUND", "Bill not found.");

    const [payment] = await tx
      .select({
        id: payments.id,
        billId: payments.billId,
        voidedAt: payments.voidedAt,
      })
      .from(payments)
      .where(eq(payments.id, paymentId))
      .for("update")
      .limit(1);
    if (!payment) throw new ApiError(404, "NOT_FOUND", "Payment not found.");
    const voidRejection = validatePaymentVoid({
      paymentIsVoided: Boolean(payment.voidedAt),
      billStatus: bill.billStatus,
    });
    if (voidRejection === "PAYMENT_ALREADY_VOIDED") {
      throw new ApiError(409, "PAYMENT_ALREADY_VOIDED", "This payment is already voided.");
    }
    if (voidRejection === "PAYMENT_BILL_STATE_MISMATCH") {
      throw new ApiError(
        409,
        "PAYMENT_BILL_STATE_MISMATCH",
        "The bill is not marked paid; the payment cannot be voided safely.",
      );
    }

    const [voided] = await tx
      .update(payments)
      .set({
        voidedAt: new Date(),
        voidedBy: adminUserId,
        voidReason: normalizedReason,
      })
      .where(and(eq(payments.id, paymentId), isNull(payments.voidedAt)))
      .returning({ id: payments.id });
    if (!voided) {
      throw new ApiError(409, "PAYMENT_ALREADY_VOIDED", "This payment is already voided.");
    }

    const [updatedBill] = await tx
      .update(bills)
      .set({ billStatus: "UNPAID" })
      .where(and(eq(bills.id, bill.id), eq(bills.billStatus, "PAID")))
      .returning({ id: bills.id });
    if (!updatedBill) {
      throw new ApiError(
        409,
        "PAYMENT_BILL_STATE_MISMATCH",
        "The bill changed while the payment was being voided.",
      );
    }

    return { paymentId: voided.id, billStatus: "UNPAID" as const };
  });
}
