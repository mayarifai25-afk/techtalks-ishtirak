"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Hero } from "./Hero";
import { Icon } from "./Icon";
import { errText, useI18n } from "@/i18n/provider";
import { formatPaymentMoney } from "@/lib/payment-domain";

type PaymentRow = {
  id: string;
  billId: string;
  billingPeriod: string;
  billAmount: string;
  customerName: string;
  amountPaid: string;
  amountMatchesBill: boolean;
  paymentDate: string;
  recordedByName: string;
  recordedByRole: "ADMIN" | "WORKER" | "CUSTOMER";
};
type PaymentDetail = {
  id: string;
  billId: string;
  billingPeriod: string;
  billAmount: string;
  billStatus: "UNPAID" | "PAID";
  customerName: string;
  paymentAmount: string;
  paymentDate: string;
  paymentMethod: "CASH";
  recordedByName: string;
  recordedByRole: "ADMIN" | "WORKER" | "CUSTOMER";
  remainingBalance: string;
  amountMatchesBill: boolean;
  voidedAt: string | null;
  voidReason: string | null;
  voidedByName: string | null;
};
type PaymentsData = {
  items: PaymentRow[];
  total: number;
  page: number;
  pageSize: number;
  workers: { id: string; name: string }[];
  stats: {
    collected: string;
    outstanding: string;
  };
};
type BillOption = {
  id: string;
  billingPeriod: string;
  amount: string;
  customerName: string;
};
type ApiError = { code?: string };

async function request<T>(url: string, init?: RequestInit) {
  try {
    const headers = new Headers(init?.headers);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const options: RequestInit = { ...init, headers };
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

export function PaymentsView() {
  const { t, lang } = useI18n();
  const locale = lang === "ar" ? "ar-LB" : "en-US";
  const [data, setData] = useState<PaymentsData | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [workerId, setWorkerId] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const listKey = `${page}|${query}|${workerId}|${date}|${reload}`;
  const [listState, setListState] = useState({
    key: "",
    loading: true,
    error: "",
  });
  const loading = listState.key !== listKey || listState.loading;
  const error = listState.key === listKey ? listState.error : "";
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<{
    id: string;
    loading: boolean;
    error: string;
    payment: PaymentDetail | null;
  }>({ id: "", loading: false, error: "", payment: null });
  const [voiding, setVoiding] = useState<PaymentDetail | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [recordOpen, setRecordOpen] = useState(false);
  const [billSearch, setBillSearch] = useState("");
  const [billOptions, setBillOptions] = useState<BillOption[]>([]);
  const [selectedBillId, setSelectedBillId] = useState("");
  const [billLoading, setBillLoading] = useState(false);
  const [billError, setBillError] = useState("");
  const [recordError, setRecordError] = useState("");
  const [recordBusy, setRecordBusy] = useState(false);
  const [toast, setToast] = useState("");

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
    if (workerId) params.set("workerId", workerId);
    if (date) params.set("date", date);
    request<PaymentsData>(`/api/payments?${params}`, {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok || !result.data) {
        setListState({
          key: listKey,
          loading: false,
          error: result.error?.code
            ? errText(t, result.error.code)
            : t("pay.loadError"),
        });
      } else {
        setData(result.data);
        setListState({ key: listKey, loading: false, error: "" });
      }
    });
    return () => controller.abort();
  }, [date, listKey, page, query, reload, t, workerId]);

  useEffect(() => {
    if (!viewingId) return;
    const controller = new AbortController();
    const paymentId = viewingId;
    request<PaymentDetail>(`/api/payments/${paymentId}`, {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok || !result.data) {
        setDetailState({
          id: paymentId,
          loading: false,
          error: result.error?.code
            ? errText(t, result.error.code)
            : t("pay.detailsError"),
          payment: null,
        });
      } else {
        setDetailState({
          id: paymentId,
          loading: false,
          error: "",
          payment: result.data,
        });
      }
    });
    return () => controller.abort();
  }, [t, viewingId]);

  useEffect(() => {
    if (!recordOpen) return;
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (billSearch.trim()) params.set("search", billSearch.trim());
    request<{ items: BillOption[] }>(`/api/bills/unpaid-options?${params}`, {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      setBillLoading(false);
      if (!result.ok || !result.data) {
        setBillError(
          result.error?.code
            ? errText(t, result.error.code)
            : t("pay.billsError"),
        );
        return;
      }
      setBillOptions(result.data.items);
      setSelectedBillId((current) =>
        result.data?.items.some((bill) => bill.id === current) ? current : "",
      );
    });
    return () => controller.abort();
  }, [billSearch, recordOpen, reload, t]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || actionBusy || recordBusy) return;
      if (voiding) setVoiding(null);
      else if (viewingId) setViewingId(null);
      else if (recordOpen) setRecordOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [actionBusy, recordBusy, recordOpen, viewingId, voiding]);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / 10));
  const from = data?.total ? (page - 1) * 10 + 1 : 0;
  const to = Math.min(page * 10, data?.total ?? 0);
  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    return Array.from({ length: Math.min(5, pages) }, (_, index) => start + index);
  }, [page, pages]);

  function money(value: string) {
    try {
      return formatPaymentMoney(value, locale);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      console.error("[payments] Invalid monetary value returned by the API.");
      return t("pay.invalidAmount");
    }
  }

  function dateTime(value: string) {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return t("pay.invalidDate");
    return parsed.toLocaleDateString(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  }

  function openVoid(payment: PaymentDetail) {
    setVoiding(payment);
    setReason("");
    setReasonError("");
    setActionError("");
  }

  async function submitVoid(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!voiding || actionBusy) return;
    if (!reason.trim()) {
      setReasonError(t("pay.requiredReason"));
      return;
    }
    if (!window.confirm(t("pay.confirmVoid"))) return;
    setActionBusy(true);
    setActionError("");
    const result = await request(`/api/payments/${voiding.id}/void`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    });
    setActionBusy(false);
    if (!result.ok) {
      setActionError(
        result.error?.code ? errText(t, result.error.code) : t("err.generic"),
      );
      return;
    }
    setVoiding(null);
    setViewingId(null);
    setToast(t("pay.voidedOk"));
    setReload((value) => value + 1);
  }

  function openRecordPayment() {
    setBillOptions([]);
    setSelectedBillId("");
    setBillSearch("");
    setBillError("");
    setRecordError("");
    setBillLoading(true);
    setRecordOpen(true);
  }

  function openPaymentDetails(paymentId: string) {
    setDetailState({
      id: paymentId,
      loading: true,
      error: "",
      payment: null,
    });
    setViewingId(paymentId);
  }

  async function submitPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (recordBusy) return;
    const bill = billOptions.find((option) => option.id === selectedBillId);
    if (!bill) {
      setRecordError(t("pay.selectBill"));
      return;
    }
    setRecordBusy(true);
    setRecordError("");
    const result = await request(`/api/bills/${bill.id}/payments`, {
      method: "POST",
      body: JSON.stringify({ amountPaid: bill.amount }),
    });
    setRecordBusy(false);
    if (!result.ok) {
      setRecordError(
        result.error?.code ? errText(t, result.error.code) : t("err.generic"),
      );
      return;
    }
    setRecordOpen(false);
    setToast(t("pay.recordedOk"));
    setReload((value) => value + 1);
  }

  const selectedPayment =
    detailState.id === viewingId ? detailState.payment : null;
  const selectedBill = billOptions.find((bill) => bill.id === selectedBillId);
  const statsCards = [
    {
      key: "pay.stat.collected",
      value: data?.stats.collected,
      money: true,
      icon: "cash",
      tone: "g",
    },
    {
      key: "pay.stat.outstanding",
      value: data?.stats.outstanding,
      money: true,
      icon: "warn",
      tone: "r",
    },
  ] as const;

  return (
    <>
      <Hero title={t("pay.title")} sub={t("pay.sub")} />
      <div className="wrap">
        <div className="g g2 finStats" aria-busy={!data && !error}>
          {statsCards.map((card) => (
            <div className="card stat" key={card.key}>
              <div className={`si ${card.tone}`}><Icon name={card.icon} /></div>
              <div>
                <b>
                  {error && !data ? "—" : card.value === undefined ? (
                    <span className="rdStatSkeleton" />
                  ) : card.money ? money(String(card.value)) : card.value}
                </b>
                <span>{t(card.key)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="bar finToolbar">
            <div className="sr finSearch">
              <Icon name="search" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("pay.search")}
                aria-label={t("pay.search")}
                maxLength={100}
              />
            </div>
            <select
              value={workerId}
              onChange={(event) => {
                setWorkerId(event.target.value);
                setPage(1);
              }}
              aria-label={t("pay.workerFilter")}
            >
              <option value="">{t("pay.allWorkers")}</option>
              {(data?.workers ?? []).map((worker) => (
                <option key={worker.id} value={worker.id}>{worker.name}</option>
              ))}
            </select>
            <label className="finMonth">
              <span>{t("pay.dateFilter")}</span>
              <input
                type="date"
                value={date}
                onChange={(event) => {
                  setDate(event.target.value);
                  setPage(1);
                }}
                aria-label={t("pay.dateFilter")}
              />
            </label>
            <button className="btn" type="button" onClick={openRecordPayment}>
              <Icon name="plus" />{t("pay.record")}
            </button>
          </div>
          {error ? (
            <div className="note e" role="alert">
              {error}{" "}
              <button
                className="btn sm"
                type="button"
                onClick={() => setReload((value) => value + 1)}
              >
                {t("pay.retry")}
              </button>
            </div>
          ) : !data ? (
            <div aria-busy="true">
              {Array.from({ length: 5 }).map((_, index) => (
                <div
                  className="sk"
                  key={index}
                  style={{ height: 52, marginBottom: 10 }}
                />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="empty">
              {query || workerId || date ? t("pay.noMatches") : t("pay.empty")}
            </div>
          ) : (
            <div className="tw" style={{ opacity: loading ? 0.6 : 1 }}>
              <table>
                <thead>
                  <tr>
                    <th>{t("pay.col.transaction")}</th>
                    <th>{t("pay.col.date")}</th>
                    <th>{t("pay.col.customer")}</th>
                    <th>{t("pay.col.bill")}</th>
                    <th>{t("pay.col.amount")}</th>
                    <th>{t("pay.col.collector")}</th>
                    <th>{t("pay.col.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((payment) => (
                    <tr key={payment.id}>
                      <td
                        data-l={t("pay.col.transaction")}
                        title={payment.id}
                        dir="ltr"
                        className="rdLtr"
                      >
                        {payment.id.slice(0, 8).toUpperCase()}
                      </td>
                      <td data-l={t("pay.col.date")}>{dateTime(payment.paymentDate)}</td>
                      <td data-l={t("pay.col.customer")}><b>{payment.customerName}</b></td>
                      <td
                        data-l={t("pay.col.bill")}
                        title={payment.billId}
                        dir="ltr"
                        className="rdLtr"
                      >
                        {payment.billId.slice(0, 8).toUpperCase()} · {payment.billingPeriod}
                      </td>
                      <td data-l={t("pay.col.amount")} dir="ltr" className="rdLtr">
                        {money(payment.amountPaid)}
                        {!payment.amountMatchesBill && (
                          <small className="finAmountWarning">
                            {t("pay.amountMismatch")}
                          </small>
                        )}
                      </td>
                      <td data-l={t("pay.col.collector")}>
                        {payment.recordedByName}
                        <small className="finSubline">{t(`pay.role.${payment.recordedByRole}`)}</small>
                      </td>
                      <td data-l={t("pay.col.actions")}>
                        <button
                          className="btn o sm"
                          type="button"
                          onClick={() => openPaymentDetails(payment.id)}
                        >
                          <Icon name="eye" />{t("pay.view")}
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
              <div>{t("pay.showing", { from, to, total: data.total })}</div>
              <span>
                <button
                  className="pgb"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage(page - 1)}
                  aria-label={t("pay.previous")}
                >
                  {lang === "ar" ? "›" : "‹"}
                </button>
                {pageNumbers.map((value) => (
                  <button
                    className={`pgb ${value === page ? "on" : ""}`}
                    key={value}
                    onClick={() => setPage(value)}
                    aria-current={value === page ? "page" : undefined}
                  >
                    {value}
                  </button>
                ))}
                <button
                  className="pgb"
                  disabled={page >= pages || loading}
                  onClick={() => setPage(page + 1)}
                  aria-label={t("pay.next")}
                >
                  {lang === "ar" ? "‹" : "›"}
                </button>
              </span>
            </div>
          )}
        </div>
      </div>

      {viewingId && (
        <div
          className="ov on"
          onMouseDown={(event) =>
            event.target === event.currentTarget && !actionBusy && setViewingId(null)
          }
        >
          <section
            className="md"
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-details-title"
          >
            <h2 id="payment-details-title">
              {t("pay.detailsTitle")} · {viewingId.slice(0, 8).toUpperCase()}
              <button
                className="x"
                type="button"
                onClick={() => setViewingId(null)}
                aria-label={t("pay.cancel")}
              >
                ✕
              </button>
            </h2>
            {detailState.loading && <div className="empty">{t("pay.loadingDetails")}</div>}
            {detailState.error && <div className="note e" role="alert">{detailState.error}</div>}
            {selectedPayment && (
              <>
                {!selectedPayment.amountMatchesBill && (
                  <div className="note w" role="status">{t("pay.amountMismatch")}</div>
                )}
                <div className="kv">
                  <div><small>{t("pay.col.customer")}</small>{selectedPayment.customerName}</div>
                  <div>
                    <small>{t("pay.col.bill")}</small>
                    <span dir="ltr" className="rdLtr">
                      {selectedPayment.billId} · {selectedPayment.billingPeriod}
                    </span>
                  </div>
                  <div><small>{t("pay.col.amount")}</small><b dir="ltr" className="rdLtr">{money(selectedPayment.paymentAmount)}</b></div>
                  <div><small>{t("pay.detail.billAmount")}</small><b dir="ltr" className="rdLtr">{money(selectedPayment.billAmount)}</b></div>
                  <div><small>{t("pay.detail.method")}</small>{t("pay.cash")}</div>
                  <div>
                    <small>{t("pay.col.collector")}</small>
                    {selectedPayment.recordedByName}{" "}
                    ({t(`pay.role.${selectedPayment.recordedByRole}`)})
                  </div>
                  <div><small>{t("pay.col.date")}</small>{dateTime(selectedPayment.paymentDate)}</div>
                  <div><small>{t("pay.detail.remaining")}</small><b dir="ltr" className="rdLtr">{money(selectedPayment.remainingBalance)}</b></div>
                  <div><small>{t("pay.detail.billStatus")}</small>{t(`bill.status.${selectedPayment.billStatus}`)}</div>
                  {selectedPayment.voidedAt && (
                    <>
                      <div><small>{t("pay.voidedAt")}</small>{dateTime(selectedPayment.voidedAt)}</div>
                      <div><small>{t("pay.voidedBy")}</small>{selectedPayment.voidedByName ?? "—"}</div>
                      <div><small>{t("pay.voidReason")}</small>{selectedPayment.voidReason ?? "—"}</div>
                    </>
                  )}
                </div>
                <div className="rdModalActions">
                  {selectedPayment.voidedAt === null && (
                    <button className="btn r" type="button" onClick={() => openVoid(selectedPayment)}>
                      {t("pay.void")}
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {recordOpen && (
        <div
          className="ov on"
          onMouseDown={(event) =>
            event.target === event.currentTarget && !recordBusy && setRecordOpen(false)
          }
        >
          <section
            className="md finDialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="record-payment-title"
          >
            <h2 id="record-payment-title">
              {t("pay.recordTitle")}
              <button
                className="x"
                type="button"
                onClick={() => setRecordOpen(false)}
                disabled={recordBusy}
                aria-label={t("pay.cancel")}
              >
                ✕
              </button>
            </h2>
            <div className="note">{t("pay.cashOnlyHint")}</div>
            <form onSubmit={submitPayment}>
              <label htmlFor="payment-bill-search">{t("pay.searchBill")}</label>
              <input
                id="payment-bill-search"
                value={billSearch}
                onChange={(event) => {
                  setBillSearch(event.target.value);
                  setBillLoading(true);
                  setBillError("");
                }}
                maxLength={100}
              />
              <label htmlFor="payment-bill">{t("pay.selectBillLabel")}</label>
              <select
                id="payment-bill"
                value={selectedBillId}
                onChange={(event) => {
                  setSelectedBillId(event.target.value);
                  setRecordError("");
                }}
                required
              >
                <option value="">{t("pay.selectBill")}</option>
                {billOptions.map((bill) => (
                  <option value={bill.id} key={bill.id}>
                    {bill.customerName} · {bill.id} · {bill.billingPeriod} · {money(bill.amount)}
                  </option>
                ))}
              </select>
              {billLoading && <div className="rdHint">{t("pay.loadingBills")}</div>}
              {billError && <div className="note e" role="alert">{billError}</div>}
              {!billLoading && !billError && billOptions.length === 0 && (
                <div className="rdHint" role="status">
                  {billSearch.trim() ? t("pay.noBillsMatch") : t("pay.noUnpaidBills")}
                </div>
              )}
              {selectedBill && (
                <div className="li">
                  <span>{t("pay.detail.amountDue")}</span>
                  <b dir="ltr" className="rdLtr">{money(selectedBill.amount)}</b>
                </div>
              )}
              {recordError && <div className="note e" role="alert">{recordError}</div>}
              <div className="rdModalActions">
                <button
                  className="btn o"
                  type="button"
                  disabled={recordBusy}
                  onClick={() => setRecordOpen(false)}
                >
                  {t("pay.cancel")}
                </button>
                <button className="btn" type="submit" disabled={recordBusy || billLoading || !selectedBill}>
                  {recordBusy ? t("pay.recording") : t("pay.record")}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {voiding && (
        <div
          className="ov on"
          onMouseDown={(event) =>
            event.target === event.currentTarget && !actionBusy && setVoiding(null)
          }
        >
          <section
            className="md finDialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="void-dialog-title"
          >
            <h2 id="void-dialog-title">
              {t("pay.voidTitle")}
              <button
                className="x"
                type="button"
                onClick={() => setVoiding(null)}
                disabled={actionBusy}
                aria-label={t("pay.cancel")}
              >
                ✕
              </button>
            </h2>
            <div className="note w">{t("pay.voidHint")}</div>
            <div className="li"><span>{t("pay.col.customer")}</span><b>{voiding.customerName}</b></div>
            <div className="li"><span>{t("pay.col.amount")}</span><b dir="ltr" className="rdLtr">{money(voiding.paymentAmount)}</b></div>
            {actionError && <div className="note e" role="alert">{actionError}</div>}
            <form onSubmit={submitVoid}>
              <label htmlFor="payment-void-reason">{t("pay.voidReason")}</label>
              <textarea
                id="payment-void-reason"
                value={reason}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError("");
                }}
                maxLength={500}
                required
                aria-invalid={Boolean(reasonError)}
                aria-describedby={reasonError ? "payment-void-reason-error" : undefined}
              />
              {reasonError && (
                <span className="fe" id="payment-void-reason-error" role="alert">
                  {reasonError}
                </span>
              )}
              <div className="rdModalActions">
                <button className="btn o" type="button" disabled={actionBusy} onClick={() => setVoiding(null)}>
                  {t("pay.cancel")}
                </button>
                <button className="btn r" type="submit" disabled={actionBusy || !reason.trim()}>
                  {actionBusy ? t("pay.voiding") : t("pay.submitVoid")}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
