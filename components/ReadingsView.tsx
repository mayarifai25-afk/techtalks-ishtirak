"use client";

import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { Hero } from "./Hero";
import { Icon } from "./Icon";
import { errText, useI18n } from "@/i18n/provider";
import type { Key } from "@/i18n/dict";
import type { IconName } from "./Icon";
import type { ReadingStatus } from "@/lib/reading-domain";
import {
  meterCreateSchema,
  readingCreateSchema,
  readingPhotoSchema,
  readingReviewSchema,
} from "@/lib/validation";

type Role = "ADMIN" | "WORKER";
type SortBy = "date" | "customer" | "meter" | "value" | "status" | "submitter";

type ReadingRow = {
  id: string;
  readingDate: string;
  customerName: string;
  meterNumber: string | null;
  meterId: string;
  readingValue: string;
  previousApprovedValue: string | null;
  previousApprovedDate: string | null;
  submittedByName: string;
  submittedByRole: Role;
  status: ReadingStatus;
  reviewReason: string | null;
  consumption: string | null;
  createdAt: string;
};

type CustomerOption = { id: string; fullName: string };
type MeterOption = {
  id: string;
  meterNumber: string | null;
  customerId: string;
  customerName: string;
};
type ReadingsData = {
  items: ReadingRow[];
  total: number;
  page: number;
  pageSize: number;
  stats: { total: number; accepted: number; pending: number; rejected: number };
  customers: CustomerOption[];
  meters: MeterOption[];
};
type ReviewData = {
  reading: ReadingRow & {
    customerId: string;
    customerPhone: string;
    customerAddress: string;
    customerArea: string | null;
    meterType: string | null;
    meterStatus: string;
    previousApprovedReading: string | null;
    reviewedAt: string | null;
    reviewedByName: string | null;
  };
  billing?: {
    generated: boolean;
    reason?: string;
    id?: string;
    amount?: string;
  };
  history: Array<{
    id: string;
    readingDate: string;
    readingValue: string;
    status: ReadingStatus;
    submittedByName: string;
    submittedByRole: Role;
  }>;
};
type ApiError = { code: string; fields?: Record<string, string> };
type ApiResult<T> = { ok: boolean; data?: T; error?: ApiError };
type Modal =
  | { type: "reading" }
  | { type: "meter"; afterSave?: "reading"; customerId?: string }
  | { type: "view" | "review"; id: string }
  | null;

const PAGE_SIZE = 10;
const EMPTY_METERS: MeterOption[] = [];
const READING_FILTER_STATUSES = [
  "ACCEPTED",
  "FLAGGED",
  "APPROVED",
  "REJECTED",
] as const satisfies readonly ReadingStatus[];

async function api<T>(url: string, init?: RequestInit): Promise<ApiResult<T>> {
  try {
    const headers = new Headers(init?.headers);
    if (
      !(typeof FormData !== "undefined" && init?.body instanceof FormData) &&
      !headers.has("Content-Type")
    ) {
      headers.set("Content-Type", "application/json");
    }
    const response = await fetch(url, {
      ...init,
      headers,
    });
    const json = (await response.json().catch(() => null)) as
      | { success?: boolean; data?: T; error?: ApiError }
      | null;
    return {
      ok: response.ok && json?.success === true,
      data: json?.data,
      error: json?.error ?? (response.ok ? undefined : { code: "INTERNAL_ERROR" }),
    };
  } catch {
    return { ok: false, error: { code: "NETWORK_ERROR" } };
  }
}

function issueFields(issues: Array<{ path: PropertyKey[]; message: string }>) {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    fields[String(issue.path[0] ?? "_")] = issue.message;
  }
  return fields;
}

const statusKey: Record<ReadingStatus, `rd.status.${ReadingStatus}`> = {
  ACCEPTED: "rd.status.ACCEPTED",
  FLAGGED: "rd.status.FLAGGED",
  APPROVED: "rd.status.APPROVED",
  REJECTED: "rd.status.REJECTED",
  new_value: "rd.status.new_value",
};

function statusClass(status: ReadingStatus) {
  if (status === "ACCEPTED" || status === "APPROVED") return "ok";
  if (status === "REJECTED") return "no";
  return "wa";
}

export function ReadingsView() {
  const { t, lang } = useI18n();
  const [data, setData] = useState<ReadingsData | null>(null);
  const [loadState, setLoadState] = useState({
    key: "",
    loading: true,
    error: "",
  });
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [submittedBy, setSubmittedBy] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("date");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<Modal>(null);
  const [reviewState, setReviewState] = useState<{
    id: string;
    data: ReviewData | null;
    loading: boolean;
    error: string;
  }>({ id: "", data: null, loading: false, error: "" });
  const [reviewActionBusy, setReviewActionBusy] = useState(false);
  const [toast, setToast] = useState<{ message: string; error?: boolean } | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [selectedMeterId, setSelectedMeterId] = useState("");
  const listKey = `${page}|${query}|${status}|${submittedBy}|${sortBy}|${sortOrder}|${reload}`;

  const notify = useCallback((message: string, error = false) => {
    setToast({ message, error });
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [search]);

  useEffect(() => {
    const controller = new AbortController();
    const key = listKey;
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
      sortBy,
      sortOrder,
    });
    if (query) params.set("search", query);
    if (status) params.set("status", status);
    if (submittedBy) params.set("submittedBy", submittedBy);

    fetch(`/api/admin/readings?${params}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const result = (await response.json().catch(() => null)) as
          | { success?: boolean; data?: ReadingsData; error?: ApiError }
          | null;
        if (!response.ok || !result?.success || !result.data) {
          if (!controller.signal.aborted) {
            setLoadState({
              key,
              loading: false,
              error: result?.error?.code
                ? errText(t, result.error.code)
                : t("rd.loadError"),
            });
          }
          return;
        }
        if (controller.signal.aborted) return;
        setData(result.data);
        setLoadState({ key, loading: false, error: "" });
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setLoadState({ key, loading: false, error: t("rd.loadError") });
        }
      })

    return () => controller.abort();
  }, [listKey, page, query, sortBy, sortOrder, status, submittedBy, t]);

  const reviewId =
    modal?.type === "review" || modal?.type === "view" ? modal.id : "";
  const reviewMode = modal?.type === "review";
  useEffect(() => {
    if (!reviewId) return;

    const controller = new AbortController();
    fetch(`/api/admin/readings/${reviewId}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const result = (await response.json().catch(() => null)) as
          | { success?: boolean; data?: ReviewData; error?: ApiError }
          | null;
        if (controller.signal.aborted) return;
        if (!response.ok || !result?.success || !result.data) {
          setReviewState({
            id: reviewId,
            data: null,
            loading: false,
            error: result?.error?.code
              ? errText(t, result.error.code)
              : t("rd.loadError"),
          });
          return;
        }
        setReviewState({
          id: reviewId,
          data: result.data,
          loading: false,
          error: "",
        });
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        if (!controller.signal.aborted) {
          setReviewState({
            id: reviewId,
            data: null,
            loading: false,
            error: t("rd.loadError"),
          });
        }
      })
    return () => controller.abort();
  }, [reviewId, t]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setModal(null);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, []);

  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const loading = loadState.key !== listKey || loadState.loading;
  const loadError = loadState.key === listKey ? loadState.error : "";
  const review = reviewState.id === reviewId ? reviewState.data : null;
  const reviewLoading = Boolean(reviewId) && (
    reviewState.id !== reviewId || reviewState.loading || reviewActionBusy
  );
  const reviewError = reviewState.id === reviewId ? reviewState.error : "";
  const from = data?.total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const to = Math.min(page * PAGE_SIZE, data?.total ?? 0);
  const filtered = Boolean(query || status || submittedBy);
  const formatDate = useCallback(
    (value: string) =>
      new Date(`${value.slice(0, 10)}T00:00:00`).toLocaleDateString(
        lang === "ar" ? "ar-LB" : "en-US",
        { year: "numeric", month: "short", day: "numeric" },
      ),
    [lang],
  );
  const formatValue = useCallback(
    (value: string | null) =>
      value === null
        ? "—"
        : Number(value).toLocaleString(lang === "ar" ? "ar-LB" : "en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
    [lang],
  );
  const meterOptions = data?.meters ?? EMPTY_METERS;

  function changeSort(next: SortBy) {
    if (sortBy === next) setSortOrder((current) => (current === "asc" ? "desc" : "asc"));
    else {
      setSortBy(next);
      setSortOrder("asc");
    }
    setPage(1);
  }

  function openReview(id: string) {
    setReviewState({ id, data: null, loading: true, error: "" });
    setModal({ type: "review", id });
  }

  function openReading(id: string) {
    setReviewState({ id, data: null, loading: true, error: "" });
    setModal({ type: "view", id });
  }

  function header(key: SortBy, label: string) {
    const title = t(`rd.sort.${key}` as Key);
    return (
      <th key={key}>
        <button className="rdSort" type="button" onClick={() => changeSort(key)} title={title}>
          {label}
          <span aria-hidden="true">{sortBy === key ? (sortOrder === "asc" ? "↑" : "↓") : "↕"}</span>
        </button>
      </th>
    );
  }

  async function submitReview(decision: "APPROVE" | "REJECT") {
    if (modal?.type !== "review" || !review || reviewLoading) return;
    const parsed = readingReviewSchema.safeParse({ decision });
    if (!parsed.success) {
      setReviewState((current) => ({
        ...current,
        error: errText(t, parsed.error.issues[0]?.message),
      }));
      return;
    }

    setReviewActionBusy(true);
    const result = await api<ReviewData>(`/api/admin/readings/${modal.id}`, {
      method: "PATCH",
      body: JSON.stringify(parsed.data),
    });
    setReviewActionBusy(false);
    if (!result.ok || !result.data) {
      setReviewState((current) => ({
        ...current,
        error: result.error?.code
          ? errText(t, result.error.code)
          : t("err.generic"),
      }));
      return;
    }
    setModal(null);
    setReload((value) => value + 1);
    const outcome = result.data.billing;
    if (outcome?.generated) {
      notify(t("rd.reviewedWithBill", { amount: outcome.amount ?? "" }));
    } else if (outcome?.reason === "BASELINE") {
      notify(t("rd.approvedBaseline"));
    } else if (outcome?.reason === "NO_ACTIVE_SUBSCRIPTION") {
      notify(t("rd.approvedNoSubscription"));
    } else if (outcome?.reason === "METER_MONTH_ALREADY_BILLED") {
      notify(t("rd.approvedMonthBilled"));
    } else if (outcome?.reason === "TARIFF_NOT_EFFECTIVE") {
      notify(t("rd.approvedTariffNotEffective"));
    } else if (outcome?.reason === "AMBIGUOUS_ACTIVE_SUBSCRIPTION") {
      notify(t("rd.approvedAmbiguousSubscription"));
    } else if (outcome?.reason === "LOWER_READING_FLAGGED") {
      notify(t("rd.lowerReadingFlagged"));
    } else {
      notify(t("rd.reviewed"));
    }
  }

  function meterCreated(meterId: string, customerId: string) {
    setSelectedCustomerId(customerId);
    setSelectedMeterId(meterId);
    setReload((value) => value + 1);
    if (modal?.type === "meter" && modal.afterSave === "reading") {
      setModal({ type: "reading" });
    } else {
      setModal(null);
    }
    notify(t("rd.meterCreated"));
  }

  return (
    <>
      <Hero title={t("rd.title")} sub={t("rd.sub")} />
      <div className="wrap">
        <div className="g g4 rdStats">
          {[
            ["cpu", "rd.stat.total", data?.stats.total, ""],
            ["ok", "rd.stat.accepted", data?.stats.accepted, "g"],
            ["warn", "rd.stat.pending", data?.stats.pending, "a"],
            ["ban", "rd.stat.rejected", data?.stats.rejected, "r"],
          ].map(([icon, label, value, tone]) => (
            <div className="card stat" key={String(label)}>
              <div className={`si ${tone}`}><Icon name={icon as IconName} /></div>
              <div>
                <b>{value === undefined ? <span className="rdStatSkeleton" aria-hidden="true" /> : Number(value).toLocaleString(lang === "ar" ? "ar-LB" : "en-US")}</b>
                <span>{t(label as Key)}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="bar rdToolbar">
            <div className="sr rdSearch">
              <Icon name="search" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("rd.search")}
                aria-label={t("rd.search")}
                maxLength={100}
              />
            </div>
            <select
              value={status}
              onChange={(event) => { setStatus(event.target.value); setPage(1); }}
              aria-label={t("rd.allStatus")}
            >
              <option value="">{t("rd.allStatus")}</option>
              {READING_FILTER_STATUSES.map((value) => (
                <option key={value} value={value}>{t(statusKey[value])}</option>
              ))}
            </select>
            <select
              value={submittedBy}
              onChange={(event) => { setSubmittedBy(event.target.value); setPage(1); }}
              aria-label={t("rd.allSubmitters")}
            >
              <option value="">{t("rd.allSubmitters")}</option>
              {(["ADMIN", "WORKER"] as const).map((value) => (
                <option key={value} value={value}>{t(`rd.submitter.${value}` as Key)}</option>
              ))}
            </select>
            <span className="sp rdButtons">
              <button className="btn" type="button" onClick={() => setModal({ type: "reading" })}>
                <Icon name="plus" />{t("rd.addReading")}
              </button>
            </span>
          </div>
          {!loading && data && data.meters.length === 0 && (
            <div className="note">{t(data.customers.length ? "rd.registerFirst" : "rd.noCustomers")}</div>
          )}
          {loadError ? (
            <div className="note e" role="alert">
              {loadError}{" "}
              <button className="btn sm" type="button" onClick={() => setReload((value) => value + 1)}>{t("rd.retry")}</button>
            </div>
          ) : !data ? (
            <div aria-busy="true">
              {Array.from({ length: 5 }).map((_, index) => (
                <div className="sk" key={index} style={{ height: 52, marginBottom: 10 }} />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <div className="empty">{filtered ? t("rd.noMatches") : t("rd.noReadings")}</div>
          ) : (
            <div className="tw" style={{ opacity: loading ? 0.6 : 1 }}>
              <table>
                <thead>
                  <tr>
                    {header("date", t("rd.col.date"))}
                    {header("customer", t("rd.col.customer"))}
                    {header("meter", t("rd.col.meter"))}
                    <th>{t("rd.col.previous")}</th>
                    {header("value", t("rd.col.current"))}
                    <th>{t("rd.col.consumption")}</th>
                    <th>{t("rd.col.photo")}</th>
                    {header("submitter", t("rd.col.submitter"))}
                    {header("status", t("rd.col.status"))}
                    <th>{t("rd.col.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((row) => (
                    <tr key={row.id}>
                      <td data-l={t("rd.col.date")}>{formatDate(row.readingDate)}</td>
                      <td data-l={t("rd.col.customer")}><b>{row.customerName}</b></td>
                      <td data-l={t("rd.col.meter")} dir="ltr" className="rdLtr">{row.meterNumber ?? row.meterId}</td>
                      <td data-l={t("rd.col.previous")} dir="ltr" className="rdLtr">{formatValue(row.previousApprovedValue)}</td>
                      <td data-l={t("rd.col.current")} dir="ltr" className="rdLtr">{formatValue(row.readingValue)}</td>
                      <td data-l={t("rd.col.consumption")} dir="ltr" className="rdLtr">{row.consumption === null ? "—" : formatValue(row.consumption)}</td>
                      <td data-l={t("rd.col.photo")}>
                        <Image
                          src={`/api/admin/readings/${row.id}/photo`}
                          alt={`${t("rd.col.photo")} ${row.meterNumber ?? row.meterId}`}
                          width={40}
                          height={40}
                          unoptimized
                          className="rdPhotoThumb"
                        />
                      </td>
                      <td data-l={t("rd.col.submitter")}>
                        <span className="rdSubmitter">{row.submittedByName}</span>
                        <span className="rdRole">{t(`rd.submitter.${row.submittedByRole}` as Key)}</span>
                      </td>
                      <td data-l={t("rd.col.status")}><span className={`b ${statusClass(row.status)}`}>{t(statusKey[row.status])}</span></td>
                      <td data-l="">
                        <div className="acts">
                          <button className="btn o sm" type="button" onClick={() => openReading(row.id)}>
                            <Icon name="eye" />{t("rd.view")}
                          </button>
                          {(row.status === "FLAGGED" || row.status === "ACCEPTED") && (
                            <button className="btn sm" type="button" onClick={() => openReview(row.id)}>
                              {t("rd.review")}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data && data.total > 0 && (
            <div className="pg">
              <div>{t("rd.showing", { from, to, total: data.total })}</div>
              <span>
                <button className="pgb" disabled={page <= 1 || loading} onClick={() => setPage(page - 1)} aria-label={t("rd.previous")}>{lang === "ar" ? "›" : "‹"}</button>
                {Array.from({ length: Math.min(5, pages) }, (_, index) => {
                  const start = Math.max(1, Math.min(page - 2, pages - 4));
                  const current = start + index;
                  return current <= pages ? (
                    <button className={`pgb ${current === page ? "on" : ""}`} key={current} onClick={() => setPage(current)} aria-current={current === page ? "page" : undefined}>{current}</button>
                  ) : null;
                })}
                <button className="pgb" disabled={page >= pages || loading} onClick={() => setPage(page + 1)} aria-label={t("rd.next")}>{lang === "ar" ? "‹" : "›"}</button>
              </span>
            </div>
          )}
          <p className="rdHint">{t("rd.pendingHint")}</p>
        </div>
      </div>

      {modal?.type === "reading" && data && (
        <ReadingForm
          customers={data.customers}
          meters={meterOptions}
          selectedCustomerId={selectedCustomerId}
          selectedMeterId={selectedMeterId}
          onCustomerChange={(value) => { setSelectedCustomerId(value); setSelectedMeterId(""); }}
          onMeterChange={setSelectedMeterId}
          onCancel={() => setModal(null)}
          onRegisterMeter={(customerId) => setModal({ type: "meter", afterSave: "reading", customerId })}
          onDone={(result) => {
            setModal(null);
            setReload((value) => value + 1);
            notify(t(result.reading.status === "FLAGGED" ? "rd.createdPending" : "rd.created"));
          }}
        />
      )}
      {modal?.type === "meter" && data && (
        <MeterForm
          customers={data.customers}
          initialCustomerId={modal.customerId}
          onCancel={() => setModal(modal.afterSave === "reading" ? { type: "reading" } : null)}
          onDone={(meterId, customerId) => meterCreated(meterId, customerId)}
        />
      )}
      {(modal?.type === "review" || modal?.type === "view") && (
        <ReviewModal
          loading={reviewLoading}
          error={reviewError}
          data={review}
          reviewMode={reviewMode}
          formatDate={formatDate}
          formatValue={formatValue}
          onClose={() => setModal(null)}
          onDecision={submitReview}
        />
      )}
      {toast && <div className={`toast ${toast.error ? "err" : ""}`} role="status">{toast.message}</div>}
    </>
  );
}

function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="ov on" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="md" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}<button className="x" type="button" onClick={onClose} aria-label={t("rd.close")}>✕</button></h2>
        {children}
      </div>
    </div>
  );
}

function ReadingForm({
  customers,
  meters,
  selectedCustomerId,
  selectedMeterId,
  onCustomerChange,
  onMeterChange,
  onCancel,
  onRegisterMeter,
  onDone,
}: {
  customers: CustomerOption[];
  meters: MeterOption[];
  selectedCustomerId: string;
  selectedMeterId: string;
  onCustomerChange: (value: string) => void;
  onMeterChange: (value: string) => void;
  onCancel: () => void;
  onRegisterMeter: (customerId: string) => void;
  onDone: (data: ReviewData) => void;
}) {
  const { t } = useI18n();
  const [readingDate, setReadingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [readingValue, setReadingValue] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [busy, setBusy] = useState(false);
  const filteredMeters = meters.filter((meter) => meter.customerId === selectedCustomerId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = readingCreateSchema.safeParse({
      meterId: selectedMeterId,
      readingDate,
      readingValue,
    });
    const parsedPhoto = readingPhotoSchema.safeParse({ photo });
    if (!parsed.success || !parsedPhoto.success) {
      setErrors({
        ...(parsed.success ? {} : issueFields(parsed.error.issues)),
        ...(parsedPhoto.success ? {} : issueFields(parsedPhoto.error.issues)),
      });
      setGeneral("");
      return;
    }
    setErrors({});
    setGeneral("");
    setBusy(true);
    const formData = new FormData();
    formData.set("meterId", parsed.data.meterId);
    formData.set("readingDate", parsed.data.readingDate);
    formData.set("readingValue", parsed.data.readingValue);
    formData.set("photo", parsedPhoto.data.photo);
    const result = await api<ReviewData>("/api/admin/readings", {
      method: "POST",
      body: formData,
    });
    setBusy(false);
    if (!result.ok || !result.data) {
      if (result.error?.fields) setErrors(result.error.fields);
      else setGeneral(result.error?.code ? errText(t, result.error.code) : t("err.generic"));
      return;
    }
    onDone(result.data);
  }

  const fieldError = (name: string) => errors[name] ? <span className="fe">{errText(t, errors[name])}</span> : null;

  return (
    <Overlay title={t("rd.addTitle")} onClose={onCancel}>
      <form onSubmit={submit} noValidate>
        <div className="rdFormGrid">
          <div>
            <label htmlFor="rd-customer">{t("rd.f.customer")}<span className="req"> *</span></label>
            <select id="rd-customer" value={selectedCustomerId} onChange={(event) => onCustomerChange(event.target.value)} aria-invalid={Boolean(errors.customerId)}>
              <option value="">{t("rd.selectCustomer")}</option>
              {customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.fullName}</option>)}
            </select>
            {fieldError("customerId")}
          </div>
          <div>
            <label htmlFor="rd-meter">{t("rd.f.meter")}<span className="req"> *</span></label>
            <select id="rd-meter" value={selectedMeterId} onChange={(event) => onMeterChange(event.target.value)} disabled={!selectedCustomerId || filteredMeters.length === 0} aria-invalid={Boolean(errors.meterId)}>
              <option value="">{t("rd.selectMeter")}</option>
              {filteredMeters.map((meter) => <option value={meter.id} key={meter.id}>{meter.meterNumber ?? meter.id}</option>)}
            </select>
            {fieldError("meterId")}
            {selectedCustomerId && filteredMeters.length === 0 && (
              <div className="rdInlineHint">
                <span>{t("rd.noMeters")}</span>
                <button className="btn o sm" type="button" onClick={() => onRegisterMeter(selectedCustomerId)}>{t("rd.addMeter")}</button>
              </div>
            )}
          </div>
          <div>
            <label htmlFor="rd-date">{t("rd.f.date")}<span className="req"> *</span></label>
            <input id="rd-date" type="date" value={readingDate} onChange={(event) => setReadingDate(event.target.value)} aria-invalid={Boolean(errors.readingDate)} />
            {fieldError("readingDate")}
          </div>
          <div>
            <label htmlFor="rd-value">{t("rd.f.value")}<span className="req"> *</span></label>
            <input id="rd-value" type="number" min="0" step="0.01" value={readingValue} onChange={(event) => setReadingValue(event.target.value)} placeholder="0.00" dir="ltr" aria-invalid={Boolean(errors.readingValue)} />
            {fieldError("readingValue")}
          </div>
          <div>
            <label htmlFor="rd-photo">{t("rd.f.photo")}<span className="req"> *</span></label>
            <input
              id="rd-photo"
              type="file"
              accept="image/jpeg,image/png"
              onChange={(event) => {
                const selected = event.target.files?.[0] ?? null;
                setPhoto(selected);
                if (!selected) {
                  setErrors((current) => ({ ...current, photo: "INVALID_PHOTO" }));
                  return;
                }
                const checked = readingPhotoSchema.safeParse({ photo: selected });
                setErrors((current) => {
                  const next = { ...current };
                  if (checked.success) delete next.photo;
                  else next.photo = checked.error.issues[0]?.message ?? "INVALID_PHOTO";
                  return next;
                });
              }}
              aria-invalid={Boolean(errors.photo)}
            />
            {fieldError("photo")}
            <p className="rdHint">{t("rd.photoHint")}</p>
          </div>
        </div>
        <div className="note rdFormNote">{t("rd.pendingHint")}</div>
        {general && <div className="note e" role="alert">{general}</div>}
        <div className="rdModalActions">
          <button type="button" className="btn o" onClick={onCancel}>{t("rd.cancel")}</button>
          <button type="submit" className="btn" disabled={busy || !filteredMeters.length}>{busy ? t("rd.saving") : t("rd.save")}</button>
        </div>
      </form>
    </Overlay>
  );
}

function MeterForm({
  customers,
  initialCustomerId,
  onCancel,
  onDone,
}: {
  customers: CustomerOption[];
  initialCustomerId?: string;
  onCancel: () => void;
  onDone: (meterId: string, customerId: string) => void;
}) {
  const { t } = useI18n();
  const [customerId, setCustomerId] = useState(initialCustomerId ?? "");
  const [meterNumber, setMeterNumber] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = meterCreateSchema.safeParse({ customerId, meterNumber });
    if (!parsed.success) {
      setErrors(issueFields(parsed.error.issues));
      setGeneral("");
      return;
    }
    setErrors({});
    setBusy(true);
    const result = await api<{ id: string; customerId: string }>("/api/admin/readings/meters", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });
    setBusy(false);
    if (!result.ok || !result.data) {
      if (result.error?.fields) setErrors(result.error.fields);
      else setGeneral(result.error?.code ? errText(t, result.error.code) : t("err.generic"));
      return;
    }
    onDone(result.data.id, result.data.customerId);
  }

  return (
    <Overlay title={t("rd.meterTitle")} onClose={onCancel}>
      <form onSubmit={submit} noValidate>
        <div className="rdFormGrid">
          <div>
            <label htmlFor="rd-meter-customer">{t("rd.f.customer")}<span className="req"> *</span></label>
            <select id="rd-meter-customer" value={customerId} onChange={(event) => setCustomerId(event.target.value)} aria-invalid={Boolean(errors.customerId)}>
              <option value="">{t("rd.selectCustomer")}</option>
              {customers.map((customer) => <option value={customer.id} key={customer.id}>{customer.fullName}</option>)}
            </select>
            {errors.customerId && <span className="fe">{errText(t, errors.customerId)}</span>}
          </div>
          <div>
            <label htmlFor="rd-meter-number">{t("rd.f.meterNumber")}<span className="req"> *</span></label>
            <input id="rd-meter-number" value={meterNumber} onChange={(event) => setMeterNumber(event.target.value)} dir="ltr" autoComplete="off" aria-invalid={Boolean(errors.meterNumber)} />
            {errors.meterNumber && <span className="fe">{errText(t, errors.meterNumber)}</span>}
          </div>
        </div>
        {general && <div className="note e" role="alert">{general}</div>}
        <div className="rdModalActions">
          <button type="button" className="btn o" onClick={onCancel}>{t("rd.cancel")}</button>
          <button type="submit" className="btn" disabled={busy || !customers.length}>{busy ? t("rd.registering") : t("rd.register")}</button>
        </div>
      </form>
    </Overlay>
  );
}

function ReviewModal({
  loading,
  error,
  data,
  reviewMode,
  formatDate,
  formatValue,
  onClose,
  onDecision,
}: {
  loading: boolean;
  error: string;
  data: ReviewData | null;
  reviewMode: boolean;
  formatDate: (value: string) => string;
  formatValue: (value: string | null) => string;
  onClose: () => void;
  onDecision: (decision: "APPROVE" | "REJECT") => void;
}) {
  const { t } = useI18n();

  return (
    <Overlay title={t(reviewMode ? "rd.reviewTitle" : "rd.detailsTitle")} onClose={onClose}>
      {loading && !data ? <div className="empty" aria-busy="true">{t("wk.loading")}</div> : null}
      {error && <div className="note e" role="alert">{error}</div>}
      {data && (
        <>
          <div className="kv rdKv">
            <div><small>{t("rd.f.customer")}</small>{data.reading.customerName}</div>
            <div><small>{t("rd.customerPhone")}</small><span dir="ltr" className="rdLtr">{data.reading.customerPhone}</span></div>
            <div><small>{t("rd.customerAddress")}</small>{data.reading.customerAddress}</div>
            <div><small>{t("rd.customerArea")}</small>{data.reading.customerArea ?? "—"}</div>
            <div><small>{t("rd.col.meter")}</small><span dir="ltr" className="rdLtr">{data.reading.meterNumber ?? data.reading.meterId}</span></div>
            <div><small>{t("rd.meterType")}</small>{data.reading.meterType ?? "—"}</div>
            <div><small>{t("rd.meterStatus")}</small>{data.reading.meterStatus}</div>
            <div><small>{t("rd.col.date")}</small>{formatDate(data.reading.readingDate)}</div>
            <div><small>{t("rd.submittedAt")}</small>{data.reading.submittedByName} · {t(`rd.submitter.${data.reading.submittedByRole}` as Key)}</div>
            <div><small>{t("rd.col.previous")}</small>{data.reading.previousApprovedDate ? formatDate(data.reading.previousApprovedDate) : "—"} · <span dir="ltr" className="rdLtr">{formatValue(data.reading.previousApprovedReading)}</span></div>
            <div><small>{t("rd.col.current")}</small><span dir="ltr" className="rdLtr">{formatValue(data.reading.readingValue)}</span></div>
            <div><small>{t("rd.col.consumption")}</small><span dir="ltr" className="rdLtr">{data.reading.consumption === null ? "—" : formatValue(data.reading.consumption)}</span></div>
            <div><small>{t("rd.col.status")}</small><span className={`b ${statusClass(data.reading.status)}`}>{t(statusKey[data.reading.status])}</span></div>
            {data.reading.reviewedByName && <div><small>{t("rd.reviewedBy")}</small>{data.reading.reviewedByName}</div>}
            {data.reading.reviewedAt && <div><small>{t("rd.reviewedAt")}</small>{formatDate(data.reading.reviewedAt)}</div>}
          </div>
          {data.reading.reviewReason && (
            <div className="note w rdFormNote">
              {data.reading.reviewReason === "DUPLICATE_VALUE" ||
              data.reading.reviewReason === "LOWER_THAN_PREVIOUS_ACCEPTED"
                ? t(`rd.reviewReason.${data.reading.reviewReason}` as Key)
                : data.reading.reviewReason}
            </div>
          )}
          <div className="rdReadingPhoto">
            <Image
              src={`/api/admin/readings/${data.reading.id}/photo`}
              alt={`${t("rd.col.photo")} ${data.reading.meterNumber ?? data.reading.meterId}`}
              width={640}
              height={480}
              unoptimized
            />
          </div>
          <div className="rdHistory">
            <h3>{t("rd.history")}</h3>
            {data.history.length ? data.history.map((item) => (
              <div className="rdHistoryRow" key={item.id}>
                <span>{formatDate(item.readingDate)} · <b dir="ltr" className="rdLtr">{formatValue(item.readingValue)}</b></span>
                <span className={`b ${statusClass(item.status)}`}>{t(statusKey[item.status])}</span>
              </div>
            )) : <p className="rdHistoryEmpty">{t("rd.noHistory")}</p>}
          </div>
          {reviewMode && (data.reading.status === "FLAGGED" || data.reading.status === "ACCEPTED") && (
            <div className="rdModalActions rdReviewActions">
              {data.reading.status === "FLAGGED" && (
                <button type="button" className="btn o r" disabled={loading} onClick={() => onDecision("REJECT")}>{t("rd.reject")}</button>
              )}
              <button type="button" className="btn" disabled={loading} onClick={() => onDecision("APPROVE")}>{t("rd.approve")}</button>
            </div>
          )}
        </>
      )}
    </Overlay>
  );
}
