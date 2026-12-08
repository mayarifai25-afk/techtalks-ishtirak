import "./overview.css";
import Link from "next/link";
import { ArrowRight, FileText, Gauge } from "lucide-react";
import EmptyState from "@/components/customer/EmptyState";
import { getCurrentCustomer, getCustomerBillingData } from "@/lib/customer";

export default async function OverviewCards() {
  const { customer, error } = await getCurrentCustomer();
  if (!customer) return <EmptyState error={error} />;
  const { summary, bills, meterReadings } = await getCustomerBillingData(customer.id);

  // Latest accepted reading. Falls back to the newest one if none is accepted.
  const last =
    meterReadings.find((r) => r.status.toUpperCase() === "ACCEPTED") ?? meterReadings[0];
  const hasBalance = summary.currentBalanceUsd > 0;

  // Accepted readings that have no bill yet.
  const unbilled = meterReadings.filter(
    (r) =>
      (r.linkedBillStatus ?? "NOT BILLED").toUpperCase() === "NOT BILLED" &&
      r.status.toUpperCase() === "ACCEPTED"
  ).length;

  // Usage per month for the mini chart (bills arrive newest first).
  const totals = new Map<string, number>();
  for (const b of bills) {
    totals.set(b.billingMonthLabel, (totals.get(b.billingMonthLabel) ?? 0) + b.consumptionKwh);
  }
  const months = [...totals].slice(0, 6).reverse();
  const max = Math.max(...months.map(([, v]) => v), 1);

  const stats = [
    {
      tone: "amber",
      label: "Unpaid bills",
      value: String(summary.unpaidOrDueCount),
      note: "Bills waiting for payment",
    },
    {
      tone: "sky",
      label: "Not billed yet",
      value: String(unbilled),
      note: "Accepted readings without a bill",
    },
    {
      tone: "green",
      label: `Paid in ${summary.paidMonthLabel}`,
      value: `USD ${summary.totalPaidInMonthUsd.toFixed(2)}`,
      note: `Via ${summary.paymentMethodLabel}`,
    },
    {
      tone: "blue",
      label: "Last meter reading",
      value: last ? `${last.readingValue.toLocaleString("en-US")} kWh` : "None",
      note: last ? `${last.readingDateFormatted}, ${last.status.toLowerCase()}` : "No readings yet",
    },
  ];

  return (
    <div className="ov">
      <div className="ov-top">
        <section className="ov-hero">
          <span className="ov-hero-label">Current balance</span>
          <div className="ov-hero-amount">USD {summary.currentBalanceUsd.toFixed(2)}</div>
          <div className="ov-hero-sub">
            ≈ LBP {summary.currentBalanceLbp.toLocaleString("en-US")}
          </div>
          <div className="ov-hero-foot">
            <span className={`ov-chip ${hasBalance ? "due" : "clear"}`}>
              {hasBalance ? summary.dueDateLabel : "No balance due"}
            </span>
            <Link href="/customer/bills" className="ov-hero-link">
              View bill details <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section className="ov-panel">
          <div className="ov-usage-head">
            <div>
              <span className="ov-label">Latest bill usage</span>
              <div className="ov-usage-value">{summary.usageThisPeriodKwh.toFixed(1)} kWh</div>
              <div className="ov-muted">{bills[0]?.billingMonthLabel ?? "No bills yet"}</div>
            </div>
          </div>
          {months.length > 0 ? (
            <div className="ov-spark">
              {months.map(([month, kwh]) => (
                <div key={month} className="ov-spark-col" title={`${month}: ${kwh.toFixed(1)} kWh`}>
                  <i style={{ height: `${Math.max((kwh / max) * 100, 4)}%` }} />
                  <span>{month.slice(0, 3)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="ov-muted">Usage will appear after your first bill.</div>
          )}
        </section>
      </div>

      <div className="ov-stats">
        {stats.map((s) => (
          <div key={s.label} className={`ov-stat ${s.tone}`}>
            <span className="ov-label">{s.label}</span>
            <strong>{s.value}</strong>
            <span className="ov-muted">{s.note}</span>
          </div>
        ))}
      </div>

      <div className="ov-lists">
        <section className="ov-panel">
          <div className="ov-list-head">
            <h2>Recent bills</h2>
            <Link href="/customer/bills" className="ov-more">View all</Link>
          </div>
          {bills.length === 0 && <div className="ov-empty">No bills yet.</div>}
          {bills.slice(0, 4).map((b) => {
            const paid = b.billStatus.toUpperCase() === "PAID";
            return (
              <div key={b.id} className="ov-row">
                <span className="ov-row-ico"><FileText size={16} /></span>
                <div className="ov-row-main">
                  <b>{b.billingMonthLabel}</b>
                  <small>{b.invoiceNumber}</small>
                </div>
                <div className="ov-row-end">
                  <b>USD {b.amountUsd.toFixed(2)}</b>
                  <span className={`ov-pill ${paid ? "ok" : "warn"}`}>
                    {b.billStatus.replace("_", " ")}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        <section className="ov-panel">
          <div className="ov-list-head">
            <h2>Recent readings</h2>
            <Link href="/customer/bills" className="ov-more">View all</Link>
          </div>
          {meterReadings.length === 0 && <div className="ov-empty">No readings yet.</div>}
          {meterReadings.slice(0, 4).map((r) => {
            const accepted = r.status.toUpperCase() === "ACCEPTED";
            return (
              <div key={r.id} className="ov-row">
                <span className="ov-row-ico"><Gauge size={16} /></span>
                <div className="ov-row-main">
                  <b>{r.readingValue.toLocaleString("en-US")} kWh</b>
                  <small>{r.readingDateFormatted} · {r.readByName}</small>
                </div>
                <div className="ov-row-end">
                  <span className={`ov-pill ${accepted ? "ok" : "warn"}`}>{r.status}</span>
                  <small>{(r.linkedBillStatus ?? "NOT BILLED").replace("_", " ")}</small>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}