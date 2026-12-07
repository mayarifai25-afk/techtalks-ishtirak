import { Suspense } from "react";
import { cookies } from "next/headers";
import EmptyState from "@/components/customer/EmptyState";
import TodayDate from "@/components/customer/TodayDate";
import { firstName, getCurrentCustomer } from "@/lib/customer";
import { getSql } from "@/lib/neon";
import {
  Zap,
  Wallet,
  FileText,
  Receipt,
} from "lucide-react";

export const instant = false;

type StatsRow = {
  latest_consumption: string;
  latest_period: string | null;
  outstanding_balance: string;
  unpaid_count: number;
  latest_bill_amount: string | null;
  latest_bill_status: string | null;
};

type MonthRow = {
  month: string;
  consumption: string;
};

async function OverviewContent() {
  const cookieStore = await cookies();
  const locale = cookieStore.get("ishtirak-locale")?.value;
  const isArabic = locale === "ar";

  const { customer, error } = await getCurrentCustomer();

  if (!customer) return <EmptyState error={error} />;

  const sql = getSql();

  const rows = (await sql`
    SELECT
      COALESCE((
        SELECT b.consumption_kwh::text
        FROM bills b
        JOIN subscriptions s ON s.id = b.subscription_id
        JOIN meters m ON m.id = s.meter_id
        WHERE m.customer_id = ${customer.id}::uuid
        ORDER BY b.issue_date DESC
        LIMIT 1
      ), '0') AS latest_consumption,

      (
        SELECT to_char(b.billing_period, 'Mon YYYY')
        FROM bills b
        JOIN subscriptions s ON s.id = b.subscription_id
        JOIN meters m ON m.id = s.meter_id
        WHERE m.customer_id = ${customer.id}::uuid
        ORDER BY b.issue_date DESC
        LIMIT 1
      ) AS latest_period,

      COALESCE((
        SELECT SUM(b.amount)
        FROM bills b
        JOIN subscriptions s ON s.id = b.subscription_id
        JOIN meters m ON m.id = s.meter_id
        WHERE m.customer_id = ${customer.id}::uuid
          AND b.bill_status = 'UNPAID'
      ), 0)::text AS outstanding_balance,

      (
        SELECT COUNT(*)::int
        FROM bills b
        JOIN subscriptions s ON s.id = b.subscription_id
        JOIN meters m ON m.id = s.meter_id
        WHERE m.customer_id = ${customer.id}::uuid
          AND b.bill_status = 'UNPAID'
      ) AS unpaid_count,

      (
        SELECT b.amount::text
        FROM bills b
        JOIN subscriptions s ON s.id = b.subscription_id
        JOIN meters m ON m.id = s.meter_id
        WHERE m.customer_id = ${customer.id}::uuid
        ORDER BY b.issue_date DESC
        LIMIT 1
      ) AS latest_bill_amount,

      (
        SELECT b.bill_status::text
        FROM bills b
        JOIN subscriptions s ON s.id = b.subscription_id
        JOIN meters m ON m.id = s.meter_id
        WHERE m.customer_id = ${customer.id}::uuid
        ORDER BY b.issue_date DESC
        LIMIT 1
      ) AS latest_bill_status
  `) as StatsRow[];

  const monthlyRows = (await sql`
    SELECT
      to_char(date_trunc('month', b.billing_period), 'Mon YY') AS month,
      SUM(b.consumption_kwh)::text AS consumption
    FROM bills b
    JOIN subscriptions s ON s.id = b.subscription_id
    JOIN meters m ON m.id = s.meter_id
    WHERE m.customer_id = ${customer.id}::uuid
    GROUP BY date_trunc('month', b.billing_period)
    ORDER BY date_trunc('month', b.billing_period) DESC
    LIMIT 6
  `) as MonthRow[];

  const stats = rows[0];
  const months = [...monthlyRows].reverse();

  const maxConsumption = Math.max(
    ...months.map((item) => Number(item.consumption)),
    1
  );

  const cards = [
    {
      title: isArabic ? "آخر استهلاك" : "Latest Consumption",
      value: `${stats?.latest_consumption ?? "0"} kWh`,
      detail: stats?.latest_period ?? (isArabic ? "لا توجد فاتورة بعد" : "No bill yet"),
      icon: Zap,
      color: "blue",
    },
    {
      title: isArabic ? "الرصيد المستحق" : "Outstanding Balance",
      value: Number(stats?.outstanding_balance ?? 0).toFixed(2),
      detail: isArabic ? "إجمالي الفواتير غير المدفوعة" : "Total unpaid bills",
      icon: Wallet,
      color: "orange",
    },
    {
      title: isArabic ? "الفواتير غير المدفوعة" : "Unpaid Bills",
      value: String(stats?.unpaid_count ?? 0),
      detail: isArabic ? "فواتير بانتظار الدفع" : "Bills waiting for payment",
      icon: FileText,
      color: "green",
    },
    {
      title: isArabic ? "آخر فاتورة" : "Latest Bill",
      value: stats?.latest_bill_amount
        ? Number(stats.latest_bill_amount).toFixed(2)
        : "—",
      detail: stats?.latest_bill_status
        ? stats.latest_bill_status === "UNPAID"
          ? isArabic ? "غير مدفوعة" : "UNPAID"
          : stats.latest_bill_status === "PAID"
            ? isArabic ? "مدفوعة" : "PAID"
            : stats.latest_bill_status
        : isArabic ? "لا توجد فاتورة بعد" : "No bill yet",
      icon: Receipt,
      color: "purple",
    },
  ];

  return (
    <>
      <section className="cx-hero">
        <div>
          <span className="cx-hero-label">
            {isArabic ? "بوابة المشترك" : "CUSTOMER PORTAL"}
          </span>

          <h2>
            {isArabic ? "أهلاً بعودتك،" : "Welcome back, "}
            {firstName(customer.fullName)}!
          </h2>

          <p>
            {isArabic
              ? "إليك ملخص حساب الكهرباء الخاص بك."
              : "Here is an overview of your electricity account."}
          </p>

          <TodayDate />
        </div>

        <div className="cx-hero-icon">
          <Zap size={38} />
        </div>
      </section>

      <section className="cx-section">
        <div className="cx-section-heading">
          <div>
            <h2>{isArabic ? "ملخص الحساب" : "Account Summary"}</h2>
            <p>
              {isArabic
                ? "نظرة سريعة على حسابك"
                : "Your account at a glance"}
            </p>
          </div>
        </div>

        <div className="cx-metric-grid">
          {cards.map((card) => {
            const Icon = card.icon;

            return (
              <div className="cx-metric-card" key={card.title}>
                <div className={`cx-metric-icon ${card.color}`}>
                  <Icon size={21} />
                </div>

                <p className="cx-metric-label">{card.title}</p>
                <h3>{card.value}</h3>
                <span className="cx-metric-detail">{card.detail}</span>
                <span className="cx-card-decoration" />
              </div>
            );
          })}
        </div>
      </section>

      <section className="cx-card cx-chart-card">
        <div className="cx-section-heading">
          <div>
            <h2>
              {isArabic ? "الاستهلاك الشهري" : "Monthly Consumption"}
            </h2>

            <p>
              {isArabic
                ? "استهلاك الطاقة خلال فترات الفوترة المتاحة"
                : "Your energy use over available billing periods"}
            </p>
          </div>

          <span className="cx-period-pill">
            {isArabic ? "آخر 6 أشهر" : "Last 6 months"}
          </span>
        </div>

        {months.length === 0 ? (
          <p className="cx-empty">
            {isArabic
              ? "لا توجد بيانات استهلاك شهرية حالياً."
              : "No monthly consumption data available yet."}
          </p>
        ) : (
          <>
            <div className="cx-chart-summary">
              <div>
                <h3>
                  {months
                    .reduce(
                      (sum, item) => sum + Number(item.consumption),
                      0
                    )
                    .toFixed(2)}{" "}
                  kWh
                </h3>

                <p>{isArabic ? "إجمالي الاستهلاك" : "Total consumption"}</p>
              </div>

              <span className="cx-chart-legend">
                <i />
                {isArabic ? "الاستهلاك الشهري" : "Monthly usage"}
              </span>
            </div>

            <div className="cx-bar-chart">
              {months.map((item, index) => (
                <div className="cx-bar-column" key={item.month}>
                  <span className="cx-bar-value">
                    {Number(item.consumption).toFixed(0)}
                  </span>

                  <div className="cx-bar-track">
                    <div
                      className={`cx-bar ${
                        index === months.length - 1 ? "active" : ""
                      }`}
                      style={{
                        height: `${Math.max(
                          (Number(item.consumption) / maxConsumption) * 100,
                          3
                        )}%`,
                      }}
                    />
                  </div>

                  <span className="cx-bar-label">{item.month}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}

export default function OverviewPage() {
  return (
    <Suspense
      fallback={<p className="cx-loading">Loading overview...</p>}
    >
      <OverviewContent />
    </Suspense>
  );
}
