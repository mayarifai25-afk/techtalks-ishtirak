"use client";

import React, { useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  Gauge,
  Receipt,
  UserCheck,
  Wallet,
  Zap,
} from "lucide-react";
import BillDetailsModal from "@/components/customer/BillDetailsModal";
import type {
  CustomerBillItem,
  CustomerBillingSummary,
  CustomerMeterReadingItem,
} from "@/lib/customer";

interface Props {
  summary: CustomerBillingSummary;
  bills: CustomerBillItem[];
  meterReadings?: CustomerMeterReadingItem[];
}

export default function CustomerBillingSection({
  summary,
  bills,
  meterReadings = [],
}: Props) {
  const [selectedBill, setSelectedBill] = useState<CustomerBillItem | null>(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [readingFilter, setReadingFilter] = useState<"ALL" | "PAID" | "UNPAID">(
    "ALL"
  );

  const q = search.trim().toLowerCase();
  const filtered = bills.filter((b) =>
    [b.invoiceNumber, b.billingMonthLabel, b.billStatus].some((v) =>
      v.toLowerCase().includes(q)
    )
  );

  const filteredReadings = meterReadings.filter((r) => {
    const billSt = (r.linkedBillStatus || "UNPAID").toUpperCase();
    if (readingFilter === "PAID" && billSt !== "PAID") return false;
    if (readingFilter === "UNPAID" && billSt === "PAID") return false;

    if (!q) return true;
    return [
      String(r.readingValue),
      r.readByName,
      r.status,
      r.linkedInvoiceNumber ?? "",
      billSt,
    ].some((v) => v.toLowerCase().includes(q));
  });

  const latest = bills.find((b) => b.id === summary.latestBillId) ?? bills[0];
  const hasBalance = summary.currentBalanceUsd > 0;
  const awaitingCount =
    (summary.unpaidOrDueCount ?? 0) + (summary.unbilledReadingsCount ?? 0);
  const paidInMonth = summary.totalPaidInMonthUsd ?? 0;
  const paidMonthLabel = summary.paidMonthLabel ?? "this month";

  const tiles = [
    {
      color: "",
      Icon: CalendarDays,
      value: summary.billingPeriodLabel,
      label: "Billing period",
    },
    {
      color: "sky",
      Icon: Zap,
      value: `${summary.usageThisPeriodKwh.toFixed(1)} kWh`,
      label: "Usage this period",
    },
    {
      color: "amber",
      Icon: Receipt,
      value: awaitingCount,
      label: "Awaiting payment",
    },
    {
      color: "green",
      Icon: CheckCircle2,
      value: `USD ${paidInMonth.toFixed(2)}`,
      label: `Paid in ${paidMonthLabel}`,
    },
  ];

  const openReadingModal = (reading: CustomerMeterReadingItem) => {
    const matchingBill =
      bills.find(
        (b) =>
          (reading.linkedInvoiceNumber &&
            b.invoiceNumber === reading.linkedInvoiceNumber) ||
          b.readingValue === reading.readingValue
      ) ?? null;

    if (matchingBill && !reading.meterPhotoSrc) {
      setSelectedBill(matchingBill);
      return;
    }

    const consumption =
      reading.linkedConsumptionKwh ?? matchingBill?.consumptionKwh ?? 0;
    const pricePerKwh =
      reading.linkedPricePerKwh ?? matchingBill?.pricePerKwhSnapshot ?? 0;
    const fixedFee =
      reading.linkedFixedFee ?? matchingBill?.fixedFeeSnapshot ?? 0;
    const amountUsd =
      reading.linkedAmountUsd ??
      matchingBill?.amountUsd ??
      Number((consumption * pricePerKwh + fixedFee).toFixed(2));
    const billStatus = (
      reading.linkedBillStatus ||
      matchingBill?.billStatus ||
      "UNPAID"
    ).toUpperCase();

    setSelectedBill({
      id: reading.id,
      invoiceNumber:
        reading.linkedInvoiceNumber ||
        matchingBill?.invoiceNumber ||
        `RDG-${reading.id.slice(0, 6).toUpperCase()}`,
      billingPeriod: reading.readingDate,
      billingMonthLabel:
        matchingBill?.billingMonthLabel ||
        `Meter Reading • ${reading.readingDateFormatted}`,
      issueDate: reading.readingDateFormatted,
      dueDate: matchingBill?.dueDate || "—",
      consumptionKwh: consumption,
      amountUsd,
      amountLbp: Math.round(amountUsd * 89500),
      billStatus,
      previousReading:
        reading.linkedPreviousReading ?? matchingBill?.previousReading ?? 0,
      currentReading:
        reading.linkedCurrentReading ??
        matchingBill?.currentReading ??
        reading.readingValue,
      pricePerKwhSnapshot: pricePerKwh,
      fixedFeeSnapshot: fixedFee,
      energyChargeUsd: Number((consumption * pricePerKwh).toFixed(2)),
      meterPhotoSrc: reading.meterPhotoSrc ?? matchingBill?.meterPhotoSrc ?? null,
      readingValue: reading.readingValue,
      readingDate: reading.readingDate,
      readingStatus: reading.status,
      readByName: reading.readByName,
    });
  };

  return (
    <div className="cx-bill-page">
      <section className="cx-bill-top-banner">
        <div>
          <h1 className="cx-bill-banner-title">Bills &amp; Payments</h1>
          <p className="cx-bill-banner-sub">
            View and manage your electricity bills and meter readings (Cash
            payments only).
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="cx-bill-statement-btn"
        >
          <Download size={16} /> Download statement
        </button>
      </section>

      {message && (
        <div className="cx-bill-toast" role="status">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="cx-bill-toast-dismiss"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="cx-bill-top">
        <section className="cx-bill-card">
          <h2 className="cx-bill-card-title">
            <Wallet size={22} /> Current balance
          </h2>
          <div className="cx-bill-balance">
            USD {summary.currentBalanceUsd.toFixed(2)}
          </div>
          <p className="cx-bill-muted">
            ≈ LBP {summary.currentBalanceLbp.toLocaleString("en-US")}
          </p>
          <div className={`cx-bill-due ${hasBalance ? "" : "is-clear"}`}>
            {hasBalance ? <Clock size={14} /> : <CheckCircle2 size={14} />}
            {hasBalance ? summary.dueDateLabel : "No balance due"}
          </div>
          <div className="cx-bill-method">
            <span>Cash only</span>
            <button
              type="button"
              className="cx-bill-edit-link"
              onClick={() =>
                setMessage(
                  "Payments are accepted in Cash only at the billing office or through the collector."
                )
              }
            >
              Info
            </button>
          </div>
          <div className="cx-bill-actions">
            {hasBalance && (
              <button
                type="button"
                className="cx-bill-btn-solid"
                onClick={() =>
                  setMessage(
                    `Cash payment only: please pay USD ${summary.currentBalanceUsd.toFixed(
                      2
                    )} in Cash at the billing office or to the collector.`
                  )
                }
              >
                Pay Cash • USD {summary.currentBalanceUsd.toFixed(2)}
              </button>
            )}
            <button
              type="button"
              disabled={!latest}
              className="cx-bill-btn-outline"
              onClick={() => latest && setSelectedBill(latest)}
            >
              <FileText size={16} /> View bill details
            </button>
          </div>
        </section>

        <section className="cx-bill-card">
          <h2 className="cx-bill-card-title">
            <BarChart3 size={22} /> Your overview
          </h2>
          <div className="cx-bill-tiles">
            {tiles.map(({ color, Icon, value, label }) => (
              <div key={label} className={`cx-bill-tile ${color}`}>
                <i>
                  <Icon size={24} />
                </i>
                <strong>{value}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="cx-bill-history-card">
        <div className="cx-bill-history-top">
          <div>
            <h2 className="cx-bill-history-title">Billing history</h2>
            <p className="cx-bill-history-sub">
              Your statements and payment records
            </p>
          </div>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search month, invoice or worker..."
            aria-label="Search billing history"
            className="cx-bill-search"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="cx-loading" style={{ textAlign: "center" }}>
            {bills.length
              ? "No bills match your search."
              : "No bills found for your account yet."}
          </div>
        ) : (
          <div className="cx-bill-table-scroll">
            <table className="cx-bill-table">
              <thead>
                <tr>
                  {[
                    "Invoice",
                    "Billing month",
                    "Due date",
                    "Consumption",
                    "Amount",
                    "Status",
                    "Details",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((bill) => {
                  const paid = bill.billStatus.toUpperCase() === "PAID";
                  return (
                    <tr key={bill.id}>
                      <td>
                        <div className="cx-bill-inv">
                          <span className="cx-bill-inv-ico">
                            <FileText size={16} />
                          </span>
                          {bill.invoiceNumber}
                        </div>
                      </td>
                      <td>{bill.billingMonthLabel}</td>
                      <td>{bill.dueDate}</td>
                      <td>{bill.consumptionKwh.toFixed(1)} kWh</td>
                      <td>
                        <div className="cx-bill-usd">
                          USD {bill.amountUsd.toFixed(2)}
                        </div>
                        <div className="cx-bill-lbp">
                          LBP {bill.amountLbp.toLocaleString("en-US")}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`cx-bill-status ${
                            paid ? "is-paid" : "is-due"
                          }`}
                        >
                          {bill.billStatus.replace("_", " ")}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => setSelectedBill(bill)}
                          className="cx-bill-view-btn"
                        >
                          <Eye size={14} /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="cx-bill-history-card">
        <div className="cx-bill-history-top">
          <div>
            <h2 className="cx-bill-history-title">
              Meter readings history ({filteredReadings.length})
            </h2>
            <p className="cx-bill-history-sub">
              All readings submitted by workers for your meter with payment
              status
            </p>
          </div>
          <div className="cx-bill-filters">
            {(["ALL", "PAID", "UNPAID"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setReadingFilter(tab)}
                className={readingFilter === tab ? "cx-btn" : "cx-btn ghost"}
                style={{ padding: "6px 12px", fontSize: 12 }}
              >
                {tab === "ALL" ? "All" : tab === "PAID" ? "Paid" : "Unpaid"}
              </button>
            ))}
          </div>
        </div>

        {filteredReadings.length === 0 ? (
          <div className="cx-loading" style={{ textAlign: "center" }}>
            No meter readings match this filter.
          </div>
        ) : (
          <div className="cx-bill-table-scroll">
            <table className="cx-bill-table">
              <thead>
                <tr>
                  {[
                    "Reading",
                    "Read by",
                    "Read on",
                    "Reading status",
                    "Payment status",
                    "Photo",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredReadings.map((r) => {
                  const billUpper = (r.linkedBillStatus || "UNPAID").toUpperCase();
                  const isPaid = billUpper === "PAID";
                  const isAccepted = r.status.toUpperCase() === "ACCEPTED";
                  return (
                    <tr key={r.id}>
                      <td>
                        <div className="cx-bill-inv">
                          <span className="cx-bill-inv-ico">
                            <Gauge size={16} />
                          </span>
                          {r.readingValue.toLocaleString("en-US", {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 2,
                          })}{" "}
                          kWh
                        </div>
                      </td>
                      <td>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <UserCheck size={14} /> {r.readByName}
                        </span>
                      </td>
                      <td>{r.readingDateFormatted}</td>
                      <td>
                        <span
                          className={`cx-bill-status ${
                            isAccepted ? "is-paid" : "is-due"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`cx-bill-status ${
                            isPaid ? "is-paid" : "is-due"
                          }`}
                        >
                          {billUpper.replace("_", " ")}
                          {r.linkedInvoiceNumber
                            ? ` (${r.linkedInvoiceNumber})`
                            : ""}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => openReadingModal(r)}
                          className="cx-bill-view-btn"
                        >
                          <Eye size={14} /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <BillDetailsModal
        bill={selectedBill}
        onClose={() => setSelectedBill(null)}
        onPayBill={(bill) => {
          setSelectedBill(null);
          setMessage(
            `Cash payment only: please pay USD ${bill.amountUsd.toFixed(
              2
            )} in Cash at the billing office or to the collector for ${
              bill.invoiceNumber
            }.`
          );
        }}
      />
    </div>
  );
}