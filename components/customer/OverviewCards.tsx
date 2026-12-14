import T from "@/components/customer/T";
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
      label: <T s="Unpaid bills" />,
      value: String(summary.unpaidOrDueCount),
      note: <T s="Bills waiting for payment" />,
    },
    {
      tone: "sky",
      label: <T s="Not billed yet" />,
      value: String(unbilled),
      note: <T s="Accepted readings without a bill" />,
    },
    {
      tone: "green",
      label: <T s="Paid in {m}" v={{ m: summary.paidMonthLabel }} />,
      value: `USD ${summary.totalPaidInMonthUsd.toFixed(2)}`,
      note: <T s="Via {m}" v={{ m: summary.paymentMethodLabel }} />,
    },
    {
      tone: "blue",
      label: <T s="Last meter reading" />,
      value: last ? `${last.readingValue.toLocaleString("en-US")} kWh` : <T s="None" />,
      note: last ? `${last.readingDateFormatted}, ${last.status.toLowerCase()}` : <T s="No readings yet" />,
    },
  ];

  return (
    <div className="ov">
      <div className="ov-top">
        <section className="ov-hero">
          <span className="ov-hero-label"><T s="Current balance" /></span>
          <div className="ov-hero-amount">USD {summary.currentBalanceUsd.toFixed(2)}</div>
          <div className="ov-hero-sub">
            ≈ LBP {summary.currentBalanceLbp.toLocaleString("en-US")}
          </div>
          <div className="ov-hero-foot">
            <span className={`ov-chip ${hasBalance ? "due" : "clear"}`}>
              {hasBalance ? summary.dueDateLabel : <T s="No balance due" />}
            </span>
            <Link href="/customer/bills" className="ov-hero-link">
              <T s="View bill details" /> <ArrowRight size={16} />
            </Link>
          </div>
        </section>

        <section className="ov-panel">
          <div className="ov-usage-head">
            <div>
              <span className="ov-label"><T s="Latest bill usage" /></span>
              <div className="ov-usage-value">{summary.usageThisPeriodKwh.toFixed(1)} kWh</div>
              <div className="ov-muted">{bills[0]?.billingMonthLabel ?? <T s="No bills yet" />}</div>
            </div>
          </div>
          {months.length > 0 ? (
            <div className="ov-spark">
              {months.map(([month, kwh]) => (
                <div key={month} className="ov-spark-col" title={`${month}: ${kwh.toFixed(1)} kWh`}>
                  <i style={{ height: `${Math.max((kwh / max) * 100, 4)}%` }} />
                  <span>{/^[A-Za-z]/.test(month) ? month.slice(0, 3) : month.replace(/\s*\d{4}$/, "")}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="ov-muted"><T s="Usage will appear after your first bill." /></div>
          )}
        </section>
      </div>

      <div className="ov-stats">
        {stats.map((s) => (
          <div key={s.tone} className={`ov-stat ${s.tone}`}>
            <span className="ov-label">{s.label}</span>
            <strong>{s.value}</strong>
            <span className="ov-muted">{s.note}</span>
          </div>
        ))}
      </div>

      <div className="ov-lists">
        <section className="ov-panel">
          <div className="ov-list-head">
            <h2><T s="Recent bills" /></h2>
            <Link href="/customer/bills" className="ov-more"><T s="View all" /></Link>
          </div>
          {bills.length === 0 && <div className="ov-empty"><T s="No bills yet." /></div>}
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
                    <T s={b.billStatus.replace("_", " ")} />
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        <section className="ov-panel">
          <div className="ov-list-head">
            <h2><T s="Recent readings" /></h2>
            <Link href="/customer/bills" className="ov-more"><T s="View all" /></Link>
          </div>
          {meterReadings.length === 0 && <div className="ov-empty"><T s="No readings yet." /></div>}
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
                  <span className={`ov-pill ${accepted ? "ok" : "warn"}`}><T s={r.status} /></span>
                  <small><T s={(r.linkedBillStatus ?? "NOT BILLED").replace("_", " ")} /></small>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}