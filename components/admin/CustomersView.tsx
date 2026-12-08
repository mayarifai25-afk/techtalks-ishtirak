"use client";
import { useState } from "react";
import { errText, useI18n } from "@/i18n/provider";
import type { Key } from "@/i18n/dict";
import { BarChart } from "./charts";
import {
  api, ApiFail, Badge, ConfirmModal, Field, LoadError, Modal, Page, Pager, qs, TableSkeleton,
  useDebounced, useMonthLabel, useQuery, useToast, usd, kwh,
} from "./ui";

type Customer = {
  id: string; fullName: string; phone: string; address: string; area: string | null;
  customerStatus: "ACTIVE" | "DEACTIVATED"; registrationDate: string; meterCount: number;
};
type ListRes = { items: Customer[]; total: number; page: number; pageSize: number; areas: string[] };
type Detail = {
  customer: Omit<Customer, "meterCount">;
  meters: { id: string; meterNumber: string | null; meterStatus: "AWAITING_INSTALLATION" | "INSTALLED" | "INACTIVE"; installationDate: string | null; tariffName: string | null }[];
  bills: { id: string; billingPeriod: string; consumptionKwh: string; amount: string; billStatus: "PAID" | "UNPAID"; dueDate: string; meterNumber: string | null }[];
};

const PAGE_SIZE = 10;
const meterBadge = (s: Detail["meters"][number]["meterStatus"]) => (s === "INSTALLED" ? "ok" : s === "INACTIVE" ? "mu" : "wa");

export function CustomersView({ withHero = true }: { withHero?: boolean }) {
  const { t } = useI18n();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [area, setArea] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  const { data, error, loading, reload } = useQuery<ListRes>(`/api/admin/customers?${qs({ search: q, status, area, page, pageSize: PAGE_SIZE })}`);
  const [form, setForm] = useState<Customer | "new" | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const { show, toastNode } = useToast();

  const resetPage = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <Page titleKey="cust.title" subKey="cust.sub" withHero={withHero}>
      <div className="card">
        <div className="bar">
          <div className="sr">
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input type="search" value={search} placeholder={t("cust.search")} aria-label={t("cust.search")} onChange={(e) => resetPage(setSearch)(e.target.value)} />
          </div>
          <select value={status} aria-label={t("x.status")} onChange={(e) => resetPage(setStatus)(e.target.value)}>
            <option value="">{t("x.allStatus")}</option>
            <option value="ACTIVE">{t("x.active")}</option>
            <option value="DEACTIVATED">{t("x.deactivated")}</option>
          </select>
          <select value={area} aria-label={t("cust.col.area")} onChange={(e) => resetPage(setArea)(e.target.value)}>
            <option value="">{t("cust.allAreas")}</option>
            {(data?.areas ?? []).map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
          <span className="sp"><button type="button" className="btn" onClick={() => setForm("new")}>{t("cust.add")}</button></span>
        </div>

        {error && !data ? <LoadError onRetry={reload} /> : !data ? <TableSkeleton cols={7} /> : data.items.length === 0 ? (
          <div className="empty">{q || status || area ? t("x.empty") : t("cust.emptyAll")}</div>
        ) : (
          <div className="tw" style={{ opacity: loading ? 0.6 : 1 }}>
            <table>
              <thead><tr>
                <th>{t("cust.col.customer")}</th><th>{t("cust.col.phone")}</th><th>{t("cust.col.area")}</th><th>{t("cust.col.meters")}</th>
                <th>{t("cust.col.registered")}</th><th>{t("x.status")}</th><th>{t("x.actions")}</th>
              </tr></thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id}>
                    <td data-l={t("cust.col.customer")}><div className="cell-main"><b>{c.fullName}</b><small>{c.address}</small></div></td>
                    <td data-l={t("cust.col.phone")} dir="ltr">{c.phone}</td>
                    <td data-l={t("cust.col.area")}>{c.area ?? t("x.dash")}</td>
                    <td data-l={t("cust.col.meters")}>{c.meterCount}</td>
                    <td data-l={t("cust.col.registered")}>{c.registrationDate}</td>
                    <td data-l={t("x.status")}><Badge kind={c.customerStatus === "ACTIVE" ? "ok" : "mu"}>{c.customerStatus === "ACTIVE" ? t("x.active") : t("x.deactivated")}</Badge></td>
                    <td data-l=""><div className="acts">
                      <button type="button" className="btn o sm" onClick={() => setDetail(c.id)}>{t("x.view")}</button>
                      <button type="button" className="btn o sm" onClick={() => setForm(c)}>{t("x.edit")}</button>
                    </div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data ? <Pager page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /> : null}
        <p className="hint">{t("cust.noDelete")}</p>
      </div>

      {form ? (
        <CustomerForm
          customer={form === "new" ? null : form}
          onClose={() => setForm(null)}
          onSaved={(msg) => { setForm(null); show(msg); reload(); }}
        />
      ) : null}
      {detail ? (
        <CustomerDetail
          id={detail}
          onClose={() => setDetail(null)}
          onEdit={(c) => { setDetail(null); setForm({ ...c, meterCount: 0 }); }}
          onChanged={(msg) => { show(msg); reload(); }}
          onError={(m) => show(m, true)}
        />
      ) : null}
      {toastNode}
    </Page>
  );
}

/* ---------------- add / edit ---------------- */
function CustomerForm({ customer, onClose, onSaved }: { customer: Customer | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ fullName: customer?.fullName ?? "", phone: customer?.phone ?? "", address: customer?.address ?? "", area: customer?.area ?? "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!v.fullName.trim()) local.fullName = "REQUIRED";
    if (!v.phone.trim()) local.phone = "REQUIRED";
    if (!v.address.trim()) local.address = "REQUIRED";
    setErrs(local); setFormErr("");
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      await api(customer ? `/api/admin/customers/${customer.id}` : "/api/admin/customers", {
        method: customer ? "PATCH" : "POST",
        json: { fullName: v.fullName, phone: v.phone, address: v.address, area: v.area },
      });
      onSaved(t(customer ? "cust.updated" : "cust.created"));
    } catch (err) {
      const f = err instanceof ApiFail ? err : new ApiFail(0, "SERVER");
      if (f.fields && Object.keys(f.fields).length) setErrs(f.fields); else setFormErr(errText(t, f.code));
    } finally { setBusy(false); }
  }

  return (
    <Modal title={t(customer ? "cust.editTitle" : "cust.addTitle")} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="fgrid">
          <Field label={t("cust.f.name")} error={errs.fullName}><input className={errs.fullName ? "bad" : ""} value={v.fullName} onChange={set("fullName")} maxLength={100} autoComplete="off" /></Field>
          <Field label={t("cust.f.phone")} error={errs.phone}><input className={errs.phone ? "bad" : ""} dir="ltr" inputMode="tel" placeholder="+96170123456" value={v.phone} onChange={set("phone")} /></Field>
          <div className="full"><Field label={t("cust.f.address")} error={errs.address}><input className={errs.address ? "bad" : ""} value={v.address} onChange={set("address")} maxLength={255} /></Field></div>
          <div className="full"><Field label={t("cust.f.area")} error={errs.area}><input className={errs.area ? "bad" : ""} value={v.area} onChange={set("area")} maxLength={100} /></Field></div>
        </div>
        {formErr ? <div className="note e" role="alert" style={{ marginTop: 12 }}>{formErr}</div> : null}
        <div className="mf">
          <button type="button" className="btn o" onClick={onClose} disabled={busy}>{t("c.cancel")}</button>
          <button type="submit" className="btn" disabled={busy}>{busy ? t("c.saving") : t(customer ? "x.save" : "cust.add")}</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------------- detail ---------------- */
function CustomerDetail({ id, onClose, onEdit, onChanged, onError }: {
  id: string; onClose: () => void; onEdit: (c: Detail["customer"]) => void; onChanged: (msg: string) => void; onError: (msg: string) => void;
}) {
  const { t } = useI18n();
  const month = useMonthLabel();
  const { data, error, reload } = useQuery<Detail>(`/api/admin/customers/${id}`);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!data) return;
    const next = data.customer.customerStatus === "ACTIVE" ? "DEACTIVATED" : "ACTIVE";
    setBusy(true);
    try {
      await api(`/api/admin/customers/${id}`, { method: "PATCH", json: { customerStatus: next } });
      setConfirm(false); reload();
      onChanged(t(next === "DEACTIVATED" ? "cust.deactivatedOk" : "cust.reactivatedOk"));
    } catch (e) { setConfirm(false); onError(errText(t, e instanceof ApiFail ? e.code : "SERVER")); } finally { setBusy(false); }
  }

  const inactive = data?.customer.customerStatus === "DEACTIVATED";
  const history = data ? [...data.bills].reverse() : [];
  return (
    <Modal title={data?.customer.fullName ?? t("cust.viewTitle")} onClose={onClose} wide>
      {error && !data ? <LoadError onRetry={reload} /> : !data ? <TableSkeleton cols={2} rows={5} /> : (
        <>
          {inactive ? <div className="note w">{t("cust.inactiveNote")}</div> : null}
          <div className="kv">
            <div><small>{t("x.status")}</small><Badge kind={inactive ? "mu" : "ok"}>{inactive ? t("x.deactivated") : t("x.active")}</Badge></div>
            <div><small>{t("cust.f.phone")}</small><span dir="ltr">{data.customer.phone}</span></div>
            <div><small>{t("cust.f.address")}</small>{data.customer.address}</div>
            <div><small>{t("cust.col.area")}</small>{data.customer.area ?? t("x.dash")}</div>
            <div><small>{t("cust.registeredOn")}</small>{data.customer.registrationDate}</div>
          </div>

          <h3 className="sec">{t("cust.meters")}</h3>
          {data.meters.length === 0 ? <p className="hint">{t("cust.noMeters")}</p> : (
            <div className="dlist">
              {data.meters.map((m) => (
                <div className="li" key={m.id}>
                  <span><b dir="ltr">{m.meterNumber ?? t("mt.notInstalled")}</b> <em>{m.tariffName ?? t("mt.noSubscription")}</em></span>
                  <Badge kind={meterBadge(m.meterStatus)}>{t(`mt.st.${m.meterStatus}` as Key)}</Badge>
                </div>
              ))}
            </div>
          )}

          <h3 className="sec">{t("cust.consumption")}</h3>
          {history.length === 0 ? <p className="hint">{t("cust.noBills")}</p> : (
            <BarChart values={history.map((b) => Number(b.consumptionKwh))} labels={history.map((b) => month(b.billingPeriod))} label={t("cust.consumption")} />
          )}

          <h3 className="sec">{t("cust.bills")}</h3>
          {data.bills.length === 0 ? <p className="hint">{t("cust.noBills")}</p> : (
            <div className="tw"><table>
              <thead><tr><th>{t("x.period")}</th><th>{t("x.meter")}</th><th>{t("x.kwh")}</th><th>{t("x.amount")}</th><th>{t("x.status")}</th></tr></thead>
              <tbody>{data.bills.map((b) => (
                <tr key={b.id}>
                  <td data-l={t("x.period")}>{b.billingPeriod}</td><td data-l={t("x.meter")} dir="ltr">{b.meterNumber ?? t("x.dash")}</td>
                  <td data-l={t("x.kwh")}>{kwh(b.consumptionKwh)}</td><td data-l={t("x.amount")}>{usd(b.amount)}</td>
                  <td data-l={t("x.status")}><Badge kind={b.billStatus === "PAID" ? "ok" : "no"}>{t(`st.${b.billStatus}` as Key)}</Badge></td>
                </tr>
              ))}</tbody>
            </table></div>
          )}

          <div className="mf">
            <button type="button" className="btn o" onClick={() => onEdit(data.customer)}>{t("x.edit")}</button>
            <button type="button" className={`btn${inactive ? "" : " r"}`} onClick={() => setConfirm(true)}>{t(inactive ? "cust.reactivate" : "cust.deactivate")}</button>
          </div>
        </>
      )}
      {confirm ? (
        <ConfirmModal
          title={t(inactive ? "cust.reactivate" : "cust.deactivate")} message={t(inactive ? "cust.confirmReactivate" : "cust.confirmDeactivate")}
          confirmLabel={t(inactive ? "cust.reactivate" : "cust.deactivate")} danger={!inactive} busy={busy} onConfirm={toggle} onClose={() => setConfirm(false)}
        />
      ) : null}
    </Modal>
  );
}

