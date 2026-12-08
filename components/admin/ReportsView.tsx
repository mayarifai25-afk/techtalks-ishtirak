"use client";
import { useEffect, useMemo, useState } from "react";
import type { Key } from "@/i18n/dict";
import { useI18n } from "@/i18n/provider";
import { monthStartBack, todayBeirut } from "@/lib/admin/util";
import { BarChart, Donut, GroupedBars } from "./charts";
import { Badge, LoadError, Page, qs, Sk, TableSkeleton, usd, kwh, useMonthLabel, useQuery } from "./ui";

type Report = {
  range: { from: string; to: string };
  kpi: { consumptionKwh: string; billed: string; collected: string; outstanding: string; outstandingCount: number; overdueCount: number };
  monthly: { month: string; kwh: number; billed: number; collected: number }[];
  paidVsUnpaid: { paid: { count: number; amount: string }; unpaid: { count: number; amount: string } };
  workers: { userId: string; name: string; role: "ADMIN" | "WORKER" | "CUSTOMER"; count: number; total: string; share: number }[];
  outstanding: { id: string; billingPeriod: string; amount: string; dueDate: string; customerName: string; meterNumber: string | null; overdue: boolean }[];
};

const safeCell = (v: string | number) => {
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function ReportsView({ withHero = true }: { withHero?: boolean }) {
  const { t } = useI18n();
  const month = useMonthLabel();
  // The current date is read in an effect (browser only): Next's cacheComponents rejects
  // reading the clock while a client component is being pre-rendered.
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const today = todayBeirut();
    setFrom(monthStartBack(today, 5));
    setTo(today);
    setReady(true);
  }, []);
  const bad = ready && (!from || !to || from > to);
  const { data, error, loading, reload } = useQuery<Report>(ready && !bad ? `/api/admin/reports?${qs({ from, to })}` : null);
  const labels = useMemo(() => (data ? data.monthly.map((m) => month(m.month)) : []), [data, month]);

  function exportCsv() {
    if (!data) return;
    const rows: (string | number)[][] = [
      ["Ishtirak report", data.range.from, data.range.to], [],
      ["Totals"], ["Consumption kWh", data.kpi.consumptionKwh], ["Billed USD", data.kpi.billed], ["Collected USD", data.kpi.collected], ["Outstanding USD", data.kpi.outstanding], [],
      ["Month", "kWh", "Billed USD", "Collected USD"], ...data.monthly.map((m) => [m.month, m.kwh, m.billed.toFixed(2), m.collected.toFixed(2)]), [],
      ["Paid bills", data.paidVsUnpaid.paid.count, data.paidVsUnpaid.paid.amount], ["Unpaid bills", data.paidVsUnpaid.unpaid.count, data.paidVsUnpaid.unpaid.amount], [],
      ["Recorded by", "Role", "Payments", "Total cash USD", "Share %"], ...data.workers.map((w) => [w.name, w.role, w.count, w.total, w.share]), [],
      ["Outstanding bill period", "Customer", "Meter", "Amount USD", "Due date", "Overdue"], ...data.outstanding.map((o) => [o.billingPeriod, o.customerName, o.meterNumber ?? "", o.amount, o.dueDate, o.overdue ? "yes" : "no"]),
    ];
    const csv = "\ufeff" + rows.map((r) => r.map(safeCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `ishtirak-report-${data.range.from}_${data.range.to}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  const kpis: { key: Key; v: string; cls: string }[] = data ? [
    { key: "rp.kpi.consumption", v: `${kwh(data.kpi.consumptionKwh)} ${t("x.kwh")}`, cls: "" },
    { key: "rp.kpi.billed", v: usd(data.kpi.billed), cls: "a" },
    { key: "rp.kpi.collected", v: usd(data.kpi.collected), cls: "g" },
    { key: "rp.kpi.outstanding", v: usd(data.kpi.outstanding), cls: "r" },
  ] : [];

  return (
    <Page titleKey="nav.rep" subKey="rp.sub" withHero={withHero}>
      <div className="bar">
        <label style={{ margin: 0 }} htmlFor="rp-from">{t("x.from")}</label>
        <input id="rp-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        <label style={{ margin: 0 }} htmlFor="rp-to">{t("x.to")}</label>
        <input id="rp-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        <span className="sp"><button type="button" className="btn d" onClick={exportCsv} disabled={!data || bad}>{t("rp.export")}</button></span>
      </div>
      {bad ? <div className="note e" role="alert">{t("rp.rangeErr")}</div> : null}
      {error && !data ? <div className="card"><LoadError onRetry={reload} /></div> : !data ? (
        <><div className="kpi">{[0, 1, 2, 3].map((i) => <div className="card" key={i}><Sk w="55%" h={22} /><div style={{ height: 8 }} /><Sk w="40%" /></div>)}</div><div className="card"><TableSkeleton cols={4} /></div></>
      ) : (
        <div style={{ opacity: loading ? 0.6 : 1 }}>
          <div className="kpi">
            {kpis.map((k) => (
              <div className="card stat" key={k.key} style={{ cursor: "default" }}>
                <div className={`si ${k.cls}`} aria-hidden="true"><svg className="ic" viewBox="0 0 24 24"><path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16V8" /></svg></div>
                <div><b>{k.v}</b><span>{t(k.key)}</span></div>
              </div>
            ))}
          </div>
          <div className="g g2">
            <div className="card"><h3><span>{t("rp.consumption")}</span></h3><BarChart values={data.monthly.map((m) => m.kwh)} labels={labels} label={t("rp.consumption")} /></div>
            <div className="card">
              <h3><span>{t("rp.revenue")}</span></h3>
              <GroupedBars a={data.monthly.map((m) => m.billed)} b={data.monthly.map((m) => m.collected)} labels={labels} label={t("rp.revenue")} />
              <div className="lg"><span><i style={{ background: "#2563EB" }} />{t("rp.billed")}</span><span><i style={{ background: "#16a34a" }} />{t("rp.collected")}</span></div>
            </div>
          </div>
          <div className="g g2">
            <div className="card">
              <h3><span>{t("rp.paidVsUnpaid")}</span></h3>
              <Donut label={t("rp.paidVsUnpaid")} items={[
                { label: t("st.Paid"), value: data.paidVsUnpaid.paid.count, color: "#16a34a" },
                { label: t("st.Unpaid"), value: data.paidVsUnpaid.unpaid.count, color: "#dc2626" },
              ]} />
              <p className="hint">{t("rp.fullPaymentOnly")}</p>
            </div>
            <div className="card">
              <h3><span>{t("rp.cashByWorker")}</span></h3>
              {data.workers.length === 0 ? <div className="empty">{t("rp.noPayments")}</div> : (
                <BarChart values={data.workers.map((w) => Number(w.total))} labels={data.workers.map((w) => w.name.split(" ")[0])} color="#F59E0B" prefix="$" label={t("rp.cashByWorker")} />
              )}
            </div>
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3><span>{t("rp.workerSummary")}</span></h3>
            {data.workers.length === 0 ? <div className="empty">{t("rp.noPayments")}</div> : (
              <div className="tw"><table>
                <thead><tr><th>{t("rp.col.worker")}</th><th>{t("rp.col.payments")}</th><th>{t("rp.col.total")}</th><th>{t("rp.col.share")}</th></tr></thead>
                <tbody>{data.workers.map((w) => (
                  <tr key={w.userId}>
                    <td data-l={t("rp.col.worker")}><b>{w.name}</b> <em style={{ color: "var(--n)", fontStyle: "normal" }}>{t(`rp.role.${w.role}` as Key)}</em></td>
                    <td data-l={t("rp.col.payments")}>{w.count}</td><td data-l={t("rp.col.total")}>{usd(w.total)}</td>
                    <td data-l={t("rp.col.share")}><Badge kind="in">{w.share}%</Badge></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
          <div className="card">
            <h3><span>{t("rp.outstanding")}</span><span>{data.kpi.overdueCount > 0 ? <Badge kind="no">{t("rp.overdue")}: {data.kpi.overdueCount}</Badge> : null}<Badge kind="wa">{t("rp.billsCount", { n: data.kpi.outstandingCount })}</Badge></span></h3>
            {data.outstanding.length === 0 ? <div className="empty">{t("rp.noOutstanding")}</div> : (
              <div className="tw"><table>
                <thead><tr><th>{t("rp.col.bill")}</th><th>{t("x.customer")}</th><th>{t("x.meter")}</th><th>{t("x.amount")}</th><th>{t("rp.col.due")}</th><th>{t("x.status")}</th></tr></thead>
                <tbody>{data.outstanding.map((o) => (
                  <tr key={o.id}>
                    <td data-l={t("rp.col.bill")}>{o.billingPeriod}</td><td data-l={t("x.customer")}><b>{o.customerName}</b></td>
                    <td data-l={t("x.meter")} dir="ltr">{o.meterNumber ?? t("x.dash")}</td><td data-l={t("x.amount")}>{usd(o.amount)}</td>
                    <td data-l={t("rp.col.due")}>{o.dueDate}</td>
                    <td data-l={t("x.status")}><Badge kind={o.overdue ? "no" : "wa"}>{o.overdue ? t("rp.overdue") : t("st.Unpaid")}</Badge></td>
                  </tr>
                ))}</tbody>
              </table></div>
            )}
          </div>
        </div>
      )}
    </Page>
  );
}
