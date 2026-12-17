import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getSql } from "./neon";
import { getSessionUser } from "./session";

export type Customer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
  registrationDate: string | null;
  customerStatus: string | null;
};

type Row = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
  registration_date: string | null;
  customer_status: string | null;
};

export type CustomerBillItem = {
  id: string;
  invoiceNumber: string;
  billingPeriod: string;
  billingMonthLabel: string;
  issueDate: string;
  dueDate: string;
  consumptionKwh: number;
  amountUsd: number;
  amountLbp: number;
  billStatus: string;
  previousReading: number;
  currentReading: number;
  pricePerKwhSnapshot: number;
  fixedFeeSnapshot: number;
  energyChargeUsd: number;
  meterPhotoSrc: string | null;
  readingValue: number | null;
  readingDate: string | null;
  readingStatus: string | null;
  readByName: string | null;
};

export type CustomerMeterReadingItem = {
  id: string;
  readingValue: number;
  readingDate: string;
  readingDateFormatted: string;
  status: string;
  readByName: string;
  meterPhotoSrc: string | null;
  linkedInvoiceNumber: string | null;
  linkedBillStatus: string | null;
  linkedAmountUsd: number | null;
  linkedConsumptionKwh: number | null;
  linkedPreviousReading: number | null;
  linkedCurrentReading: number | null;
  linkedPricePerKwh: number | null;
  linkedFixedFee: number | null;
};

export type CustomerBillingSummary = {
  currentBalanceUsd: number;
  currentBalanceLbp: number;
  billingPeriodLabel: string;
  usageThisPeriodKwh: number;
  dueDateLabel: string;
  paymentMethodLabel: string;
  unpaidOrDueCount: number;
  unbilledReadingsCount: number;
  totalPaidInMonthUsd: number;
  paidMonthLabel: string;
  latestBillId: string | null;
};

type BillSqlRow = {
  id: string;
  billing_period: string;
  consumption_kwh: string | number;
  amount: string | number;
  issue_date: string;
  due_date: string;
  price_per_kwh_snapshot: string | number;
  fixed_fee_snapshot: string | number;
  bill_status: string;
  previous_reading_val: string | number | null;
  current_reading_val: string | number | null;
  reading_date: string | null;
  photo_id: string | null;
  reading_status: string | null;
  read_by_name: string | null;
};

type PaymentSqlRow = {
  bill_id: string;
  amount_paid: string | number;
  payment_date: string;
  payment_method: string;
};

type MeterReadingSqlRow = {
  id: string;
  reading_value: string | number;
  reading_date: string;
  status: string;
  photo_id: string | null;
  read_by_name: string | null;
  linked_bill_id: string | null;
  linked_bill_status: string | null;
  linked_amount: string | number | null;
  linked_consumption_kwh: string | number | null;
  linked_price_per_kwh: string | number | null;
  linked_fixed_fee: string | number | null;
};

const LBP_RATE = 89500;

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

const isArabic = async () => (await cookies()).get("lang")?.value === "ar";
const AR_LOCALE = "ar-LB-u-nu-latn";

const formatDate = (value: string, ar = false) => {
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleDateString(ar ? AR_LOCALE : "en-GB", { day: "2-digit", month: "short", year: "numeric" });
};

const formatMonth = (value: string | Date, ar = false) =>
  new Date(value).toLocaleDateString(ar ? AR_LOCALE : "en-US", { month: "long", year: "numeric" });

const toNumber = (value: string | number | null) =>
  value === null ? null : Number(value);

const round2 = (value: number) => Number(value.toFixed(2));

async function loadCustomer(customerId: string): Promise<Customer | null> {
  "use cache";
  cacheTag("customer");
  cacheLife("minutes");

  const sql = getSql();
  const rows = (await sql`
    SELECT c.id, c.full_name, c.phone, u.email, c.address, c.area,
      to_char(c.registration_date, 'DD Mon YYYY') AS registration_date,
      c.customer_status
    FROM customers c
    LEFT JOIN users u ON u.customer_id = c.id
    WHERE c.id = ${customerId}::uuid
    LIMIT 1
  `) as Row[];

  const r = rows[0];
  if (!r) return null;

  return {
    id: r.id,
    fullName: r.full_name,
    phone: r.phone.startsWith("no-phone:") ? "" : r.phone,
    email: r.email,
    address: r.address,
    area: r.area,
    registrationDate: r.registration_date,
    customerStatus: r.customer_status,
  };
}

export const getCurrentCustomer = cache(
  async (): Promise<{ customer: Customer | null; error: string | null }> => {
    try {
      const user = await getSessionUser();
      if (!user) return { customer: null, error: "Not authenticated" };
      if (!user.customerId) {
        return { customer: null, error: "No customer linked to this account" };
      }
      let customer = await loadCustomer(user.customerId);
      if (customer?.registrationDate && (await isArabic())) {
        customer = { ...customer, registrationDate: formatDate(customer.registrationDate, true) };
      }
      return { customer, error: null };
    } catch (e) {
      unstable_rethrow(e);
      console.error("getCurrentCustomer failed:", e);
      return {
        customer: null,
        error: e instanceof Error ? e.message : "Unknown database error",
      };
    }
  }
);

const photoUrl = (id: string | null) =>
  id ? `/api/customer/meter-photo/${id}` : null;

export async function getCustomerBillingData(customerId: string): Promise<{
  summary: CustomerBillingSummary;
  bills: CustomerBillItem[];
  meterReadings: CustomerMeterReadingItem[];
}> {
  const sql = getSql();
  const ar = await isArabic();

  const [billRows, paymentRows, readingRows] = await Promise.all([
    sql`
    SELECT b.id, b.billing_period::text AS billing_period, b.consumption_kwh,
      b.amount, b.issue_date::text AS issue_date, b.due_date::text AS due_date,
      b.price_per_kwh_snapshot, b.fixed_fee_snapshot,
      b.bill_status::text AS bill_status,
      prev_r.reading_value AS previous_reading_val,
      curr_r.reading_value AS current_reading_val,
      curr_r.reading_date::text AS reading_date,
      CASE WHEN curr_r.photo_data IS NOT NULL THEN curr_r.id END AS photo_id,
      curr_r.status::text AS reading_status,
      reader.full_name AS read_by_name
    FROM bills b
    JOIN subscriptions s ON s.id = b.subscription_id
    JOIN meters m ON m.id = s.meter_id
    LEFT JOIN meter_readings prev_r ON prev_r.id = b.previous_reading_id
    LEFT JOIN meter_readings curr_r ON curr_r.id = b.current_reading_id
    LEFT JOIN users reader ON reader.id = curr_r.submitted_by
    WHERE m.customer_id = ${customerId}::uuid
    ORDER BY b.billing_period DESC, b.issue_date DESC
  `,
    sql`
    SELECT p.bill_id, p.amount_paid, p.payment_date::text AS payment_date,
      p.payment_method
    FROM payments p
    JOIN bills b ON b.id = p.bill_id
    JOIN subscriptions s ON s.id = b.subscription_id
    JOIN meters m ON m.id = s.meter_id
    WHERE m.customer_id = ${customerId}::uuid
      AND p.voided_at IS NULL
    ORDER BY p.payment_date DESC
  `,
    // Join on current_reading_id only, so each reading appears once.
    sql`
    SELECT mr.id, mr.reading_value, mr.reading_date::text AS reading_date,
      mr.status::text AS status, CASE WHEN mr.photo_data IS NOT NULL THEN mr.id END AS photo_id,
      reader.full_name AS read_by_name,
      b.id AS linked_bill_id,
      b.bill_status::text AS linked_bill_status,
      b.amount AS linked_amount,
      b.consumption_kwh AS linked_consumption_kwh,
      b.price_per_kwh_snapshot AS linked_price_per_kwh,
      b.fixed_fee_snapshot AS linked_fixed_fee
    FROM meter_readings mr
    JOIN meters m ON m.id = mr.meter_id
    LEFT JOIN users reader ON reader.id = mr.submitted_by
    LEFT JOIN bills b ON b.current_reading_id = mr.id
    WHERE m.customer_id = ${customerId}::uuid
    ORDER BY mr.reading_date DESC, mr.id DESC
  `,
  ]);
  const rawBills = billRows as BillSqlRow[];
  const rawPayments = paymentRows as PaymentSqlRow[];
  const rawReadings = readingRows as MeterReadingSqlRow[];

  const bills: CustomerBillItem[] = rawBills.map((b) => {
    const consumptionKwh = Number(b.consumption_kwh ?? 0);
    const amountUsd = Number(b.amount ?? 0);
    const price = Number(b.price_per_kwh_snapshot ?? 0);
    const currentReading = Number(b.current_reading_val ?? 0);

    return {
      id: b.id,
      // Built from the bill itself, so it does not change when bills are added.
      invoiceNumber: `INV-${b.billing_period.slice(0, 7).replace("-", "")}-${b.id.slice(0, 6).toUpperCase()}`,
      billingPeriod: b.billing_period,
      billingMonthLabel: formatMonth(b.billing_period, ar),
      issueDate: b.issue_date,
      dueDate: formatDate(b.due_date, ar),
      consumptionKwh,
      amountUsd,
      amountLbp: Math.round(amountUsd * LBP_RATE),
      billStatus: b.bill_status,
      previousReading:
        toNumber(b.previous_reading_val) ??
        Math.max(0, round2(currentReading - consumptionKwh)),
      currentReading,
      pricePerKwhSnapshot: price,
      fixedFeeSnapshot: Number(b.fixed_fee_snapshot ?? 0),
      energyChargeUsd: round2(consumptionKwh * price),
      meterPhotoSrc: photoUrl(b.photo_id),
      readingValue: toNumber(b.current_reading_val),
      readingDate: b.reading_date,
      readingStatus: b.reading_status,
      readByName: b.read_by_name,
    };
  });

  const invoiceByBillId = new Map(bills.map((b) => [b.id, b.invoiceNumber]));

  const meterReadings: CustomerMeterReadingItem[] = rawReadings.map((mr) => ({
    id: mr.id,
    readingValue: Number(mr.reading_value ?? 0),
    readingDate: mr.reading_date,
    readingDateFormatted: formatDate(mr.reading_date, ar),
    status: mr.status,
    readByName: mr.read_by_name || (ar ? "موظف ميداني" : "Field Worker"),
    meterPhotoSrc: photoUrl(mr.photo_id),
    linkedInvoiceNumber: mr.linked_bill_id
      ? invoiceByBillId.get(mr.linked_bill_id) ?? null
      : null,
    linkedBillStatus: mr.linked_bill_status ?? "NOT BILLED",
    linkedAmountUsd: toNumber(mr.linked_amount),
    linkedConsumptionKwh: toNumber(mr.linked_consumption_kwh),
    linkedPreviousReading: null,
    linkedCurrentReading: null,
    linkedPricePerKwh: toNumber(mr.linked_price_per_kwh),
    linkedFixedFee: toNumber(mr.linked_fixed_fee),
  }));

  const now = new Date();
  const paidByBillId = new Map<string, number>();
  let paidThisMonth = 0;

  for (const p of rawPayments) {
    const amount = Number(p.amount_paid ?? 0);
    paidByBillId.set(p.bill_id, (paidByBillId.get(p.bill_id) ?? 0) + amount);
    const date = new Date(p.payment_date);
    if (date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()) {
      paidThisMonth += amount;
    }
  }

  const unpaid = bills.filter((b) => b.billStatus.toUpperCase() !== "PAID");
  const currentBalanceUsd = round2(
    unpaid.reduce(
      (sum, b) => sum + Math.max(0, b.amountUsd - (paidByBillId.get(b.id) ?? 0)),
      0
    )
  );
  const latest = bills[0] ?? null;
  // Bills are newest first, so the last unpaid one is the oldest.
  const oldestUnpaid = unpaid[unpaid.length - 1];

  // Readings with no bill linked yet. Only ACCEPTED ones are counted,
  // FLAGGED readings are under review. Remove the status check to count all.
  // These are readings, not bills, so they never overlap with `unpaid`.
  const unbilledReadings = rawReadings.filter(
    (r) => !r.linked_bill_id && r.status.toUpperCase() === "ACCEPTED"
  );

  return {
    summary: {
      currentBalanceUsd,
      currentBalanceLbp: Math.round(currentBalanceUsd * LBP_RATE),
      billingPeriodLabel: latest?.billingMonthLabel ?? (ar ? "الفترة الحالية" : "Current Period"),
      usageThisPeriodKwh: latest?.consumptionKwh ?? 0,
      dueDateLabel: oldestUnpaid
        ? `${ar ? "الدفع قبل" : "Payment due by"} ${oldestUnpaid.dueDate}`
        : ar ? "لا يوجد موعد استحقاق" : "No upcoming due date",
      paymentMethodLabel: ((m) => (ar && /^cash$/i.test(m) ? "نقداً" : m))(rawPayments[0]?.payment_method || "Cash"),
      unpaidOrDueCount: unpaid.length,
      unbilledReadingsCount: unbilledReadings.length,
      totalPaidInMonthUsd: round2(paidThisMonth),
      paidMonthLabel: formatMonth(now, ar),
      latestBillId: latest?.id ?? null,
    },
    bills,
    meterReadings,
  };
}