"use client";
import Link from "next/link";
import type { Key } from "@/i18n/dict";
import { useI18n } from "@/i18n/provider";
import { BarChart, Donut, LineChart } from "./charts";
import { Badge, Hero, LoadError, Sk, kwh, useMonthLabel, useQuery, usd } from "./ui";

type Overview = {
  stats: { customers: number; subscriptions: number; workers: number; meters: number; monthlyKwh: number; monthlyRevenue: number; unpaid: number; paid: number };
  monthly: { month: string; kwh: number; revenue: number }[];
  paymentStats: { paid: number; unpaid: number };
  recentCustomers: { id: string; fullName: string; area: string | null; address: string }[];
  latestReadings: { id: string; meterNumber: string | null; value: string; status: "ACCEPTED" | "FLAGGED" | "APPROVED" | "REJECTED" }[];
  recentBills: { id: string; amount: string; status: "PAID" | "UNPAID"; period: string; customerName: string }[];
  recentPayments: { id: string; amount: string; method: "CASH"; customerName: string }[];
  workerActivity: { userId: string; name: string; readings: number; cash: number }[];
};

const ICON: Record<string, string> = {
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3 3 0 010 6M22 20c0-3-1.5-4.5-4-5"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  gauge: '<path d="M4 18a9 9 0 1116 0"/><path d="M12 13l4-4"/>',
  zap: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  warn: '<path d="M12 3l10 18H2zM12 10v5M12 18v.1"/>',
  file: '<path d="M6 2h9l5 5v15H6zM14 2v6h6M9 13h8M9 17h8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const Ic = ({ n }: { n: string }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICON[n] }} />;

function Stat({ icon, value, labelKey, tone = "", href }: { icon: string; value: string | number; labelKey: Key; tone?: string; href: string }) {
  const { t } = useI18n();
  return (
    <Link href={href} className="card stat" style={{ color: "inherit", textDecoration: "none" }}>
      <div className={`si ${tone}`}><Ic n={icon} /></div>
      <div className="sv"><b className={String(value).length > 9 ? "long" : undefined}>{value}</b><span>{t(labelKey)}</span></div>
    </Link>
  );
}

const readingKind = (s: Overview["latestReadings"][number]["status"]) => (s === "FLAGGED" ? "wa" : s === "REJECTED" ? "no" : "ok");

/** Dashboard overview with every figure read from the database (/api/admin/overview). */
export function OverviewLiveView({ withHero = true }: { withHero?: boolean }) {
  const { t } = useI18n();
  const month = useMonthLabel();
  const { data, error, reload } = useQuery<Overview>("/api/admin/overview");
  const labels = data ? data.monthly.map((m) => month(m.month)) : [];
  const none = <div className="empty" style={{ padding: 14 }}>{t("dash.noData")}</div>;

  return (
    <>
      {withHero ? <Hero title={t("dash.title")} sub={t("dash.sub")} /> : null}
      <div className="wrap">
        {error && !data ? <div className="card"><LoadError onRetry={reload} /></div> : !data ? (
          <div aria-busy="true">
            <div className="g g4">{Array.from({ length: 8 }).map((_, i) => <div className="card" key={i}><Sk w="55%" h={22} /><div style={{ height: 8 }} /><Sk w="40%" /></div>)}</div>
            <div className="card"><Sk h={120} /></div>
          </div>
        ) : (
          <>
            <div className="g g4">
              <Stat icon="users" value={data.stats.customers.toLocaleString("en-US")} labelKey="stat.customers" href="/admin/customers" />
              <Stat icon="ok" value={data.stats.subscriptions.toLocaleString("en-US")} labelKey="stat.subs" tone="g" href="/admin/tariffs" />
              <Stat icon="users" value={data.stats.workers.toLocaleString("en-US")} labelKey="stat.workers" href="/admin/workers" />
              <Stat icon="gauge" value={data.stats.meters.toLocaleString("en-US")} labelKey="stat.meters" href="/admin/meters" />
              <Stat icon="zap" value={kwh(data.stats.monthlyKwh)} labelKey="stat.kwh" tone="a" href="/admin/reports" />
              <Stat icon="cash" value={usd(data.stats.monthlyRevenue)} labelKey="stat.revenue" tone="g" href="/admin/reports" />
              <Stat icon="warn" value={data.stats.unpaid.toLocaleString("en-US")} labelKey="stat.unpaid" tone="r" href="/admin/reports" />
              <Stat icon="file" value={data.stats.paid.toLocaleString("en-US")} labelKey="stat.paid" tone="g" href="/admin/reports" />
            </div>

            <div className="card" style={{ marginBottom: 16 }}>
              <h3><span>{t("dash.quick")}</span></h3>
              <div className="q">
                <Link className="btn" href="/admin/customers"><Ic n="plus" />{t("dash.addCustomer")}</Link>
                <Link className="btn d" href="/admin/workers"><Ic n="plus" />{t("dash.addWorker")}</Link>
                <Link className="btn o" href="/admin/meters"><Ic n="gauge" />{t("dash.registerMeter")}</Link>
              </div>
            </div>

            <div className="g g2">
              <div className="card"><h3><span>{t("dash.consumption")}</span></h3><BarChart values={data.monthly.map((m) => Math.round(m.kwh / 100) / 10)} labels={labels} label={t("dash.consumption")} /></div>
              <div className="card"><h3><span>{t("dash.revenueK")}</span></h3><BarChart values={data.monthly.map((m) => Math.round(m.revenue / 10) / 100)} labels={labels} color="#F59E0B" prefix="$" label={t("dash.revenueK")} /></div>
            </div>
            <div className="g g21">
              <div className="card"><h3><span>{t("dash.trend")}</span></h3><LineChart values={data.monthly.map((m) => m.kwh)} labels={labels} label={t("dash.trend")} /></div>
              <div className="card"><h3><span>{t("dash.payStats")}</span></h3>
                <Donut label={t("dash.payStats")} items={[{ label: t("st.Paid"), value: data.paymentStats.paid, color: "#16a34a" }, { label: t("st.Unpaid"), value: data.paymentStats.unpaid, color: "#dc2626" }]} />
              </div>
            </div>

            <div className="g g3">
              <div className="card"><h3><span>{t("dash.recentCustomers")}</span></h3>
                {data.recentCustomers.length === 0 ? none : data.recentCustomers.map((c) => <div className="li" key={c.id}><span>{c.fullName}</span><em>{c.area ?? c.address}</em></div>)}
              </div>
              <div className="card"><h3><span>{t("dash.latestReadings")}</span></h3>
                {data.latestReadings.length === 0 ? none : data.latestReadings.map((r) => (
                  <div className="li" key={r.id}><span dir="ltr">{r.meterNumber ?? t("x.dash")} · {kwh(r.value)}</span><Badge kind={readingKind(r.status)}>{t(`st.${r.status}` as Key)}</Badge></div>
                ))}
              </div>
              <div className="card"><h3><span>{t("dash.recentBills")}</span></h3>
                {data.recentBills.length === 0 ? none : data.recentBills.map((b) => (
                  <div className="li" key={b.id}><span>{b.customerName} · {usd(b.amount)}</span><Badge kind={b.status === "PAID" ? "ok" : "no"}>{t(`st.${b.status}` as Key)}</Badge></div>
                ))}
              </div>
            </div>
            <div className="g g2">
              <div className="card"><h3><span>{t("dash.recentPayments")}</span></h3>
                {data.recentPayments.length === 0 ? none : data.recentPayments.map((p) => (
                  <div className="li" key={p.id}><span>{p.customerName} · {usd(p.amount)}</span><Badge kind="in">{t(`st.${p.method}` as Key)}</Badge></div>
                ))}
              </div>
              <div className="card"><h3><span>{t("dash.workerActivity")}</span></h3>
                {data.workerActivity.length === 0 ? none : data.workerActivity.map((w) => (
                  <div className="li" key={w.userId}><span>{w.name}</span><em>{w.readings} {t("dash.readingsWord")} · {usd(w.cash)}</em></div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
}
