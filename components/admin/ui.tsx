"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Key } from "@/i18n/dict";
import { errText, useI18n } from "@/i18n/provider";

/* ---------------- API helper ---------------- */
export class ApiFail extends Error {
  constructor(public status: number, public code: string, public fields?: Record<string, string>) {
    super(code);
  }
}

export async function api<T>(url: string, init?: { method?: string; json?: unknown }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init?.method ?? "GET",
      headers: init?.json !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init?.json !== undefined ? JSON.stringify(init.json) : undefined,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    throw new ApiFail(0, "SERVER");
  }
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; fields?: Record<string, string> } } | null;
  if (!res.ok) throw new ApiFail(res.status, body?.error?.code ?? "SERVER", body?.error?.fields);
  return body?.data as T;
}

/* ---------------- data hook (keeps old data while refetching) ---------------- */
export function useQuery<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiFail | null>(null);
  const [loading, setLoading] = useState(url !== null);
  const seq = useRef(0);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (url === null) return;
    const mine = ++seq.current;
    setLoading(true);
    api<T>(url)
      .then((d) => { if (mine === seq.current) { setData(d); setError(null); } })
      .catch((e: unknown) => { if (mine === seq.current) setError(e instanceof ApiFail ? e : new ApiFail(0, "SERVER")); })
      .finally(() => { if (mine === seq.current) setLoading(false); });
  }, [url, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data, error, loading, reload };
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const id = setTimeout(() => setV(value), ms); return () => clearTimeout(id); }, [value, ms]);
  return v;
}

export const qs = (o: Record<string, string | number | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== "") p.set(k, String(v));
  return p.toString();
};

/* ---------------- formatting ---------------- */
export const usd = (v: number | string) =>
  `$${Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const kwh = (v: number | string) =>
  Number(v).toLocaleString("en-US", { maximumFractionDigits: 2 });
export const trim4 = (v: string) => (v.includes(".") ? v.replace(/0+$/, "").replace(/\.$/, "") : v);

/* ---------------- toast ---------------- */
export function useToast() {
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 3500);
  }, []);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const node = toast ? <div className={`toast${toast.err ? " err" : ""}`} role="status" aria-live="polite">{toast.msg}</div> : null;
  return { show, toastNode: node };
}

/* ---------------- modal ---------------- */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose; // always call the latest handler without re-running the effect below
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const top = () => { const all = document.querySelectorAll(".ov.on"); return all[all.length - 1]; };
    const onKey = (e: KeyboardEvent) => {
      // only the top-most dialog reacts to Escape
      if (e.key === "Escape" && top() === ref.current?.parentElement) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    const lock = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("input,select,button.btn")?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = lock; prev?.focus?.(); };
  }, []);
  return (
    <div className="ov on" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="md" role="dialog" aria-modal="true" aria-label={title} ref={ref} style={wide ? { width: "min(820px,100%)" } : undefined}>
        <h2>{title}<button type="button" className="x" aria-label={t("app.close")} onClick={onClose} style={{ background: "none", border: 0, fontSize: 18, color: "inherit" }}>✕</button></h2>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({ title, message, confirmLabel, danger, busy, onConfirm, onClose }: {
  title: string; message: string; confirmLabel: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Modal title={title} onClose={onClose}>
      <p style={{ margin: "0 0 4px" }}>{message}</p>
      <div className="mf">
        <button type="button" className="btn o" onClick={onClose} disabled={busy}>{t("c.cancel")}</button>
        <button type="button" className={`btn${danger ? " r" : ""}`} onClick={onConfirm} disabled={busy}>{busy ? t("c.saving") : confirmLabel}</button>
      </div>
    </Modal>
  );
}

/* ---------------- small pieces ---------------- */
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div>
      <label>{label}</label>
      {children}
      {error ? <span className="fe" role="alert">{errText(t, error)}</span> : null}
    </div>
  );
}

export function Badge({ kind, children }: { kind: "ok" | "no" | "wa" | "in" | "mu"; children: ReactNode }) {
  return <span className={`b ${kind}`}>{children}</span>;
}

export function Hero({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="hero">
      <h1>{title}</h1>
      <p>{sub}</p>
    </div>
  );
}

/** Hero + content wrapper. If your shell already draws the page title, pass withHero={false}. */
export function Page({ titleKey, subKey, withHero = true, children }: { titleKey: Key; subKey: Key; withHero?: boolean; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      {withHero ? <Hero title={t(titleKey)} sub={t(subKey)} /> : null}
      <div className="wrap">{children}</div>
    </>
  );
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const { t } = useI18n();
  if (total === 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="pg">
      <span>{t("x.showing", { from, to, total })}</span>
      <span>
        <button type="button" className="pgb" disabled={page <= 1} onClick={() => onPage(page - 1)}>{t("x.prev")}</button>
        <button type="button" className="pgb on" aria-current="page">{page}/{pages}</button>
        <button type="button" className="pgb" disabled={page >= pages} onClick={() => onPage(page + 1)}>{t("x.next")}</button>
      </span>
    </div>
  );
}

export function Sk({ w = "100%", h = 14 }: { w?: number | string; h?: number }) {
  return <span className="sk" style={{ width: w, height: h }} aria-hidden="true" />;
}

export function TableSkeleton({ cols, rows = 6 }: { cols: number; rows?: number }) {
  return (
    <div className="tw" aria-busy="true">
      <table>
        <tbody>
          {Array.from({ length: rows }).map((_, r) => (
            <tr key={r}>{Array.from({ length: cols }).map((__, c) => <td key={c}><Sk w={c === 0 ? 120 : 70} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="empty" role="alert">
      <p>{t("x.loadError")}</p>
      <button type="button" className="btn o" onClick={onRetry}>{t("x.retry")}</button>
    </div>
  );
}

export function useMonthLabel() {
  const { lang } = useI18n();
  return useCallback((ym: string) => {
    const [y, m] = ym.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(lang === "ar" ? "ar-LB" : "en-US", { month: "short", timeZone: "UTC" });
  }, [lang]);
}

/** Searchable customer picker (the list can be long, so it queries the server). */
export function CustomerPicker({ value, valueName, onPick, error, disabled }: {
  value: string; valueName: string; onPick: (id: string, name: string) => void; error?: string; disabled?: boolean;
}) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const q = useDebounced(text, 250);
  const { data } = useQuery<{ items: { id: string; fullName: string; phone: string }[] }>(open ? `/api/admin/customers?${qs({ search: q, status: "ACTIVE", pageSize: 8 })}` : null);
  return (
    <div className="picker">
      <input
        type="text" autoComplete="off" disabled={disabled}
        className={error ? "bad" : ""} aria-invalid={!!error}
        value={open ? text : valueName}
        placeholder={t("cust.search")}
        onFocus={() => { setOpen(true); setText(""); }}
        onChange={(e) => { setText(e.target.value); setOpen(true); }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
      />
      {open ? (
        <ul className="plist" role="listbox">
          {(data?.items ?? []).map((c) => (
            <li key={c.id} role="option" aria-selected={c.id === value}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); onPick(c.id, c.fullName); setOpen(false); }}>
                <b>{c.fullName}</b> <em>{c.phone}</em>
              </button>
            </li>
          ))}
          {data && data.items.length === 0 ? <li className="pe">{t("x.empty")}</li> : null}
        </ul>
      ) : null}
      {error ? <span className="fe" role="alert">{errText(t, error)}</span> : null}
    </div>
  );
}
