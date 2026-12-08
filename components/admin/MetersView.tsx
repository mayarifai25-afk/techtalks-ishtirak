"use client";
import { useState } from "react";
import type { Key } from "@/i18n/dict";
import { errText, useI18n } from "@/i18n/provider";
import {
  api, ApiFail, Badge, ConfirmModal, CustomerPicker, Field, LoadError, Modal, Page, Pager, qs, TableSkeleton,
  trim4, useDebounced, useQuery, useToast, kwh,
} from "./ui";

type MStatus = "AWAITING_INSTALLATION" | "INSTALLED" | "INACTIVE";
type Meter = {
  id: string; meterNumber: string | null; meterType: string | null; meterStatus: MStatus;
  customerId: string; customerName: string; tariffName: string | null; currentReading: string | null; lastReadingDate: string | null;
};
type ListRes = { items: Meter[]; total: number; page: number; pageSize: number };
type Detail = {
  meter: { id: string; meterNumber: string | null; meterType: string | null; meterStatus: MStatus; installationDate: string | null; baselineReading: string | null; customerId: string; customerName: string; customerPhone: string };
  subscription: { id: string; startDate: string; tariffName: string; pricePerKwh: string; fixedFee: string } | null;
  readings: { id: string; readingValue: string; readingDate: string; status: string; isBaseline: boolean }[];
  hasReadings: boolean;
};

const PAGE_SIZE = 10;
const badge = (s: MStatus) => (s === "INSTALLED" ? "ok" : s === "INACTIVE" ? "mu" : "wa");
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Beirut" }).format(new Date());

export function MetersView({ withHero = true }: { withHero?: boolean }) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  const { data, error, loading, reload } = useQuery<ListRes>(`/api/admin/meters?${qs({ search: q, status, page, pageSize: PAGE_SIZE })}`);
  const [creating, setCreating] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const { show, toastNode } = useToast();

  return (
    <Page titleKey="mt.title" subKey="mt.sub" withHero={withHero}>
      <div className="card">
        <div className="bar">
          <div className="sr">
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input type="search" value={search} placeholder={t("mt.search")} aria-label={t("mt.search")} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select value={status} aria-label={t("x.status")} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">{t("x.allStatus")}</option>
            {(["AWAITING_INSTALLATION", "INSTALLED", "INACTIVE"] as const).map((s) => <option key={s} value={s}>{t(`mt.st.${s}` as Key)}</option>)}
          </select>
          <span className="sp"><button type="button" className="btn" onClick={() => setCreating(true)}>{t("mt.add")}</button></span>
        </div>

        {error && !data ? <LoadError onRetry={reload} /> : !data ? <TableSkeleton cols={7} /> : data.items.length === 0 ? (
          <div className="empty">{q || status ? t("x.empty") : t("mt.emptyAll")}</div>
        ) : (
          <div className="tw" style={{ opacity: loading ? 0.6 : 1 }}>
            <table>
              <thead><tr>
                <th>{t("mt.col.number")}</th><th>{t("mt.col.customer")}</th><th>{t("mt.col.reading")}</th><th>{t("mt.col.lastRead")}</th>
                <th>{t("mt.col.tariff")}</th><th>{t("x.status")}</th><th>{t("x.actions")}</th>
              </tr></thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.id}>
                    <td data-l={t("mt.col.number")} dir="ltr"><b>{m.meterNumber ?? t("mt.notInstalled")}</b></td>
                    <td data-l={t("mt.col.customer")}>{m.customerName}</td>
                    <td data-l={t("mt.col.reading")}>{m.currentReading !== null ? kwh(m.currentReading) : t("x.dash")}</td>
                    <td data-l={t("mt.col.lastRead")}>{m.lastReadingDate ?? t("x.dash")}</td>
                    <td data-l={t("mt.col.tariff")}>{m.tariffName ?? t("x.dash")}</td>
                    <td data-l={t("x.status")}><Badge kind={badge(m.meterStatus)}>{t(`mt.st.${m.meterStatus}` as Key)}</Badge></td>
                    <td data-l=""><div className="acts"><button type="button" className="btn o sm" onClick={() => setDetail(m.id)}>{t("x.view")}</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data ? <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /> : null}
      </div>

      {creating ? <RegisterModal onClose={() => setCreating(false)} onSaved={() => { setCreating(false); show(t("mt.created")); reload(); }} /> : null}
      {detail ? <MeterDetail id={detail} onClose={() => setDetail(null)} onChanged={(m) => { show(m); reload(); }} onError={(m) => show(m, true)} /> : null}
      {toastNode}
    </Page>
  );
}

/* ---------- shared install fields ---------- */
type InstallVals = { meterNumber: string; baselineReading: string; installationDate: string };
function InstallFields({ v, set, errs }: { v: InstallVals; set: (v: InstallVals) => void; errs: Record<string, string> }) {
  const { t } = useI18n();
  return (
    <div className="fgrid">
      <Field label={t("mt.f.number")} error={errs.meterNumber}><input dir="ltr" className={errs.meterNumber ? "bad" : ""} value={v.meterNumber} maxLength={40} onChange={(e) => set({ ...v, meterNumber: e.target.value })} /></Field>
      <Field label={t("mt.f.baseline")} error={errs.baselineReading}><input dir="ltr" inputMode="decimal" className={errs.baselineReading ? "bad" : ""} value={v.baselineReading} onChange={(e) => set({ ...v, baselineReading: e.target.value })} /></Field>
      <div className="full"><Field label={t("mt.f.date")} error={errs.installationDate}><input type="date" max={today()} className={errs.installationDate ? "bad" : ""} value={v.installationDate} onChange={(e) => set({ ...v, installationDate: e.target.value })} /></Field></div>
    </div>
  );
}
const emptyInstall = (): InstallVals => ({ meterNumber: "", baselineReading: "", installationDate: today() });
function validateInstall(v: InstallVals): Record<string, string> {
  const e: Record<string, string> = {};
  if (!v.meterNumber.trim()) e.meterNumber = "REQUIRED";
  if (!/^\d{1,10}(\.\d{1,2})?$/.test(v.baselineReading.trim())) e.baselineReading = "INVALID_READING";
  if (!v.installationDate) e.installationDate = "INVALID_DATE"; else if (v.installationDate > today()) e.installationDate = "FUTURE_DATE";
  return e;
}
const installBody = (v: InstallVals) => ({ meterNumber: v.meterNumber.trim(), baselineReading: v.baselineReading.trim(), installationDate: v.installationDate });
const failOf = (e: unknown) => (e instanceof ApiFail ? e : new ApiFail(0, "SERVER"));

/* ---------- register ---------- */
function RegisterModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n();
  const [cust, setCust] = useState({ id: "", name: "" });
  const [type, setType] = useState("");
  const [now, setNow] = useState(true);
  const [inst, setInst] = useState<InstallVals>(emptyInstall());
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = now ? validateInstall(inst) : {};
    if (!cust.id) local.customerId = "REQUIRED";
    setErrs(local); setFormErr("");
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await api("/api/admin/meters", { method: "POST", json: { customerId: cust.id, meterType: type, install: now ? installBody(inst) : undefined } });
      onSaved();
    } catch (err) {
      const f = failOf(err);
      if (f.fields && Object.keys(f.fields).length) setErrs(f.fields);
      else setFormErr(errText(t, f.code));
    } finally { setBusy(false); }
  }

  return (
    <Modal title={t("mt.addTitle")} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <Field label={t("mt.f.customer")} error={errs.customerId}>
          <CustomerPicker value={cust.id} valueName={cust.name} onPick={(id, name) => setCust({ id, name })} error={errs.customerId} />
        </Field>
        <Field label={t("mt.f.type")} error={errs.meterType}><input value={type} maxLength={50} onChange={(e) => setType(e.target.value)} /></Field>
        <label className="chk"><input type="checkbox" checked={now} onChange={(e) => setNow(e.target.checked)} />{t("mt.f.installNow")}</label>
        {now ? <><InstallFields v={inst} set={setInst} errs={errs} /><p className="hint">{t("mt.hintInstall")}</p></> : <p className="hint">{t("mt.hintLater")}</p>}
        {formErr ? <div className="note e" role="alert" style={{ marginTop: 12 }}>{formErr}</div> : null}
        <div className="mf">
          <button type="button" className="btn o" onClick={onClose} disabled={busy}>{t("c.cancel")}</button>
          <button type="submit" className="btn" disabled={busy}>{busy ? t("c.saving") : t("mt.add")}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- detail + actions ---------- */
function MeterDetail({ id, onClose, onChanged, onError }: { id: string; onClose: () => void; onChanged: (msg: string) => void; onError: (msg: string) => void }) {
  const { t } = useI18n();
  const { data, error, reload } = useQuery<Detail>(`/api/admin/meters/${id}`);
  const [mode, setMode] = useState<null | "edit" | "install" | "deactivate" | "reactivate">(null);
  const [busy, setBusy] = useState(false);

  async function run(json: unknown, okKey: Key) {
    setBusy(true);
    try {
      await api(`/api/admin/meters/${id}`, { method: "PATCH", json });
      setMode(null); reload(); onChanged(t(okKey));
    } catch (e) { setMode(null); onError(errText(t, failOf(e).code)); } finally { setBusy(false); }
  }

  const m = data?.meter;
  return (
    <Modal title={m ? (m.meterNumber ?? t("mt.viewTitle")) : t("mt.viewTitle")} onClose={onClose} wide>
      {error && !data ? <LoadError onRetry={reload} /> : !data || !m ? <TableSkeleton cols={2} rows={5} /> : (
        <>
          <div className="kv">
            <div><small>{t("x.status")}</small><Badge kind={badge(m.meterStatus)}>{t(`mt.st.${m.meterStatus}` as Key)}</Badge></div>
            <div><small>{t("mt.f.customer")}</small>{m.customerName}</div>
            <div><small>{t("mt.f.type")}</small>{m.meterType ?? t("x.dash")}</div>
            <div><small>{t("mt.installedOn")}</small>{m.installationDate ?? t("x.dash")}</div>
            <div><small>{t("mt.baseline")}</small>{m.baselineReading !== null ? `${kwh(m.baselineReading)} ${t("x.kwh")}` : t("x.dash")}</div>
            <div><small>{t("mt.subscription")}</small>{data.subscription ? `${data.subscription.tariffName} · $${trim4(data.subscription.pricePerKwh)}/${t("x.kwh")} + $${data.subscription.fixedFee}` : t("mt.noSubscription")}</div>
          </div>

          <h3 className="sec">{t("mt.readingHistory")}</h3>
          {data.readings.length === 0 ? <p className="hint">{t("mt.noReadings")}</p> : (
            <div className="tw"><table>
              <thead><tr><th>{t("x.date")}</th><th>{t("mt.col.reading")}</th><th>{t("x.status")}</th></tr></thead>
              <tbody>{data.readings.map((r) => (
                <tr key={r.id}>
                  <td data-l={t("x.date")}>{r.readingDate}</td><td data-l={t("mt.col.reading")}>{kwh(r.readingValue)}</td>
                  <td data-l={t("x.status")}>{r.isBaseline ? t("mt.baseline") : t(`st.${r.status}` as Key)}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}

          <div className="mf">
            <button type="button" className="btn o" onClick={() => setMode("edit")}>{t("x.edit")}</button>
            {m.meterStatus === "AWAITING_INSTALLATION" ? <button type="button" className="btn" onClick={() => setMode("install")}>{t("mt.install")}</button> : null}
            {m.meterStatus === "INACTIVE"
              ? <button type="button" className="btn" onClick={() => setMode("reactivate")}>{t("mt.reactivate")}</button>
              : <button type="button" className="btn r" onClick={() => setMode("deactivate")}>{t("mt.deactivate")}</button>}
          </div>

          {mode === "edit" ? <EditModal detail={data} busy={busy} onClose={() => setMode(null)} onSave={(json) => run(json, "mt.updated")} /> : null}
          {mode === "install" ? <InstallModal busy={busy} onClose={() => setMode(null)} onSave={(inst) => run({ action: "INSTALL", install: inst }, "mt.installedOk")} /> : null}
          {mode === "deactivate" ? <ConfirmModal title={t("mt.deactivate")} message={t("mt.confirmDeactivate")} confirmLabel={t("mt.deactivate")} danger busy={busy} onConfirm={() => run({ action: "DEACTIVATE" }, "mt.deactivatedOk")} onClose={() => setMode(null)} /> : null}
          {mode === "reactivate" ? <ConfirmModal title={t("mt.reactivate")} message={t("mt.confirmReactivate")} confirmLabel={t("mt.reactivate")} busy={busy} onConfirm={() => run({ action: "REACTIVATE" }, "mt.reactivatedOk")} onClose={() => setMode(null)} /> : null}
        </>
      )}
    </Modal>
  );
}

function InstallModal({ busy, onClose, onSave }: { busy: boolean; onClose: () => void; onSave: (inst: ReturnType<typeof installBody>) => void }) {
  const { t } = useI18n();
  const [v, setV] = useState<InstallVals>(emptyInstall());
  const [errs, setErrs] = useState<Record<string, string>>({});
  return (
    <Modal title={t("mt.install")} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); const l = validateInstall(v); setErrs(l); if (!Object.keys(l).length) onSave(installBody(v)); }}>
        <InstallFields v={v} set={setV} errs={errs} />
        <p className="hint">{t("mt.hintInstall")}</p>
        <div className="mf">
          <button type="button" className="btn o" onClick={onClose} disabled={busy}>{t("c.cancel")}</button>
          <button type="submit" className="btn" disabled={busy}>{busy ? t("c.saving") : t("mt.install")}</button>
        </div>
      </form>
    </Modal>
  );
}

function EditModal({ detail, busy, onClose, onSave }: { detail: Detail; busy: boolean; onClose: () => void; onSave: (json: { meterType: string | null; customerId?: string }) => void }) {
  const { t } = useI18n();
  const [type, setType] = useState(detail.meter.meterType ?? "");
  const [cust, setCust] = useState({ id: detail.meter.customerId, name: detail.meter.customerName });
  return (
    <Modal title={t("mt.editTitle")} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); onSave({ meterType: type.trim() === "" ? null : type.trim(), ...(cust.id !== detail.meter.customerId ? { customerId: cust.id } : {}) }); }}>
        <Field label={t("mt.f.customer")}>
          <CustomerPicker value={cust.id} valueName={cust.name} disabled={detail.hasReadings} onPick={(id, name) => setCust({ id, name })} />
        </Field>
        {detail.hasReadings ? <p className="hint">{t("mt.reassignLocked")}</p> : null}
        <Field label={t("mt.f.type")}><input value={type} maxLength={50} onChange={(e) => setType(e.target.value)} /></Field>
        <div className="mf">
          <button type="button" className="btn o" onClick={onClose} disabled={busy}>{t("c.cancel")}</button>
          <button type="submit" className="btn" disabled={busy}>{busy ? t("c.saving") : t("x.save")}</button>
        </div>
      </form>
    </Modal>
  );
}
