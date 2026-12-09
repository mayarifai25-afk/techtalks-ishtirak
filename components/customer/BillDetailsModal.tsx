"use client";

import React, { useEffect, useState } from "react";
import {
  Camera,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  ReceiptText,
  X,
} from "lucide-react";
import type { CustomerBillItem } from "@/lib/customer";

interface BillDetailsModalProps {
  bill: CustomerBillItem | null;
  onClose: () => void;
  onPayBill?: (bill: CustomerBillItem) => void;
}

const kwh = (n: number) =>
  `${n.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 2,
  })} kWh`;

export default function BillDetailsModal({
  bill,
  onClose,
  onPayBill,
}: BillDetailsModalProps) {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => setZoomed(false), [bill?.id]);

  useEffect(() => {
    if (!bill) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bill, onClose]);

  if (!bill) return null;

  const readOn = bill.readingDate
    ? new Date(bill.readingDate).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : bill.issueDate;

  const statusUpper = bill.billStatus.toUpperCase();
  const isPaid = statusUpper === "PAID";
  const canPay = !isPaid && bill.amountUsd > 0;

  return (
    <div
      className="cx-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Invoice details for ${bill.billingMonthLabel}`}
    >
      <div className="cx-modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="cx-modal-header">
          <div className="cx-bill-inv">
            <span className="cx-bill-inv-ico">
              <FileText size={18} />
            </span>
            <div>
              <p className="cx-bill-eyebrow">Invoice details</p>
              <h2 className="cx-bill-history-title">{bill.billingMonthLabel}</h2>
              <p className="cx-bill-history-sub">
                {bill.invoiceNumber}, due {bill.dueDate}
              </p>
            </div>
          </div>
          <div className="cx-bill-inv">
            <span
              className={`cx-bill-status ${isPaid ? "is-paid" : "is-due"}`}
            >
              {statusUpper.replace("_", " ")}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="cx-dialog-x"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="cx-modal-body">
          <div>
            <div className="cx-modal-row">
              <span className="cx-modal-title">
                <Camera size={16} /> Meter photo
              </span>
              {bill.readingStatus && (
                <span className="cx-bill-status is-paid">
                  {bill.readingStatus}
                </span>
              )}
            </div>

            <div
              className={`cx-modal-photo-frame ${zoomed ? "is-zoomed" : ""}`}
            >
              {bill.meterPhotoSrc ? (
                <>
                  <img
                    src={bill.meterPhotoSrc}
                    alt={`Meter reading for ${bill.billingMonthLabel}`}
                  />
                  <button
                    type="button"
                    onClick={() => setZoomed((v) => !v)}
                    className="cx-modal-zoom-btn"
                  >
                    {zoomed ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                    {zoomed ? "Reset view" : "Enlarge"}
                  </button>
                </>
              ) : (
                <p
                  className="cx-bill-history-sub"
                  style={{ padding: 24, textAlign: "center" }}
                >
                  No meter image attached for this reading
                </p>
              )}
            </div>

            <div className="cx-modal-meta-grid">
              {[
                [
                  "Reading detected",
                  kwh(bill.readingValue ?? bill.currentReading),
                ],
                ["Meter status", bill.readingStatus || "Not available"],
                ["Read on", readOn],
                ["Read by", bill.readByName || "Field Worker"],
              ].map(([label, value]) => (
                <div key={label} className="cx-modal-meta-cell">
                  <small>{label}</small>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          </div>

                    <div className="cx-modal-calc-card">
            {statusUpper === "NOT BILLED" && (
              <p className="cx-bill-history-sub">
                This reading has not been billed yet.
              </p>
            )}
            <div style={{ display: statusUpper === "NOT BILLED" ? "none" : undefined }}>
              <div className="cx-modal-title">
                <ReceiptText size={16} /> How your bill was calculated
              </div>
              <div className="cx-modal-calc-line">
                <span>Previous reading</span>
                <strong>{kwh(bill.previousReading)}</strong>
              </div>
              <div className="cx-modal-calc-line">
                <span>Current reading</span>
                <strong>{kwh(bill.currentReading)}</strong>
              </div>
              <div className="cx-modal-calc-line cx-modal-calc-consumption">
                <span>Consumption</span>
                <strong>{kwh(bill.consumptionKwh)}</strong>
              </div>
              <div className="cx-modal-calc-line">
                <span>
                  Energy charge ({bill.consumptionKwh} kWh × USD{" "}
                  {bill.pricePerKwhSnapshot.toFixed(2)})
                </span>
                <strong>USD {bill.energyChargeUsd.toFixed(2)}</strong>
              </div>
              <div className="cx-modal-calc-line">
                <span>Monthly subscription fee</span>
                <strong>USD {bill.fixedFeeSnapshot.toFixed(2)}</strong>
              </div>
              <div className="cx-modal-calc-total">
                <span>Total</span>
                <span>USD {bill.amountUsd.toFixed(2)}</span>
              </div>
              <div className="cx-modal-calc-line">
                <span>Total in LBP</span>
                <strong>LBP {bill.amountLbp.toLocaleString("en-US")}</strong>
              </div>
            </div>

            <div style={{ display: "grid", gap: 8 }}>
              {canPay && (
                <button
                  type="button"
                  onClick={() => onPayBill?.(bill)}
                  className="cx-btn"
                >
                  Pay Cash • USD {bill.amountUsd.toFixed(2)}
                </button>
              )}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="cx-btn ghost"
                >
                  <Download size={14} /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="cx-btn ghost"
                >
                  Close details
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}