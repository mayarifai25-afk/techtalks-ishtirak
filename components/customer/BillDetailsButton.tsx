
"use client";

import { useState } from "react";
import { Eye, X, Receipt } from "lucide-react";

export type BillDetails = {
  id: string;
  billing_period: string;
  consumption_kwh: string;
  amount: string;
  due_date: string;
  bill_status: string;
  amount_paid: string;
  price_per_kwh: string | null;
  fixed_fee: string | null;
  previous_reading: string | null;
  current_reading: string | null;
  reading_date: string | null;
  photo_data_base64: string | null;
  photo_mime: string | null;
};

type Props = {
  bill: BillDetails;
  isArabic: boolean;
};

function translateDate(value: string, isArabic: boolean) {
  if (!isArabic) return value;

  const months: Record<string, string> = {
    Jan: "يناير", Feb: "فبراير", Mar: "مارس",
    Apr: "أبريل", May: "مايو", Jun: "يونيو",
    Jul: "يوليو", Aug: "أغسطس", Sep: "سبتمبر",
    Oct: "أكتوبر", Nov: "نوفمبر", Dec: "ديسمبر",
  };

  return value.replace(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g,
    (month) => months[month]
  );
}

export default function BillDetailsButton({ bill, isArabic }: Props) {
  const [open, setOpen] = useState(false);
  const [photoError, setPhotoError] = useState(false);

  const consumption = Number(bill.consumption_kwh);
  const rate = bill.price_per_kwh === null
    ? null : Number(bill.price_per_kwh);
  const fixedFee = bill.fixed_fee === null
    ? null : Number(bill.fixed_fee);

  const calculatedAmount =
    rate !== null && fixedFee !== null
      ? consumption * rate + fixedFee
      : null;

  const amount = Number(bill.amount);
  const paid = Number(bill.amount_paid);
  const remaining = Math.max(amount - paid, 0);

  const validPhoto =
    !!bill.photo_data_base64 &&
    ["image/jpeg", "image/png", "image/webp"].includes(
      bill.photo_mime ?? ""
    );

  const photoSrc = validPhoto
    ? `data:${bill.photo_mime};base64,${bill.photo_data_base64}`
    : null;

  return (
    <>
      <button
        type="button"
        className="cx-btn ghost"
        onClick={() => setOpen(true)}
      >
        <Eye size={16} />
        {isArabic ? "التفاصيل" : "View Details"}
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1000,
            background: "rgba(0,0,0,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="bill-details-title"
            dir={isArabic ? "rtl" : "ltr"}
            onClick={(event) => event.stopPropagation()}
            style={{
              background: "white",
              color: "#172033",
              borderRadius: "16px",
              padding: "24px",
              width: "100%",
              maxWidth: "650px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
              marginBottom: "20px",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <Receipt size={22} />
                <h2 id="bill-details-title" style={{ margin: 0 }}>
                  {isArabic ? "تفاصيل الفاتورة" : "Bill Details"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={isArabic ? "إغلاق" : "Close"}
                style={{
                  border: 0,
                  background: "transparent",
                  cursor: "pointer",
                }}
              >
                <X size={22} />
              </button>
            </div>

            <div style={{ display: "grid", gap: "14px" }}>
              <div>
                <strong>{isArabic ? "فترة الفوترة" : "Billing Period"}</strong>
                <p>{translateDate(bill.billing_period, isArabic)}</p>
              </div>

              <div>
                <strong>{isArabic ? "تاريخ الاستحقاق" : "Due Date"}</strong>
                <p>{translateDate(bill.due_date, isArabic)}</p>
              </div>

              <hr />

              <h3>{isArabic ? "تفاصيل قراءة العداد" : "Meter Reading Details"}</h3>

              <div>
                <strong>{isArabic ? "القراءة السابقة" : "Previous Reading"}</strong>
                <p>
                  {bill.previous_reading !== null
                    ? `${Number(bill.previous_reading).toFixed(2)} kWh`
                    : "—"}
                </p>
              </div>

              <div>
                <strong>{isArabic ? "القراءة الحالية" : "Current Reading"}</strong>
                <p>
                  {bill.current_reading !== null
                    ? `${Number(bill.current_reading).toFixed(2)} kWh`
                    : "—"}
                </p>
              </div>

              <div>
                <strong>{isArabic ? "تاريخ القراءة" : "Reading Date"}</strong>
                <p>
                  {bill.reading_date
                    ? translateDate(bill.reading_date, isArabic)
                    : "—"}
                </p>
              </div>

              <div>
                <strong>{isArabic ? "الاستهلاك" : "Consumption"}</strong>
                <p>{consumption.toFixed(2)} kWh</p>
              </div>

              <div>
                <strong>{isArabic ? "صورة العداد" : "Meter Photo"}</strong>

                {photoSrc && !photoError ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoSrc}
                    alt=""
                    onError={() => setPhotoError(true)}
                    style={{
                      display: "block",
                      width: "100%",
                      maxWidth: "400px",
                      maxHeight: "260px",
                      objectFit: "contain",
                      borderRadius: "10px",
                      marginTop: "10px",
                      background: "#f3f4f6",
                    }}
                  />
                ) : (
                  <p>
                    {isArabic
                      ? "الصورة غير متوفرة أو تعذّر تحميلها"
                      : "Photo unavailable or failed to load"}
                  </p>
                )}
              </div>

              <hr />

              <h3>{isArabic ? "تفاصيل الحساب" : "Bill Calculation"}</h3>

              <div>
                <strong>{isArabic ? "سعر الكيلوواط" : "Price per kWh"}</strong>
                <p>{rate !== null ? rate.toFixed(2) : "—"}</p>
              </div>

              <div>
                <strong>{isArabic ? "الرسوم الثابتة" : "Fixed Fee"}</strong>
                <p>{fixedFee !== null ? fixedFee.toFixed(2) : "—"}</p>
              </div>

              <div>
                <strong>{isArabic ? "طريقة الحساب" : "Calculation"}</strong>
                <p>
                 {rate !== null && fixedFee !== null
  ? `${consumption.toFixed(2)} × ${rate.toFixed(2)} + ${fixedFee.toFixed(2)}`
  : isArabic
    ? "بيانات التعرفة غير متاحة"
    : "Tariff details are unavailable"}
                </p>
              </div>

              <div>
                <strong>{isArabic ? "المبلغ المحسوب" : "Calculated Amount"}</strong>
                <p>
                  {calculatedAmount !== null
                    ? calculatedAmount.toFixed(2)
                    : "—"}
                </p>
              </div>

              <div>
                <strong>{isArabic ? "المبلغ المسجل بالفاتورة" : "Saved Bill Amount"}</strong>
                <p style={{ fontSize: "20px", fontWeight: 700 }}>
                  {amount.toFixed(2)}
                </p>
              </div>

              <hr />

              <h3>{isArabic ? "المدفوعات" : "Payments"}</h3>

              <div>
                <strong>{isArabic ? "المبلغ المدفوع" : "Amount Paid"}</strong>
                <p>{paid.toFixed(2)}</p>
              </div>

              <div>
                <strong>{isArabic ? "المبلغ المتبقي" : "Remaining Balance"}</strong>
                <p style={{ fontWeight: 700 }}>{remaining.toFixed(2)}</p>
              </div>

              <div>
                <strong>{isArabic ? "حالة الفاتورة" : "Bill Status"}</strong>
                <p>
                  {isArabic
                    ? bill.bill_status === "PAID"
                      ? "مدفوعة"
                      : "غير مدفوعة"
                    : bill.bill_status}
                </p>
              </div>
            </div>

            <button
              type="button"
              className="cx-btn"
              onClick={() => setOpen(false)}
              style={{ marginTop: "24px" }}
            >
              {isArabic ? "إغلاق" : "Close"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
