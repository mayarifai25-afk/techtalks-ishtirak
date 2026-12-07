
import { Suspense } from "react";
import { cookies } from "next/headers";
import EmptyState from "@/components/customer/EmptyState";
import BillDetailsButton, {
  type BillDetails,
} from "@/components/customer/BillDetailsButton";
import { getCurrentCustomer } from "@/lib/customer";
import { getSql } from "@/lib/neon";
import { Wallet, Receipt, FileText, CalendarDays } from "lucide-react";

type BillRow = BillDetails & {
  last_payment_date: string | null;
  last_payment_method: string | null;
};

function translateDate(value: string, isArabic: boolean) {
  if (!isArabic) return value;

  const months: Record<string, string> = {
    Jan: "يناير",
    Feb: "فبراير",
    Mar: "مارس",
    Apr: "أبريل",
    May: "مايو",
    Jun: "يونيو",
    Jul: "يوليو",
    Aug: "أغسطس",
    Sep: "سبتمبر",
    Oct: "أكتوبر",
    Nov: "نوفمبر",
    Dec: "ديسمبر",
  };

  return value.replace(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g,
    (month) => months[month]
  );
}

function translateStatus(status: string, isArabic: boolean) {
  if (!isArabic) return status;

  const statuses: Record<string, string> = {
    PAID: "مدفوعة",
    UNPAID: "غير مدفوعة",
    CASH: "نقداً",
    BANK_TRANSFER: "تحويل بنكي",
    ONLINE: "دفع إلكتروني",
  };

  return statuses[status] ?? status;
}

async function BillsContent() {
  const cookieStore = await cookies();
  const isArabic = cookieStore.get("ishtirak-locale")?.value === "ar";

  const { customer, error } = await getCurrentCustomer();

  if (!customer) return <EmptyState error={error} />;

  const sql = getSql();

  const bills = (await sql`
    SELECT
      b.id,
      to_char(b.billing_period, 'Mon YYYY') AS billing_period,
      b.consumption_kwh::text AS consumption_kwh,
      b.amount::text AS amount,
      to_char(b.due_date, 'DD Mon YYYY') AS due_date,
      b.bill_status::text AS bill_status,

      COALESCE((
        SELECT SUM(p.amount_paid)
        FROM payments p
        WHERE p.bill_id = b.id
          AND p.voided_at IS NULL
      ), 0)::text AS amount_paid,

      b.price_per_kwh_snapshot::text AS price_per_kwh,
      b.fixed_fee_snapshot::text AS fixed_fee,

      previous_reading.reading_value::text AS previous_reading,
      current_reading.reading_value::text AS current_reading,
      to_char(current_reading.reading_date, 'DD Mon YYYY') AS reading_date,

      encode(current_reading.photo_data, 'base64') AS photo_data_base64,
      current_reading.photo_mime,

      (
        SELECT to_char(p.payment_date, 'DD Mon YYYY')
        FROM payments p
        WHERE p.bill_id = b.id
          AND p.voided_at IS NULL
        ORDER BY p.payment_date DESC
        LIMIT 1
      ) AS last_payment_date,

      (
        SELECT p.payment_method
        FROM payments p
        WHERE p.bill_id = b.id
          AND p.voided_at IS NULL
        ORDER BY p.payment_date DESC
        LIMIT 1
      ) AS last_payment_method

    FROM bills b

    JOIN subscriptions s ON s.id = b.subscription_id
    JOIN meters m ON m.id = s.meter_id

    LEFT JOIN meter_readings previous_reading
      ON previous_reading.id = b.previous_reading_id

    LEFT JOIN meter_readings current_reading
      ON current_reading.id = b.current_reading_id

    WHERE m.customer_id = ${customer.id}::uuid
    ORDER BY b.issue_date DESC
  `) as BillRow[];

  // Outstanding balance accounts for partial payments.
  const totalUnpaid = bills
    .filter((bill) => bill.bill_status === "UNPAID")
    .reduce(
      (sum, bill) =>
        sum + Math.max(Number(bill.amount) - Number(bill.amount_paid), 0),
      0
    );

  const totalPaid = bills.reduce(
    (sum, bill) => sum + Number(bill.amount_paid),
    0
  );

  const latestBill = bills[0];

  return (
    <>
      <section className="cx-page-intro">
        <span className="cx-eyebrow">
          {isArabic ? "الحساب والمدفوعات" : "ACCOUNT & PAYMENTS"}
        </span>

        <h2>{isArabic ? "الفواتير والمدفوعات" : "Bills & Payments"}</h2>

        <p>
          {isArabic
            ? "اطّلع على فواتيرك وسجل المدفوعات والمبالغ المستحقة."
            : "View your bills, payment history, and outstanding balance."}
        </p>
      </section>

      <section className="cx-balance-card">
        <div className="cx-balance-accent" />

        <span className="cx-balance-label">
          {isArabic ? "الرصيد الحالي" : "CURRENT BALANCE"}
        </span>

        <h2>{totalUnpaid.toFixed(2)}</h2>

        <p>
          {isArabic ? "إجمالي المبلغ المستحق" : "Total outstanding amount"}
        </p>

        {latestBill && (
          <div className="cx-balance-due">
            <CalendarDays size={17} />
            {isArabic ? "موعد استحقاق آخر فاتورة:" : "Latest bill due:"}{" "}
            {translateDate(latestBill.due_date, isArabic)}
          </div>
        )}

        <div className="cx-balance-meta">
          <div>
            <span>{isArabic ? "فترة الفوترة" : "Billing period"}</span>
            <strong>
              {latestBill
                ? translateDate(latestBill.billing_period, isArabic)
                : isArabic
                  ? "لا توجد فواتير بعد"
                  : "No bills yet"}
            </strong>
          </div>

          <div>
            <span>{isArabic ? "آخر استهلاك" : "Latest usage"}</span>
            <strong>
              {latestBill
                ? `${Number(latestBill.consumption_kwh).toFixed(2)} kWh`
                : "—"}
            </strong>
          </div>
        </div>
      </section>

      <div className="cx-metric-grid cx-bill-metrics">
        <div className="cx-metric-card">
          <div className="cx-metric-icon orange">
            <Wallet size={21} />
          </div>

          <p className="cx-metric-label">
            {isArabic ? "الرصيد المستحق" : "Outstanding Balance"}
          </p>

          <h3>{totalUnpaid.toFixed(2)}</h3>

          <span className="cx-metric-detail">
            {isArabic ? "إجمالي الفواتير غير المدفوعة بعد طرح الدفعات" : "Unpaid bills after recorded payments"}
          </span>
        </div>

        <div className="cx-metric-card">
          <div className="cx-metric-icon green">
            <Receipt size={21} />
          </div>

          <p className="cx-metric-label">
            {isArabic ? "إجمالي المدفوعات المسجلة" : "Total Recorded Payments"}
          </p>

          <h3>{totalPaid.toFixed(2)}</h3>

          <span className="cx-metric-detail">
            {isArabic ? "المدفوعات غير الملغاة" : "Non-voided payments"}
          </span>
        </div>

        <div className="cx-metric-card">
          <div className="cx-metric-icon purple">
            <FileText size={21} />
          </div>

          <p className="cx-metric-label">
            {isArabic ? "عدد الفواتير" : "Number of Bills"}
          </p>

          <h3>{bills.length}</h3>

          <span className="cx-metric-detail">
            {isArabic ? "جميع فترات الفوترة" : "All billing periods"}
          </span>
        </div>
      </div>

      <section className="cx-card cx-table-card">
        <div className="cx-section-heading">
          <div>
            <h2>{isArabic ? "سجل الفواتير" : "Billing History"}</h2>

            <p>
              {isArabic
                ? "فواتيرك وسجلات المدفوعات"
                : "Your statements and payment records"}
            </p>
          </div>
        </div>

        {bills.length === 0 ? (
          <p className="cx-empty">
            {isArabic ? "لا توجد فواتير حالياً." : "No bills are available yet."}
          </p>
        ) : (
          <div className="cx-table-wrap">
            <table className="cx-table">
              <thead>
                <tr>
                  <th>{isArabic ? "شهر الفاتورة" : "Billing Month"}</th>
                  <th>{isArabic ? "تاريخ الاستحقاق" : "Due Date"}</th>
                  <th>{isArabic ? "الاستهلاك" : "Consumption"}</th>
                  <th>{isArabic ? "المبلغ" : "Amount"}</th>
                  <th>{isArabic ? "المدفوع" : "Paid"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                  <th>{isArabic ? "التفاصيل" : "Details"}</th>
                </tr>
              </thead>

              <tbody>
                {bills.map((bill) => (
                  <tr key={bill.id}>
                    <td>{translateDate(bill.billing_period, isArabic)}</td>

                    <td>{translateDate(bill.due_date, isArabic)}</td>

                    <td>
                      {Number(bill.consumption_kwh).toFixed(2)} kWh
                    </td>

                    <td className="cx-table-amount">
                      {Number(bill.amount).toFixed(2)}
                    </td>

                    <td>{Number(bill.amount_paid).toFixed(2)}</td>

                    <td>
                      <span
                        className={`cx-status ${
                          bill.bill_status === "PAID" ? "paid" : "unpaid"
                        }`}
                      >
                        {translateStatus(bill.bill_status, isArabic)}
                      </span>
                    </td>

                    <td>
                      <BillDetailsButton bill={bill} isArabic={isArabic} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {bills.some((bill) => bill.last_payment_date) && (
        <section className="cx-card cx-table-card">
          <div className="cx-section-heading">
            <div>
              <h2>{isArabic ? "المدفوعات الأخيرة" : "Recent Payments"}</h2>

              <p>
                {isArabic
                  ? "سجل عمليات الدفع المسجلة"
                  : "Your recorded payment activity"}
              </p>
            </div>
          </div>

          {bills
            .filter((bill) => bill.last_payment_date)
            .map((bill) => (
              <div className="cx-payment-row" key={bill.id}>
                <div className="cx-payment-icon">
                  <Receipt size={19} />
                </div>

                <div>
                  <strong>{Number(bill.amount_paid).toFixed(2)}</strong>

                  <p>
                    {translateDate(bill.last_payment_date!, isArabic)}
                    {" · "}
                    {bill.last_payment_method
                      ? translateStatus(bill.last_payment_method, isArabic)
                      : ""}
                  </p>
                </div>
              </div>
            ))}
        </section>
      )}
    </>
  );
}

export default function BillsPage() {
  return (
    <Suspense fallback={<p className="cx-loading">Loading bills...</p>}>
      <BillsContent />
    </Suspense>
  );
}
