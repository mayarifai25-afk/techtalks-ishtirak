import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { customers } from "@/db/customer-table";
import { bills, meterReadings, meters, payments, subscriptions } from "@/db/ishtirak-tables";
import { users } from "@/db/schema";
import { workers } from "@/db/worker-table";
import { monthStartBack, monthsBetween, todayBeirut, type Db } from "./util";

const payMonth = sql<string>`to_char(${payments.paymentDate} at time zone 'Asia/Beirut', 'YYYY-MM')`;
// bills.billing_period is a DATE: group/filter it as 'YYYY-MM' text so it matches the month keys below.
const billMonth = sql<string>`to_char(${bills.billingPeriod}, 'YYYY-MM')`;
const num = (v: unknown) => Number(v ?? 0);

export async function buildOverview(db: Db) {
  const today = todayBeirut();
  const thisMonth = today.slice(0, 7);
  const months = monthsBetween(monthStartBack(today, 5), today);
  const first = months[0]; // "YYYY-MM"

  const count = async (q: PromiseLike<{ n: number }[]>) => (await q)[0]?.n ?? 0;
  const [totalCustomers, activeSubs, totalWorkers, totalMeters, unpaid, paid] = await Promise.all([
    count(db.select({ n: sql<number>`count(*)::int` }).from(customers)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(subscriptions).where(eq(subscriptions.subscriptionStatus, "ACTIVE"))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(workers)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(meters)),
    count(db.select({ n: sql<number>`count(*)::int` }).from(bills).where(eq(bills.billStatus, "UNPAID"))),
    count(db.select({ n: sql<number>`count(*)::int` }).from(bills).where(eq(bills.billStatus, "PAID"))),
  ]);

  const billMonths = await db
    .select({ period: billMonth, kwh: sql<string>`coalesce(sum(${bills.consumptionKwh}), 0)` })
    .from(bills)
    .where(sql`${bills.billingPeriod} >= ${first + "-01"}::date`)
    .groupBy(billMonth);
  const payMonths = await db
    .select({ period: payMonth, total: sql<string>`coalesce(sum(${payments.amountPaid}), 0)` })
    .from(payments)
    .where(and(isNull(payments.voidedAt), sql`${payMonth} >= ${first}`))
    .groupBy(payMonth);
  const kwhBy = new Map(billMonths.map((r) => [r.period, num(r.kwh)]));
  const revBy = new Map(payMonths.map((r) => [r.period, num(r.total)]));
  const monthly = months.map((m) => ({ month: m, kwh: kwhBy.get(m) ?? 0, revenue: revBy.get(m) ?? 0 }));

  const recentCustomers = await db
    .select({ id: customers.id, fullName: customers.fullName, area: customers.area, address: customers.address })
    .from(customers)
    .orderBy(desc(customers.registrationDate), desc(customers.id))
    .limit(5);
  // is_baseline does not exist in the database, so there is no baseline filter here.
  const latestReadings = await db
    .select({ id: meterReadings.id, meterNumber: meters.meterNumber, value: meterReadings.readingValue, status: meterReadings.status })
    .from(meterReadings)
    .innerJoin(meters, eq(meters.id, meterReadings.meterId))
    .orderBy(desc(meterReadings.createdAt))
    .limit(5);
  const recentBills = await db
    .select({ id: bills.id, amount: bills.amount, status: bills.billStatus, period: bills.billingPeriod, customerName: customers.fullName })
    .from(bills)
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .orderBy(desc(bills.issueDate), desc(bills.id))
    .limit(5);
  const recentPayments = await db
    .select({ id: payments.id, amount: payments.amountPaid, method: payments.paymentMethod, customerName: customers.fullName })
    .from(payments)
    .innerJoin(bills, eq(bills.id, payments.billId))
    .innerJoin(subscriptions, eq(subscriptions.id, bills.subscriptionId))
    .innerJoin(meters, eq(meters.id, subscriptions.meterId))
    .innerJoin(customers, eq(customers.id, meters.customerId))
    .where(isNull(payments.voidedAt))
    .orderBy(desc(payments.paymentDate))
    .limit(5);

  const workerRows = await db
    .select({
      userId: users.id, name: users.fullName,
      readings: sql<number>`(select count(*)::int from ${meterReadings} r where r.submitted_by = ${users.id} and to_char(r.created_at at time zone 'Asia/Beirut','YYYY-MM') = ${thisMonth})`,
      cash: sql<string>`coalesce((select sum(p.amount_paid) from ${payments} p where p.recorded_by = ${users.id} and p.voided_at is null and to_char(p.payment_date at time zone 'Asia/Beirut','YYYY-MM') = ${thisMonth}), 0)`,
    })
    .from(workers)
    .innerJoin(users, eq(users.id, workers.userId))
    .where(eq(users.accountStatus, "ACTIVE"))
    .orderBy(users.fullName)
    .limit(6);

  const current = monthly[monthly.length - 1];
  return {
    stats: {
      customers: totalCustomers, subscriptions: activeSubs, workers: totalWorkers, meters: totalMeters,
      monthlyKwh: current.kwh, monthlyRevenue: current.revenue, unpaid, paid,
    },
    monthly,
    paymentStats: { paid, unpaid },
    recentCustomers,
    latestReadings,
    recentBills,
    recentPayments,
    workerActivity: workerRows.map((w) => ({ ...w, cash: num(w.cash) })),
  };
}