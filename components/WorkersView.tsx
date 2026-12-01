"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Hero } from "./Hero";
import { Icon } from "./Icon";
import { errText, useI18n } from "@/i18n/provider";

type Worker = {
  id: string; fullName: string; phone: string; email: string | null; accountStatus: "ACTIVE" | "DEACTIVATED";
  area: string | null; jobTitle: string | null; hireDate: string | null;
};
type ListData = { items: Worker[]; total: number; page: number; pageSize: number; areas: string[] };
type Modal = { type: "add" } | { type: "edit" | "view" | "toggle"; worker: Worker } | null;
type Fields = { fullName: string; phone: string; email: string; password: string; area: string; jobTitle: string; hireDate: string };
type Errs = Partial<Record<keyof Fields, string>>;

const EMPTY: Fields = { fullName: "", phone: "", email: "", password: "", area: "", jobTitle: "", hireDate: "" };
const PAGE_SIZE = 10;

async function call(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" } });
  const json = await res.json().catch(() => null);
  return { ok: res.ok && json?.success, json };
}

// Client-side checks only give fast feedback; the server validates again (TDD Section 6.3).
function validate(f: Fields, mode: "add" | "edit"): Errs {
  const e: Errs = {};
  if (!f.fullName.trim()) e.fullName = "REQUIRED";
  else if (f.fullName.trim().length > 100) e.fullName = "TOO_LONG";
  if (!/^\+?[0-9]{7,15}$/.test(f.phone.replace(/[\s\-()]/g, ""))) e.phone = "INVALID_PHONE";
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "INVALID_EMAIL";
  if (mode === "add" || f.password) {
    if (f.password.length < 8) e.password = f.password ? "PASSWORD_SHORT" : "REQUIRED";
    else if (f.password.length > 72) e.password = "PASSWORD_LONG";
  }
  if (f.area.trim().length > 100) e.area = "TOO_LONG";
  if (f.jobTitle.trim().length > 100) e.jobTitle = "TOO_LONG";
  return e;
}

export function WorkersView() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const sp = useSearchParams();

  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [area, setArea] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<ListData | null>(null);
  const [res, setRes] = useState<{ key: string; err: string } | null>(null);
  const key = `${q}|${status}|${area}|${page}|${reload}`;
  const loading = res?.key !== key;
  const loadErr = res?.key === key ? res.err : "";
  const [modal, setModal] = useState<Modal>(() => (sp.get("new") === "1" ? { type: "add" } : null));
  const [toast, setToast] = useState<{ msg: string; err?: boolean } | null>(null);

  const notify = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  }, []);

  // Debounce the search box.
  useEffect(() => {
    const id = setTimeout(() => { setQ(search.trim()); setPage(1); }, 300);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    const ctrl = new AbortController();
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (q) params.set("search", q);
    if (status) params.set("status", status);
    if (area) params.set("area", area);
    fetch(`/api/workers?${params}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        if (j.success) setData(j.data);
        setRes({ key, err: j.success ? "" : errText(t, j.error?.code) });
      })
      .catch((e) => { if (e.name !== "AbortError") setRes({ key, err: t("wk.loadError") }); });
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, status, area, page, reload, key]);

  // Opened from the dashboard "Add Worker" quick action (?new=1): the modal state starts open, here we clean the URL.
  useEffect(() => {
    if (sp.get("new") === "1") router.replace("/admin/workers");
  }, [sp, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setModal(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const fmtDate = (d: string | null) => (d ? new Date(d + "T00:00:00").toLocaleDateString(lang === "ar" ? "ar-LB" : "en-US", { year: "numeric", month: "short", day: "numeric" }) : "—");
  const badge = (s: Worker["accountStatus"]) => <span className={`b ${s === "ACTIVE" ? "ok" : "mu"}`}>{t(s === "ACTIVE" ? "wk.active" : "wk.deactivated")}</span>;
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, total);
  const hasFilters = !!(q || status || area);

  async function toggleStatus(w: Worker) {
    const next = w.accountStatus === "ACTIVE" ? "DEACTIVATED" : "ACTIVE";
    const r = await call(`/api/workers/${w.id}`, { method: "PATCH", body: JSON.stringify({ accountStatus: next }) });
    setModal(null);
    if (r.ok) { notify(t(next === "DEACTIVATED" ? "wk.deactivatedOk" : "wk.reactivatedOk")); setReload((x) => x + 1); }
    else notify(errText(t, r.json?.error?.code), true);
  }

  const pageButtons = () => {
    const start = Math.max(1, Math.min(page - 2, pages - 4));
    const out: number[] = [];
    for (let i = start; i <= Math.min(pages, start + 4); i++) out.push(i);
    return out;
  };

  return (
    <>
      <Hero title={t("wk.title")} sub={t("wk.sub")} />
      <div className="wrap">
        <div className="card">
          <div className="bar">
            <div className="sr">
              <Icon name="search" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("wk.search")} aria-label={t("wk.search")} maxLength={100} />
            </div>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label={t("wk.col.status")}>
              <option value="">{t("wk.allStatus")}</option>
              <option value="ACTIVE">{t("wk.active")}</option>
              <option value="DEACTIVATED">{t("wk.deactivated")}</option>
            </select>
            <select value={area} onChange={(e) => { setArea(e.target.value); setPage(1); }} aria-label={t("wk.col.area")}>
              <option value="">{t("wk.allAreas")}</option>
              {data?.areas.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            <span className="sp"><button className="btn" onClick={() => setModal({ type: "add" })}><Icon name="plus" />{t("wk.add")}</button></span>
          </div>

          {loadErr ? (
            <div className="note e">{loadErr} <button className="btn sm" style={{ marginInlineStart: 8 }} onClick={() => setReload((x) => x + 1)}>{t("wk.retry")}</button></div>
          ) : !data ? (
            <div className="empty">{t("wk.loading")}</div>
          ) : data.items.length === 0 ? (
            <div className="empty">{hasFilters ? t("wk.empty") : t("wk.emptyAll")}</div>
          ) : (
            <div className="tw" style={{ opacity: loading ? 0.6 : 1 }}>
              <table>
                <thead>
                  <tr>{(["worker", "phone", "email", "area", "job", "hired", "status", "actions"] as const).map((c) => <th key={c}>{t(`wk.col.${c}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {data.items.map((w) => (
                    <tr key={w.id}>
                      <td data-l={t("wk.col.worker")}><b>{w.fullName}</b></td>
                      <td data-l={t("wk.col.phone")} dir="ltr" style={{ unicodeBidi: "isolate" }}>{w.phone}</td>
                      <td data-l={t("wk.col.email")}>{w.email ?? "—"}</td>
                      <td data-l={t("wk.col.area")}>{w.area ?? "—"}</td>
                      <td data-l={t("wk.col.job")}>{w.jobTitle ?? "—"}</td>
                      <td data-l={t("wk.col.hired")}>{fmtDate(w.hireDate)}</td>
                      <td data-l={t("wk.col.status")}>{badge(w.accountStatus)}</td>
                      <td data-l="">
                        <div className="acts">
                          <button className="btn o sm" onClick={() => setModal({ type: "view", worker: w })}><Icon name="eye" />{t("wk.view")}</button>
                          <button className="btn o sm" onClick={() => setModal({ type: "edit", worker: w })}><Icon name="pen" />{t("wk.edit")}</button>
                          <button className={`btn o sm ${w.accountStatus === "ACTIVE" ? "r" : "g"}`} onClick={() => setModal({ type: "toggle", worker: w })}>
                            <Icon name={w.accountStatus === "ACTIVE" ? "ban" : "ok"} />{t(w.accountStatus === "ACTIVE" ? "wk.deactivate" : "wk.reactivate")}
                          </button>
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
              <div>{t("wk.showing", { from, to, total })}</div>
              <span>
                <button className="pgb" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label={t("wk.prev")}>{lang === "ar" ? "›" : "‹"}</button>
                {pageButtons().map((n) => <button key={n} className={`pgb ${n === page ? "on" : ""}`} onClick={() => setPage(n)} aria-current={n === page ? "page" : undefined}>{n}</button>)}
                <button className="pgb" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label={t("wk.next")}>{lang === "ar" ? "‹" : "›"}</button>
              </span>
            </div>
          )}
          <p style={{ color: "var(--n)", fontSize: 12, margin: "12px 0 0" }}>{t("wk.noDelete")}</p>
        </div>
      </div>

      {modal && (modal.type === "add" || modal.type === "edit") && (
        <Overlay onClose={() => setModal(null)} title={t(modal.type === "add" ? "wk.addTitle" : "wk.editTitle")}>
          <WorkerForm
            mode={modal.type}
            worker={modal.type === "edit" ? modal.worker : undefined}
            areas={data?.areas ?? []}
            onCancel={() => setModal(null)}
            onDone={(msg) => { setModal(null); notify(msg); setReload((x) => x + 1); }}
          />
        </Overlay>
      )}

      {modal?.type === "view" && (
        <Overlay onClose={() => setModal(null)} title={t("wk.viewTitle")}>
          <div className="kv">
            <div><small>{t("wk.col.worker")}</small>{modal.worker.fullName}</div>
            <div><small>{t("wk.col.status")}</small>{badge(modal.worker.accountStatus)}</div>
            <div><small>{t("wk.col.phone")}</small><span dir="ltr" style={{ unicodeBidi: "isolate" }}>{modal.worker.phone}</span></div>
            <div><small>{t("wk.col.email")}</small>{modal.worker.email ?? "—"}</div>
            <div><small>{t("wk.col.area")}</small>{modal.worker.area ?? "—"}</div>
            <div><small>{t("wk.col.job")}</small>{modal.worker.jobTitle ?? "—"}</div>
            <div><small>{t("wk.col.hired")}</small>{fmtDate(modal.worker.hireDate)}</div>
          </div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
            <button className="btn o" onClick={() => setModal(null)}>{t("app.close")}</button>
            <button className="btn" onClick={() => setModal({ type: "edit", worker: modal.worker })}><Icon name="pen" />{t("wk.edit")}</button>
          </div>
        </Overlay>
      )}

      {modal?.type === "toggle" && (
        <Overlay onClose={() => setModal(null)} title={t(modal.worker.accountStatus === "ACTIVE" ? "wk.deactivate" : "wk.reactivate")}>
          <p style={{ margin: "0 0 4px" }}><b>{modal.worker.fullName}</b></p>
          <div className={`note ${modal.worker.accountStatus === "ACTIVE" ? "w" : ""}`}>{t(modal.worker.accountStatus === "ACTIVE" ? "wk.confirmDeactivate" : "wk.confirmReactivate")}</div>
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
            <button className="btn o" onClick={() => setModal(null)}>{t("c.cancel")}</button>
            <button className={`btn ${modal.worker.accountStatus === "ACTIVE" ? "r" : ""}`} onClick={() => toggleStatus(modal.worker)}>{t(modal.worker.accountStatus === "ACTIVE" ? "wk.deactivate" : "wk.reactivate")}</button>
          </div>
        </Overlay>
      )}

      {toast && <div className={`toast ${toast.err ? "err" : ""}`} role="status">{toast.msg}</div>}
    </>
  );
}

function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="ov on" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="md" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}<span className="x" onClick={onClose} role="button" aria-label={t("app.close")}>✕</span></h2>
        {children}
      </div>
    </div>
  );
}

function WorkerForm({ mode, worker, areas, onCancel, onDone }: { mode: "add" | "edit"; worker?: Worker; areas: string[]; onCancel: () => void; onDone: (msg: string) => void }) {
  const { t } = useI18n();
  const [f, setF] = useState<Fields>(worker ? {
    fullName: worker.fullName, phone: worker.phone, email: worker.email ?? "", password: "",
    area: worker.area ?? "", jobTitle: worker.jobTitle ?? "", hireDate: worker.hireDate ?? "",
  } : EMPTY);
  const [errs, setErrs] = useState<Errs>({});
  const [general, setGeneral] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Fields) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return; // blocks double submit (TDD 4.3)
    const v = validate(f, mode);
    setErrs(v);
    setGeneral("");
    if (Object.keys(v).length) return;
    setBusy(true);
    const body = mode === "add"
      ? { fullName: f.fullName, phone: f.phone, email: f.email, password: f.password, area: f.area, jobTitle: f.jobTitle, hireDate: f.hireDate }
      : { fullName: f.fullName, phone: f.phone, email: f.email, area: f.area, jobTitle: f.jobTitle, hireDate: f.hireDate, ...(f.password ? { password: f.password } : {}) };
    const r = await call(mode === "add" ? "/api/workers" : `/api/workers/${worker!.id}`, { method: mode === "add" ? "POST" : "PATCH", body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) return onDone(t(mode === "add" ? "wk.created" : "wk.updated"));
    const fields = r.json?.error?.fields as Record<string, string> | undefined;
    if (fields && Object.keys(fields).length) setErrs(fields as Errs);
    else setGeneral(errText(t, r.json?.error?.code) === t("err.invalid") ? t("err.generic") : errText(t, r.json?.error?.code));
  }

  const field = (k: keyof Fields, label: string, opts: { type?: string; ltr?: boolean; hint?: string; list?: string; autoComplete?: string } = {}) => (
    <div>
      <label htmlFor={`wf-${k}`}>{label}{(k === "fullName" || k === "phone" || (k === "password" && mode === "add")) && <span className="req"> *</span>}</label>
      <input id={`wf-${k}`} type={opts.type ?? "text"} value={f[k]} onChange={set(k)} className={errs[k] ? "bad" : ""} aria-invalid={!!errs[k]}
        dir={opts.ltr ? "ltr" : undefined} list={opts.list} autoComplete={opts.autoComplete ?? "off"} maxLength={k === "password" ? 72 : 254} />
      {errs[k] ? <span className="fe">{errText(t, errs[k])}</span> : opts.hint ? <span className="fe" style={{ color: "var(--n)" }}>{opts.hint}</span> : null}
    </div>
  );

  return (
    <form onSubmit={submit} noValidate>
      <div className="kv">
        {field("fullName", t("wk.f.name"))}
        {field("phone", t("wk.f.phone"), { type: "tel", ltr: true })}
        {field("email", t("wk.f.email"), { type: "email", ltr: true })}
        {field("password", t(mode === "add" ? "wk.f.password" : "wk.f.passwordNew"), { type: "password", ltr: true, hint: t("wk.f.passwordHint"), autoComplete: "new-password" })}
        {field("area", t("wk.f.area"), { list: "area-list" })}
        {field("jobTitle", t("wk.f.job"))}
        {field("hireDate", t("wk.f.hired"), { type: "date" })}
      </div>
      <datalist id="area-list">{areas.map((a) => <option key={a} value={a} />)}</datalist>
      {general && <div className="note e" style={{ marginTop: 12 }}>{general}</div>}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
        <button type="button" className="btn o" onClick={onCancel}>{t("c.cancel")}</button>
        <button type="submit" className="btn" disabled={busy}>{busy ? t("c.saving") : t(mode === "add" ? "wk.create" : "wk.save")}</button>
      </div>
    </form>
  );
}
