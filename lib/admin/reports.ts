import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { customers } from "@/db/customer-table";
import { bills, meters, payments, subscriptions } from "@/db/ishtirak-tables";
import { users } from "@/db/schema";
import { HttpError, isIsoDate, monthsBetween, monthStartBack, todayBeirut, type Db } from "./util";

const payMonth = sql<string>`to_char(${payments.paymentDate} at time zone 'Asia/Beirut', 'YYYY-MM')`;
// bills.billing_period is a DATE: group it as 'YYYY-MM' text so it matches the month keys below.
const billMonth = sql<string>`to_char(${bills.billingPeriod}, 'YYYY-MM')`;
const num = (v: unknown) => Number(v ?? 0);
const money = (v: unknown) => num(v).toFixed(2);

export function resolveRange(from?: string, to?: string) {
  const today = todayBeirut();
  const f = from ?? monthStartBack(today, 5);
  const t = to ?? today;
  if (!isIsoDate(f) || !isIsoDate(t) || f > t) throw new HttpError(400, "INVALID_RANGE");
  const months = monthsBetween(f, t);
  if (months.length > 60) throw new HttpError(400, "INVALID_RANGE");
  return { from: f, to: t, months };
}

/** All figures come from bills / payments (full payments only: a bill is UNPAID or PAID). */
export async function buildReport(db: Db, fromIn?: string, toIn?: string) {
  const { from, to, months } = resolveRange(fromIn, toIn);
  const fromP = from.slice(0, 7); // "YYYY-MM"
  const toP = to.slice(0, 7);
  const today = todayBeirut();

  // billing_period is a DATE, so compare with real dates: first day of fromP up to (not including) the month after toP.
  const billInRange = sql`${bills.billingPeriod} >= ${fromP + "-01"}::date and ${bills.billingPeriod} < (${toP + "-01"}::date + interval '1 month')`;

  const billRows = await db
    .select({
      period: billMonth,
      kwh: sql<string>`coalesce(sum(${bills.consumptionKwh}), 0)`,
      billed: sql<string>`coalesce(sum(${bills.amount}), 0)`,
    })
    .from(bills)
    .where(billInRange)
    .groupBy(billMonth);
  const payRows = await db
    .select({ period: payMonth, collected: sql<string>`coalesce(sum(${payments.amountPaid}), 0)` })
    .from(payments)
    .where(and(isNull(payments.voidedAt), sql`${payMonth} between ${fromP} and ${toP}`))
    .groupBy(payMonth);
  const byBill = new Map(billRows.map((r) => [r.period, r]));
  const byPay = new Map(payRows.map((r) => [r.period, r]));
  const monthly = months.map((m) => ({
    month: m,
    kwh: num(byBill.get(m)?.kwh),
    billed: num(byBill.get(m)?.billed),
    collected: num(byPay.get(m)?.collected),
  }));

  const statusRows = await db
    .select({ status: bills.billStatus, count: sql<number>`count(*)::int`, amount: sql<string>`coalesce(sum(${bills.amount}), 0)` })
    .from(bills)
    .where(billInRange)
    .groupBy(bills.billStatus);
  const st = (s: "PAID" | "UNPAID") => statusRows.find((r) => r.status === s);
  const paidVsUnpaid = {
    paid: { count: st("PAID")?.count ?? 0, amount: money(st("PAID")?.amount) },
    unpaid: { count: st("UNPAID")?.count ?? 0, amount: money(st("UNPAID")?.amount) },
  };

  const workerRows = await db
    .select({
      userId: users.id, name: users.fullName, role: users.role,
      count: sql<number>`count(*)::int`, total: sql<string>`coalesce(sum(${payments.amountPaid}), 0)`,
    })
    .from(payments)
    .innerJoin(users, eq(users.id, payments.recordedBy))
    .where(and(isNull(payments.voidedAt), sql`${payMonth} between ${fromP} and ${toP}`))
    .groupBy(users.id, users.fullName, users.role)
    .orderBy(desc(sql`sum(${payments.amountPaid})`));
  const cashTotal = workerRows.reduce((s, r) => s + num(r.total), 0);
  const workers = workerRows.map((r) => ({
    userId: r.userId, name: r.name, role: r.role, count: r.count, total: money(r.total),
    share: cashTotal > 0 ? Math.round((num(r.total) / cashTotal) * 100) : 0,
  }));

  const outRows = await db
    .select({
      id: bills.id, billingPeriod: bills.billingPeriod, amount: bills.amount, dueDate: bills.dueDate,
      customerName: customers.fullName, meterNumber: meters.meterNumber,
    })
    .from(bills)
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(eq(bills.billStatus, "UNPAID"))
    .orderBy(asc(bills.dueDate), asc(bills.id))
    .limit(100);
  const [outTotals] = await db
    .select({
      count: sql<number>`count(*)::int`,
      amount: sql<string>`coalesce(sum(${bills.amount}), 0)`,
      overdue: sql<number>`count(*) filter (where ${bills.dueDate} < ${today}::date)::int`,
    })
    .from(bills)
    .where(eq(bills.billStatus, "UNPAID"));

  return {
    range: { from, to },
    kpi: {
      consumptionKwh: monthly.reduce((s, m) => s + m.kwh, 0).toFixed(2),
      billed: monthly.reduce((s, m) => s + m.billed, 0).toFixed(2),
      collected: monthly.reduce((s, m) => s + m.collected, 0).toFixed(2),
      outstanding: money(outTotals.amount),
      outstandingCount: outTotals.count,
      overdueCount: outTotals.overdue,
    },
    monthly,
    paidVsUnpaid,
    workers,
    outstanding: outRows.map((r) => ({ ...r, overdue: r.dueDate < today })),
  };
}