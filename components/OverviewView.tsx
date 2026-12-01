"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Bars, Donut, Line } from "./Charts";
import { Hero } from "./Hero";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "@/i18n/provider";
import type { Key } from "@/i18n/dict";

// Sample data copied from the design (Ishtirak_Admin.html). Real queries come in a later sprint.
const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"] as const;
const MWH = [168, 181, 196, 204, 198, 212];
const REV = [33, 36, 38, 40, 39, 42];
const STATS: { icon: IconName; value: string; label: Key; tone: string; href: string }[] = [
  { icon: "users", value: "1,248", label: "stat.customers", tone: "", href: "/admin/customers" },
  { icon: "ok", value: "1,126", label: "stat.subs", tone: "g", href: "/admin/tariffs" },
  { icon: "users", value: "18", label: "stat.workers", tone: "", href: "/admin/workers" },
  { icon: "gauge", value: "1,190", label: "stat.meters", tone: "", href: "/admin/meters" },
  { icon: "zap", value: "212,480", label: "stat.kwh", tone: "a", href: "/admin/reports" },
  { icon: "cash", value: "$42,490", label: "stat.revenue", tone: "g", href: "/admin/reports" },
  { icon: "warn", value: "184", label: "stat.unpaid", tone: "r", href: "/admin/billing" },
  { icon: "file", value: "97", label: "stat.partial", tone: "a", href: "/admin/billing" },
];
const CUSTOMERS = [["Ali Hamdan", "Baalbek"], ["Fatima Ali", "Baalbek"], ["Ahmad Khoury", "Baalbek"]];
const READINGS = [["M001", "1387.6", "Accepted"], ["M002", "2300", "Accepted"], ["M003", "1800", "Flagged"], ["M004", "2750", "Duplicate"]];
const BILLS = [["B-1041", "45", "Unpaid"], ["B-1040", "40", "Paid"], ["B-1039", "38.5", "Partially Paid"], ["B-1038", "42", "Unpaid"]];
const PAYMENTS = [["Hussein Saleh", "40"], ["Sara Mansour", "20"], ["Ahmad Khoury", "62"], ["Fatima Hussein", "45"]];
const WORKERS = [["Ahmad Youssef", 38, "$3,840"], ["Sara Haidar", 30, "$2,910"], ["Hussein Fakih", 25, "$2,140"], ["Ali Mhanna", 9, "$720"]] as const;
const TONE: Record<string, string> = { Paid: "ok", Unpaid: "no", "Partially Paid": "wa", Accepted: "ok", Flagged: "wa", Rejected: "no", Duplicate: "in" };

function Card({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return <div className="card"><h3><span><Icon name={icon} />{title}</span></h3>{children}</div>;
}

export function OverviewView() {
  const { t } = useI18n();
  const labels = MONTHS.map((m) => t(`m.${m}` as Key));
  const badge = (s: string) => <span className={`b ${TONE[s] ?? "mu"}`}>{t(`st.${s}` as Key)}</span>;
  const quick: { label: Key; icon: IconName; href: string; cls: string }[] = [
    { label: "dash.addCustomer", icon: "plus", href: "/admin/customers", cls: "btn" },
    { label: "dash.addWorker", icon: "plus", href: "/admin/workers?new=1", cls: "btn d" },
    { label: "dash.registerMeter", icon: "gauge", href: "/admin/meters", cls: "btn o" },
    { label: "dash.addReading", icon: "cpu", href: "/admin/readings", cls: "btn o" },
    { label: "dash.genBill", icon: "file", href: "/admin/billing", cls: "btn o" },
  ];

  return (
    <>
      <Hero title={t("dash.title")} sub={t("dash.sub")} />
      <div className="wrap">
        <div className="g g4">
          {STATS.map((s) => (
            <Link key={s.label} href={s.href} prefetch={false} className="card stat" style={{ textDecoration: "none", color: "inherit" }}>
              <div className={`si ${s.tone}`}><Icon name={s.icon} /></div>
              <div><b>{s.value}</b><span>{t(s.label)}</span></div>
            </Link>
          ))}
        </div>

        <div className="card" style={{ marginBottom: 16 }}>
          <h3><span><Icon name="zap" />{t("dash.quick")}</span></h3>
          <div className="q">
            {quick.map((q) => (
              <Link key={q.label} href={q.href} prefetch={false} className={q.cls} style={{ textDecoration: "none" }}><Icon name={q.icon} />{t(q.label)}</Link>
            ))}
          </div>
        </div>

        <div className="g g2">
          <Card icon="chart" title={t("dash.consumption")}><Bars data={MWH} labels={labels} color="#2563EB" /></Card>
          <Card icon="cash" title={t("dash.revenueK")}><Bars data={REV} labels={labels} color="#F59E0B" prefix="$" /></Card>
        </div>

        <div className="g g21">
          <Card icon="zap" title={t("dash.trend")}><Line data={MWH} labels={labels} color="#2563EB" /></Card>
          <Card icon="card" title={t("dash.payStats")}>
            <Donut items={[
              { label: t("st.Paid"), value: 845, color: "#16a34a" },
              { label: t("st.Unpaid"), value: 184, color: "#dc2626" },
              { label: t("st.Partially Paid"), value: 97, color: "#F59E0B" },
            ]} />
          </Card>
        </div>

        <div className="g g3">
          <Card icon="users" title={t("dash.recentCustomers")}>{CUSTOMERS.map(([n, a]) => <div className="li" key={n}>{n}<em>{a}</em></div>)}</Card>
          <Card icon="cpu" title={t("dash.latestReadings")}>{READINGS.map(([m, v, s]) => <div className="li" key={m}>{m} · {v}{badge(s)}</div>)}</Card>
          <Card icon="file" title={t("dash.recentBills")}>{BILLS.map(([id, a, s]) => <div className="li" key={id}>{id} · ${a}{badge(s)}</div>)}</Card>
        </div>

        <div className="g g2">
          <Card icon="card" title={t("dash.recentPayments")}>{PAYMENTS.map(([n, a]) => <div className="li" key={n}>{n} · ${a}{badge("Cash")}</div>)}</Card>
          <Card icon="users" title={t("dash.workerActivity")}>{WORKERS.map(([n, r, c]) => <div className="li" key={n}>{n}<em>{r} {t("dash.readingsWord")} · {c}</em></div>)}</Card>
        </div>
      </div>
    </>
  );
}
