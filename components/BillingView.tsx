"use client";

import { useEffect, useMemo, useState } from "react";
import { Hero } from "./Hero";
import { Icon } from "./Icon";
import { errText, useI18n } from "@/i18n/provider";

type BillStatus = "UNPAID" | "PAID";
type BillRow = {
  id: string;
  billingPeriod: string;
  consumptionKwh: string;
  pricePerKwhSnapshot: string;
  fixedFeeSnapshot: string;
  amount: string;
  paidAmount: string;
  remainingAmount: string;
  issueDate: string;
  dueDate: string;
  billStatus: BillStatus;
  customerId: string;
  customerName: string;
  meterId: string;
  meterNumber: string | null;
};
type BillPayment = {
  id: string;
  amountPaid: string;
  paymentDate: string;
  paymentMethod: "CASH";
  recordedByName: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  voidedByName: string | null;
};
type BillDetails = BillRow & {
  customerPhone: string;
  customerAddress: string;
  customerArea: string | null;
  meterType: string | null;
  meterStatus: string;
  installationDate: string | null;
  currentReadingId: string;
  currentReadingDate: string | null;
  currentReadingValue: string | null;
  previousReadingId: string | null;
  previousReadingDate: string | null;
  previousReadingValue: string | null;
};
type BillListData = {
  items: BillRow[];
  total: number;
  page: number;
  pageSize: number;
};
type BillDetailsData = { bill: BillDetails; payments: BillPayment[] };
type BillGenerationOption = {
  id: string;
  readingDate: string;
  readingValue: string;
  previousReadingId: string | null;
  previousReadingValue: string;
  customerName: string;
  meterNumber: string | null;
  billingPeriod: string;
};
type ApiError = { code?: string };

async function request<T>(url: string, init?: RequestInit) {
  try {
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const options: RequestInit = {
      ...init,
      headers,
    };
    if (!init?.method || init.method.toUpperCase() === "GET") {
      options.cache = "no-store";
    }
    const response = await fetch(url, options);
    const body = (await response.json().catch(() => null)) as
      | { success?: boolean; data?: T; error?: ApiError }
      | null;
    return {
      ok: response.ok && body?.success === true,
      data: body?.data,
      error: body?.error,
    };
  } catch {
    return { ok: false, error: { code: "NETWORK_ERROR" } as ApiError };
  }
}

function useFinanceFormat() {
  const { lang } = useI18n();
  const locale = lang === "ar" ? "ar-LB" : "en-US";
  return {
    money: (value: string) =>
      new Intl.NumberFormat(locale, {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(value)),
    value: (value: string) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(Number(value)),
    rate: (value: string) =>
      new Intl.NumberFormat(locale, {
        minimumFractionDigits: 4,
        maximumFractionDigits: 4,
      }).format(Number(value)),
    date: (value: string) =>
      new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }),
    timestamp: (value: string) =>
      new Date(value).toLocaleString(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
  };
}

export function BillingView() {
  const { t, lang } = useI18n();
  const format = useFinanceFormat();
  const [data, setData] = useState<BillListData | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<BillStatus | "">("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const listKey = `${page}|${query}|${status}|${reload}`;
  const [listState, setListState] = useState({
    key: "",
    loading: true,
    error: "",
  });
  const loading = listState.key !== listKey || listState.loading;
  const error = listState.key === listKey ? listState.error : "";
  const [selectedId, setSelectedId] = useState("");
  const [selectedBill, setSelectedBill] = useState<BillRow | null>(null);
  const [detailReload, setDetailReload] = useState(0);
  const [detailState, setDetailState] = useState<{
    id: string;
    data: BillDetailsData | null;
    loading: boolean;
    error: string;
  }>({ id: "", data: null, loading: false, error: "" });
  const detail = detailState.id === selectedId ? detailState.data : null;
  const noteBill =
    detail?.bill ??
    (selectedBill?.id === selectedId ? selectedBill : null);
  const detailLoading = Boolean(selectedId) && (
    detailState.id !== selectedId || detailState.loading
  );
  const detailError = detailState.id === selectedId ? detailState.error : "";
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [toast, setToast] = useState("");
  const [generationOpen, setGenerationOpen] = useState(false);
  const [generationOptions, setGenerationOptions] = useState<BillGenerationOption[]>([]);
  const [generationSelectedId, setGenerationSelectedId] = useState("");
  const [generationLoading, setGenerationLoading] = useState(false);
  const [generationLoadError, setGenerationLoadError] = useState("");
  const [generationError, setGenerationError] = useState("");
  const [generationBusy, setGenerationBusy] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (query) params.set("search", query);
    if (status) params.set("status", status);
    request<BillListData>(`/api/bills?${params}`, {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok || !result.data) {
        setListState({
          key: listKey,
          loading: false,
          error: result.error?.code ? errText(t, result.error.code) : t("bill.loadError"),
        });
      } else {
        setData(result.data);
        setListState({ key: listKey, loading: false, error: "" });
      }
    });
    return () => controller.abort();
  }, [listKey, page, query, reload, status, t]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    request<BillDetailsData>(`/api/bills/${selectedId}`, {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok || !result.data) {
        setDetailState({
          id: selectedId,
          data: null,
          loading: false,
          error: result.error?.code ? errText(t, result.error.code) : t("bill.loadError"),
        });
      } else {
        setDetailState({
          id: selectedId,
          data: result.data,
          loading: false,
          error: "",
        });
      }
    });
    return () => controller.abort();
  }, [selectedId, detailReload, t]);

  useEffect(() => {
    if (!generationOpen) return;
    const controller = new AbortController();
    request<{ items: BillGenerationOption[] }>("/api/bills/generation-options", {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      setGenerationLoading(false);
      if (!result.ok || !result.data) {
        setGenerationLoadError(
          result.error?.code ? errText(t, result.error.code) : t("bill.loadError"),
        );
        return;
      }
      setGenerationOptions(result.data.items);
      setGenerationSelectedId((current) =>
        result.data?.items.some((item) => item.id === current) ? current : "",
      );
    });
    return () => controller.abort();
  }, [generationOpen, reload, t]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSelectedId("");
        setGenerationOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, []);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 10));
  const from = data?.total ? (page - 1) * 10 + 1 : 0;
  const to = Math.min(page * 10, data?.total ?? 0);
  const filtered = Boolean(query || status);
  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    return Array.from({ length: Math.min(5, pages) }, (_, index) => start + index);
  }, [page, pages]);

  async function recordPayment() {
    if (!detail || detail.bill.billStatus !== "UNPAID" || paymentBusy) return;
    if (!window.confirm(t("bill.confirmPayment"))) return;
    setPaymentBusy(true);
    setPaymentError("");
    const result = await request(`/api/bills/${detail.bill.id}/payments`, {
      method: "POST",
      body: JSON.stringify({ amountPaid: detail.bill.amount }),
    });
    setPaymentBusy(false);
    if (!result.ok) {
      setPaymentError(result.error?.code ? errText(t, result.error.code) : t("err.generic"));
      return;
    }
    setToast(t("bill.paymentRecorded"));
    setReload((value) => value + 1);
    setDetailState((current) => ({ ...current, loading: true, error: "" }));
    setDetailReload((value) => value + 1);
  }

  async function generateBill() {
    if (!generationSelectedId || generationBusy) {
      if (!generationSelectedId) setGenerationError(t("bill.selectReading"));
      return;
    }
    setGenerationBusy(true);
    setGenerationError("");
    const result = await request<{ generated: boolean; amount?: string }>(
      "/api/bills/generate",
      {
        method: "POST",
        body: JSON.stringify({ readingId: generationSelectedId }),
      },
    );
    setGenerationBusy(false);
    if (!result.ok || !result.data?.generated) {
      setGenerationError(
        result.error?.code ? errText(t, result.error.code) : t("err.generic"),
      );
      return;
    }
    setGenerationOpen(false);
    setToast(t("bill.generationSuccess"));
    setReload((value) => value + 1);
  }

  function openBillGeneration() {
    setGenerationOptions([]);
    setGenerationSelectedId("");
    setGenerationError("");
    setGenerationLoadError("");
    setGenerationLoading(true);
    setGenerationOpen(true);
  }

  function retryGenerationOptions() {
    setGenerationLoading(true);
    setGenerationLoadError("");
    setReload((value) => value + 1);
  }

  function openBillDetails(bill: BillRow) {
    setPaymentError("");
    setSelectedBill(bill);
    setDetailState({ id: bill.id, data: null, loading: true, error: "" });
    setSelectedId(bill.id);
  }

  return (
    <>
      <Hero title={t("bill.title")} sub={t("bill.sub")} />
      <div className="wrap">
        <div className="card">
          <div className="bar finToolbar">
            <div className="sr finSearch">
              <Icon name="search" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("bill.search")}
                aria-label={t("bill.search")}
                maxLength={100}
              />
            </div>
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value as BillStatus | ""); setPage(1); }}
              aria-label={t("bill.allStatuses")}
            >
              <option value="">{t("bill.allStatuses")}</option>
              {(["UNPAID", "PAID"] as const).map((value) => (
                <option key={value} value={value}>{t(`bill.status.${value}`)}</option>
              ))}
            </select>
            <span className="sp">
              <button className="btn" type="button" onClick={openBillGeneration}>
                <Icon name="plus" />{t("bill.generate")}
              </button>
            </span>
          </div>
          {error ? (
            <div className="note e" role="alert">
              {error}{" "}
              <button className="btn sm" type="button" onClick={() => setReload((value) => value + 1)}>{t("bill.retry")}</button>
            </div>
          ) : !data ? (
            <div aria-busy="true">
              {Array.from({ length: 5 }).map((_, index) => (
                <div className="sk" key={index} style={{ height: 52, marginBottom: 10 }} />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="empty">{filtered ? t("bill.noMatches") : t("bill.noBills")}</div>
          ) : (
            <div className="tw" style={{ opacity: loading ? 0.6 : 1 }}>
              <table>
                <thead>
                  <tr>
                    <th>{t("bill.col.id")}</th>
                    <th>{t("bill.col.customer")}</th>
                    <th>{t("bill.col.period")}</th>
                    <th>{t("bill.col.total")}</th>
                    <th>{t("bill.col.paid")}</th>
                    <th>{t("bill.col.remaining")}</th>
                    <th>{t("bill.col.status")}</th>
                    <th>{t("bill.col.action")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((bill) => (
                    <tr key={bill.id}>
                      <td data-l={t("bill.col.id")} dir="ltr" className="rdLtr" title={bill.id}>{bill.id.slice(0, 8)}</td>
                      <td data-l={t("bill.col.customer")}><b>{bill.customerName}</b></td>
                      <td data-l={t("bill.col.period")} dir="ltr" className="rdLtr">{bill.billingPeriod}</td>
                      <td data-l={t("bill.col.total")} dir="ltr" className="rdLtr">{format.money(bill.amount)}</td>
                      <td data-l={t("bill.col.paid")} dir="ltr" className="rdLtr">{format.money(bill.paidAmount)}</td>
                      <td data-l={t("bill.col.remaining")} dir="ltr" className="rdLtr">{format.money(bill.remainingAmount)}</td>
                      <td data-l={t("bill.col.status")}><span className={`b ${bill.billStatus === "PAID" ? "ok" : "no"}`}>{t(`bill.status.${bill.billStatus}`)}</span></td>
                      <td data-l={t("bill.col.action")}>
                        <button className="btn o sm" type="button" onClick={() => openBillDetails(bill)}>
                          <Icon name="eye" />{t("bill.view")}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data && data.total > 0 && (
            <div className="pg">
              <div>{t("bill.showing", { from, to, total: data.total })}</div>
              <span>
                <button className="pgb" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label={t("bill.previous")}>{lang === "ar" ? "›" : "‹"}</button>
                {pageNumbers.map((value) => (
                  <button className={`pgb ${value === page ? "on" : ""}`} key={value} onClick={() => setPage(value)} aria-current={value === page ? "page" : undefined}>{value}</button>
                ))}
                <button className="pgb" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} aria-label={t("bill.next")}>{lang === "ar" ? "‹" : "›"}</button>
              </span>
            </div>
          )}
        </div>
      </div>

      {selectedId && (
        <div className="ov on" onMouseDown={(event) => event.target === event.currentTarget && setSelectedId("")}>
          <section className="md billNote finDialog" role="dialog" aria-modal="true" aria-labelledby="bill-dialog-title">
            <h2 id="bill-dialog-title">
              {noteBill ? `${t("bill.noteTitle")} ${noteBill.id.slice(0, 8)}` : t("bill.details")}
              <button className="x" type="button" onClick={() => setSelectedId("")} aria-label={t("bill.close")}>✕</button>
            </h2>
            {detailError && <div className="note e" role="alert">{detailError}</div>}
            {noteBill && (
              <>
                <div className="kv">
                  <div><small>{t("bill.col.id")}</small><span dir="ltr" className="rdLtr billId">{noteBill.id}</span></div>
                  <div><small>{t("bill.customer")}</small>{noteBill.customerName}</div>
                  <div><small>{t("bill.meter")}</small><span dir="ltr" className="rdLtr">{noteBill.meterNumber ?? noteBill.meterId}</span></div>
                  <div><small>{t("bill.col.period")}</small><span dir="ltr" className="rdLtr">{noteBill.billingPeriod}</span></div>
                  <div><small>{t("bill.col.status")}</small><span className={`b ${noteBill.billStatus === "PAID" ? "ok" : "no"}`}>{t(`bill.status.${noteBill.billStatus}`)}</span></div>
                  <div><small>{t("bill.issueDate")}</small>{format.date(noteBill.issueDate)}</div>
                  <div><small>{t("bill.dueDate")}</small>{format.date(noteBill.dueDate)}</div>
                  {detail && (
                    <>
                      <div><small>{t("bill.customerPhone")}</small><span dir="ltr" className="rdLtr">{detail.bill.customerPhone}</span></div>
                      <div><small>{t("bill.customerAddress")}</small>{detail.bill.customerAddress}</div>
                      <div><small>{t("bill.customerArea")}</small>{detail.bill.customerArea ?? "—"}</div>
                      <div><small>{t("bill.meterType")}</small>{detail.bill.meterType ?? "—"}</div>
                      <div><small>{t("bill.meterStatus")}</small>{detail.bill.meterStatus}</div>
                      <div><small>{t("bill.installationDate")}</small>{detail.bill.installationDate ? format.date(detail.bill.installationDate) : "—"}</div>
                    </>
                  )}
                </div>
                {detail ? (
                  <>
                    <h3>{t("bill.readings")}</h3>
                    {(!detail.bill.currentReadingDate ||
                      detail.bill.currentReadingValue === null ||
                      (detail.bill.previousReadingId !== null &&
                        (!detail.bill.previousReadingDate ||
                          detail.bill.previousReadingValue === null))) && (
                      <div className="note w" role="status">{t("bill.readingsUnavailable")}</div>
                    )}
                    <div className="kv">
                      <div><small>{t("bill.currentReading")}</small>{detail.bill.currentReadingDate ? format.date(detail.bill.currentReadingDate) : "—"} · <b dir="ltr" className="rdLtr">{detail.bill.currentReadingValue !== null ? format.value(detail.bill.currentReadingValue) : "—"}</b></div>
                      <div><small>{t("bill.previousReading")}</small>{detail.bill.previousReadingId === null ? t("bill.noPreviousReading") : detail.bill.previousReadingDate ? format.date(detail.bill.previousReadingDate) : "—"} · <b dir="ltr" className="rdLtr">{detail.bill.previousReadingValue !== null ? format.value(detail.bill.previousReadingValue) : "—"}</b></div>
                    </div>
                  </>
                ) : detailLoading ? (
                  <div className="empty" aria-busy="true">{t("wk.loading")}</div>
                ) : null}
                <h3>{t("bill.tariff")}</h3>
                <div className="li"><span>{t("bill.price")}</span><b dir="ltr" className="rdLtr">{format.rate(noteBill.pricePerKwhSnapshot)}</b></div>
                <div className="li"><span>{t("bill.fixedFee")}</span><b dir="ltr" className="rdLtr">{format.money(noteBill.fixedFeeSnapshot)}</b></div>
                <div className="li"><span>{t("bill.col.consumption")}</span><b dir="ltr" className="rdLtr">{format.value(noteBill.consumptionKwh)}</b></div>
                <div className="tot">
                  <div><span>{t("bill.total")}</span><b dir="ltr" className="rdLtr">{format.money(noteBill.amount)}</b></div>
                  <div><span>{t("bill.paid")}</span><b dir="ltr" className="rdLtr">{format.money(noteBill.paidAmount)}</b></div>
                  <div className="big"><span>{t("bill.remaining")}</span><span dir="ltr" className="rdLtr">{format.money(noteBill.remainingAmount)}</span></div>
                </div>
                {paymentError && <div className="note e" role="alert">{paymentError}</div>}
                {detail && detail.bill.billStatus === "UNPAID" && (
                  <div className="rdModalActions">
                    <button className="btn" type="button" onClick={recordPayment} disabled={paymentBusy || detailLoading}>
                      {paymentBusy ? t("bill.recordingPayment") : t("bill.recordPayment")}
                    </button>
                  </div>
                )}
                {detail && <div className="rdHistory">
                  <h3>{t("bill.paymentHistory")}</h3>
                  {detail.payments.length ? detail.payments.map((payment) => (
                    <div className="finHistoryRow" key={payment.id}>
                      <span>
                        <b dir="ltr" className="rdLtr">{format.money(payment.amountPaid)}</b>
                        {" · "}{format.timestamp(payment.paymentDate)}
                        {" · "}{t("pay.cash")}
                        {" · "}{payment.recordedByName ?? "—"}
                      </span>
                      {payment.voidedAt && (
                        <span className="finHistoryVoid">
                          <span className="b no">{payment.voidReason}</span>
                          <small>{t("pay.voidedAt")}: {format.timestamp(payment.voidedAt)}</small>
                          {payment.voidedByName && (
                            <small>{t("pay.voidedBy")}: {payment.voidedByName}</small>
                          )}
                        </span>
                      )}
                    </div>
                  )) : <p className="rdHistoryEmpty">{t("bill.noPayments")}</p>}
                </div>}
              </>
            )}
            {detailError && (
              <button className="btn o" type="button" onClick={() => { setDetailState({ id: selectedId, data: null, loading: true, error: "" }); setDetailReload((value) => value + 1); }}>{t("bill.retry")}</button>
            )}
          </section>
        </div>
      )}
      {generationOpen && (
        <div className="ov on" onMouseDown={(event) => event.target === event.currentTarget && setGenerationOpen(false)}>
          <section className="md finDialog" role="dialog" aria-modal="true" aria-labelledby="bill-generation-title">
            <h2 id="bill-generation-title">
              {t("bill.generateTitle")}
              <button className="x" type="button" onClick={() => setGenerationOpen(false)} aria-label={t("bill.close")}>✕</button>
            </h2>
            {generationLoading && <div className="empty" aria-busy="true">{t("wk.loading")}</div>}
            {generationLoadError && (
              <div className="note e" role="alert">
                {generationLoadError}{" "}
                <button className="btn sm" type="button" onClick={retryGenerationOptions}>{t("bill.retry")}</button>
              </div>
            )}
            {!generationLoading && !generationLoadError && (
              generationOptions.length ? (
                <label htmlFor="bill-approved-reading">
                  {t("bill.approvedReading")}
                  <select
                    id="bill-approved-reading"
                    value={generationSelectedId}
                    onChange={(event) => setGenerationSelectedId(event.target.value)}
                  >
                    <option value="">{t("bill.selectReading")}</option>
                    {generationOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.customerName} · {option.meterNumber ?? "—"} · {option.billingPeriod} · {option.readingValue}
                      </option>
                    ))}
                  </select>
                </label>
              ) : <div className="note w" role="status">{t("bill.noEligibleReadings")}</div>
            )}
            {generationError && <div className="note e" role="alert">{generationError}</div>}
            <div className="rdModalActions">
              <button className="btn o" type="button" onClick={() => setGenerationOpen(false)}>{t("bill.close")}</button>
              {!generationLoading && !generationLoadError && generationOptions.length === 0 && (
                <button className="btn o" type="button" onClick={retryGenerationOptions}>
                  {t("bill.refreshEligible")}
                </button>
              )}
              {generationOptions.length > 0 && (
                <button className="btn" type="button" onClick={generateBill} disabled={generationLoading || generationBusy || !generationSelectedId}>
                  {generationBusy ? t("bill.generating") : t("bill.confirmGenerate")}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
