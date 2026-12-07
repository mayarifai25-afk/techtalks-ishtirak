
import { Suspense } from "react";
import { cookies } from "next/headers";
import EmptyState from "@/components/customer/EmptyState";
import { getCurrentCustomer } from "@/lib/customer";
import { getSql } from "@/lib/neon";
import { Zap, CalendarDays, Activity } from "lucide-react";
import ExportCsvButton from "@/components/customer/ExportCsvButton";

type ReadingRow = {
  meter_number: string | null;
  reading_value: string;
  reading_date: string;
  status: string;
  photo_data_base64: string | null;
  photo_mime: string | null;
};

type ConsumptionRow = {
  id: string;
  billing_period: string;
  consumption_kwh: string;
  amount: string;
  bill_status: string;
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
    ACCEPTED: "مقبولة",
    APPROVED: "تمت الموافقة",
    REJECTED: "مرفوضة",
    FLAGGED: "قيد المراجعة",
    PENDING: "قيد الانتظار",
  };

  return statuses[status] ?? status;
}

async function ConsumptionContent() {
  const cookieStore = await cookies();
  const isArabic = cookieStore.get("ishtirak-locale")?.value === "ar";

  const { customer, error } = await getCurrentCustomer();

  if (!customer) return <EmptyState error={error} />;

  const sql = getSql();

  // Get meter readings, including the stored meter photo.
  const readings = (await sql`
    SELECT
      m.meter_number,
      mr.reading_value::text AS reading_value,
      to_char(mr.reading_date, 'DD Mon YYYY') AS reading_date,
      mr.status::text AS status,
      encode(mr.photo_data, 'base64') AS photo_data_base64,
      mr.photo_mime
    FROM meter_readings mr
    JOIN meters m ON m.id = mr.meter_id
    WHERE m.customer_id = ${customer.id}::uuid
    ORDER BY mr.reading_date DESC, mr.created_at DESC
  `) as ReadingRow[];

  // Get the customer's billing and consumption history.
  const consumption = (await sql`
    SELECT
      b.id,
      to_char(b.billing_period, 'Mon YYYY') AS billing_period,
      b.consumption_kwh::text AS consumption_kwh,
      b.amount::text AS amount,
      b.bill_status::text AS bill_status
    FROM bills b
    JOIN subscriptions s ON s.id = b.subscription_id
    JOIN meters m ON m.id = s.meter_id
    WHERE m.customer_id = ${customer.id}::uuid
    ORDER BY b.issue_date DESC
  `) as ConsumptionRow[];

  const latestReading = readings[0];
  const latestConsumption = consumption[0];

  const totalConsumption = consumption.reduce(
    (sum, item) => sum + Number(item.consumption_kwh),
    0
  );

  const maxConsumption = Math.max(
    ...consumption.map((item) => Number(item.consumption_kwh)),
    1
  );

  return (
    <>
      <section className="cx-page-intro">
        <span className="cx-eyebrow">
          {isArabic ? "تحليلات الطاقة" : "ENERGY ANALYTICS"}
        </span>

        <h2>{isArabic ? "الاستهلاك" : "Consumption"}</h2>

        <p>
          {isArabic
            ? "تابع استهلاكك واكتشف طرقاً لتوفير الطاقة."
            : "Monitor your usage and discover ways to save."}
        </p>
      </section>

      <div className="cx-metric-grid cx-consumption-metrics">
        <div className="cx-metric-card">
          <div className="cx-metric-icon blue">
            <Zap size={21} />
          </div>

          <p className="cx-metric-label">
            {isArabic ? "استهلاك آخر فترة" : "Latest period consumption"}
          </p>

          <h3>
            {latestConsumption
              ? `${Number(latestConsumption.consumption_kwh).toFixed(2)} kWh`
              : "—"}
          </h3>

          <span className="cx-metric-detail">
            {latestConsumption
              ? translateDate(latestConsumption.billing_period, isArabic)
              : isArabic
                ? "لا توجد فترة فوترة"
                : "No billing period"}
          </span>
        </div>

        <div className="cx-metric-card">
          <div className="cx-metric-icon purple">
            <CalendarDays size={21} />
          </div>

          <p className="cx-metric-label">
            {isArabic ? "آخر قراءة للعداد" : "Latest meter reading"}
          </p>

          <h3>
            {latestReading
              ? `${Number(latestReading.reading_value).toFixed(2)} kWh`
              : "—"}
          </h3>

          <span className="cx-metric-detail">
            {latestReading
              ? translateDate(latestReading.reading_date, isArabic)
              : isArabic
                ? "لا توجد قراءات بعد"
                : "No readings yet"}
          </span>
        </div>

        <div className="cx-metric-card">
          <div className="cx-metric-icon green">
            <Activity size={21} />
          </div>

          <p className="cx-metric-label">
            {isArabic
              ? "إجمالي الاستهلاك المسجل"
              : "Total recorded consumption"}
          </p>

          <h3>{totalConsumption.toFixed(2)} kWh</h3>

          <span className="cx-metric-detail">
            {isArabic
              ? `خلال ${consumption.length} فترة فوترة`
              : `Across ${consumption.length} billing period(s)`}
          </span>
        </div>
      </div>

      <section className="cx-card cx-chart-card">
        <div className="cx-section-heading">
          <div>
            <h2>
              {isArabic ? "نظرة عامة على الاستهلاك" : "Consumption Overview"}
            </h2>

            <p>
              {isArabic
                ? "قارن استهلاك الكهرباء حسب فترة الفوترة"
                : "Compare your electricity usage by billing period"}
            </p>
          </div>
        </div>

        {consumption.length === 0 ? (
          <p className="cx-empty">
            {isArabic
              ? "لا توجد بيانات استهلاك حالياً."
              : "No consumption data available yet."}
          </p>
        ) : (
          <>
            <div className="cx-chart-summary">
              <div>
                <h3>{totalConsumption.toFixed(2)} kWh</h3>
                <p>
                  {isArabic
                    ? "إجمالي الاستهلاك المسجل"
                    : "Total recorded consumption"}
                </p>
              </div>

              <span className="cx-chart-legend">
                <i /> {isArabic ? "الاستهلاك" : "Consumption"}
              </span>
            </div>

            <div className="cx-bar-chart">
              {[...consumption].reverse().slice(-6).map((item, index, arr) => (
                <div className="cx-bar-column" key={item.id}>
                  <span className="cx-bar-value">
                    {Number(item.consumption_kwh).toFixed(0)}
                  </span>

                  <div className="cx-bar-track">
                    <div
                      className={`cx-bar ${
                        index === arr.length - 1 ? "active" : ""
                      }`}
                      style={{
                        height: `${Math.max(
                          (Number(item.consumption_kwh) / maxConsumption) * 100,
                          3
                        )}%`,
                      }}
                    />
                  </div>

                  <span className="cx-bar-label">
                    {translateDate(item.billing_period, isArabic)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="cx-card cx-table-card">
        <div className="cx-section-heading">
          <div>
            <h2>{isArabic ? "سجل الاستهلاك" : "Consumption History"}</h2>

            <p>
              {isArabic
                ? "سجل استهلاكك الشهري"
                : "Your recorded monthly usage"}
            </p>
          </div>

         
<ExportCsvButton
  filename="consumption-history.csv"
  label={isArabic ? "تنزيل البيانات" : "Download CSV"}
  headers={[
    isArabic ? "الفترة" : "Period",
    isArabic ? "الاستهلاك" : "Consumption",
    isArabic ? "مبلغ الفاتورة" : "Bill Amount",
    isArabic ? "الحالة" : "Status",
  ]}
  rows={consumption.map((item) => [
    translateDate(item.billing_period, isArabic),
    `${Number(item.consumption_kwh).toFixed(2)} kWh`,
    Number(item.amount).toFixed(2),
    translateStatus(item.bill_status, isArabic),
  ])}
/>

        </div>

        {consumption.length === 0 ? (
          <p className="cx-empty">
            {isArabic
              ? "لا توجد سجلات استهلاك بعد."
              : "No consumption records are available yet."}
          </p>
        ) : (
          <div className="cx-table-wrap">
            <table className="cx-table">
              <thead>
                <tr>
                  <th>{isArabic ? "الفترة" : "Period"}</th>
                  <th>{isArabic ? "الاستهلاك" : "Consumption"}</th>
                  <th>{isArabic ? "مبلغ الفاتورة" : "Bill Amount"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                </tr>
              </thead>

              <tbody>
                {consumption.map((item) => (
                  <tr key={item.id}>
                    <td>{translateDate(item.billing_period, isArabic)}</td>

                    <td>
                      {Number(item.consumption_kwh).toFixed(2)} kWh
                    </td>

                    <td>{Number(item.amount).toFixed(2)}</td>

                    <td>
                      <span
                        className={`cx-status ${
                          item.bill_status === "PAID" ? "paid" : "unpaid"
                        }`}
                      >
                        {translateStatus(item.bill_status, isArabic)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cx-card cx-table-card">
        <div className="cx-section-heading">
          <div>
            <h2>
              {isArabic ? "سجل قراءات العداد" : "Meter Reading History"}
            </h2>

            <p>
              {isArabic
                ? "القراءات المسجلة لعدادك"
                : "Readings submitted for your meter"}
            </p>
          </div>

          <Zap size={20} color="#1D4ED8" />
        </div>

        {readings.length === 0 ? (
          <p className="cx-empty">
            {isArabic
              ? "لا توجد قراءات للعداد بعد."
              : "No meter readings are available yet."}
          </p>
        ) : (
          <div className="cx-table-wrap">
            <table className="cx-table">
              <thead>
                <tr>
                  <th>{isArabic ? "العداد" : "Meter"}</th>
                  <th>{isArabic ? "القراءة" : "Reading"}</th>
                  <th>{isArabic ? "التاريخ" : "Date"}</th>
                  <th>{isArabic ? "الصورة" : "Photo"}</th>
                  <th>{isArabic ? "الحالة" : "Status"}</th>
                </tr>
              </thead>

              <tbody>
                {readings.map((reading, index) => (
                  <tr
                    key={`${reading.meter_number}-${reading.reading_date}-${index}`}
                  >
                    <td>{reading.meter_number ?? "—"}</td>

                    <td>
                      {Number(reading.reading_value).toFixed(2)} kWh
                    </td>

                    <td>
                      {translateDate(reading.reading_date, isArabic)}
                    </td>

                    <td>
                      {reading.photo_data_base64 &&
                      ["image/jpeg", "image/png", "image/webp"].includes(
                        reading.photo_mime ?? ""
                      ) ? (
                        <img
                          src={`data:${reading.photo_mime};base64,${reading.photo_data_base64}`}
                          alt={
                            isArabic
                              ? "صورة قراءة العداد"
                              : "Meter reading photo"
                          }
                          style={{
                            width: "90px",
                            height: "70px",
                            objectFit: "cover",
                            borderRadius: "8px",
                          }}
                        />
                      ) : (
                        <span className="cx-since">
                          {isArabic ? "لا توجد صورة" : "No photo"}
                        </span>
                      )}
                    </td>

                    <td>
                      <span className="cx-status neutral">
                        {translateStatus(reading.status, isArabic)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

export default function ConsumptionPage() {
  return (
    <Suspense
      fallback={
        <p className="cx-loading">
          Loading consumption...
        </p>
      }
    >
      <ConsumptionContent />
    </Suspense>
  );
}
