"use client";
import { useState } from "react";
import type { Key } from "@/i18n/dict";
import { errText, useI18n } from "@/i18n/provider";
import {
  api, ApiFail, Badge, ConfirmModal, Field, LoadError, Modal, Page, Pager, qs, TableSkeleton,
  trim4, useDebounced, useQuery, useToast,
} from "./ui";

type Tariff = {
  id: string; tariffName: string; pricePerKwh: string; fixedFee: string; effectiveFrom: string; effectiveTo: string | null;
  description: string | null; createdByName?: string;
};
type TariffRes = { current: Tariff | null; history: (Tariff & { createdByName: string })[]; activeSubscriptions: number };
type SubRes = {
  items: { id: string; startDate: string; endDate: string | null; status: "ACTIVE" | "ENDED"; meterId: string; meterNumber: string | null; customerName: string; tariffName: string; pricePerKwh: string; fixedFee: string }[];
  total: number; page: number; pageSize: number;
  unsubscribed: { meterId: string; meterNumber: string | null; customerName: string }[];
};
const failOf = (e: unknown) => (e instanceof ApiFail ? e : new ApiFail(0, "SERVER"));
const PAGE_SIZE = 10;

export function TariffsView({ withHero = true }: { withHero?: boolean }) {
  const { t } = useI18n();
  const tariffs = useQuery<TariffRes>("/api/admin/tariffs");
  const { show, toastNode } = useToast();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounced(search.trim());
  const subs = useQuery<SubRes>(`/api/admin/subscriptions?${qs({ search: q, status, page, pageSize: PAGE_SIZE })}`);
  const [ending, setEnding] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function endSub(id: string) {
    setBusy(true);
    try { await api(`/api/admin/subscriptions/${id}`, { method: "PATCH" }); setEnding(null); show(t("tf.subEnded")); subs.reload(); }
    catch (e) { setEnding(null); show(errText(t, failOf(e).code), true); } finally { setBusy(false); }
  }
  async function startSub(meterId: string) {
    setBusy(true);
    try { await api("/api/admin/subscriptions", { method: "POST", json: { meterId } }); show(t("tf.subStarted")); subs.reload(); }
    catch (e) { show(errText(t, failOf(e).code), true); } finally { setBusy(false); }
  }

  return (
    <Page titleKey="nav.tariff" subKey="tf.sub" withHero={withHero}>
      <div className="g g2">
        <div className="card">
          <h3><span>{t("tf.current")}</span>{tariffs.data?.current ? <Badge kind="ok">{t("tf.since", { date: tariffs.data.current.effectiveFrom })}</Badge> : null}</h3>
          {tariffs.error && !tariffs.data ? <LoadError onRetry={tariffs.reload} /> : !tariffs.data ? <TableSkeleton cols={2} rows={4} /> : (
            <TariffForm
              key={tariffs.data.current?.id ?? "none"}
              current={tariffs.data.current}
              onSaved={(n) => { show(t("tf.saved", { n })); tariffs.reload(); subs.reload(); }}
            />
          )}
        </div>
        <div className="card">
          <h3><span>{t("tf.history")}</span></h3>
          {tariffs.error && !tariffs.data ? <LoadError onRetry={tariffs.reload} /> : !tariffs.data ? <TableSkeleton cols={4} rows={4} /> : tariffs.data.history.length === 0 ? <div className="empty">{t("x.noData")}</div> : (
            <div className="tw"><table>
              <thead><tr><th>{t("tf.col.from")}</th><th>{t("tf.col.to")}</th><th>{t("tf.col.price")}</th><th>{t("tf.col.fee")}</th><th>{t("tf.col.by")}</th></tr></thead>
              <tbody>{tariffs.data.history.map((h) => (
                <tr key={h.id}>
                  <td data-l={t("tf.col.from")}>{h.effectiveFrom}</td>
                  <td data-l={t("tf.col.to")}>{h.effectiveTo ?? <Badge kind="ok">{t("tf.open")}</Badge>}</td>
                  <td data-l={t("tf.col.price")}>${trim4(h.pricePerKwh)}</td><td data-l={t("tf.col.fee")}>${h.fixedFee}</td>
                  <td data-l={t("tf.col.by")}>{h.createdByName}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </div>
      </div>

      {subs.data && subs.data.unsubscribed.length > 0 ? (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3><span>{t("tf.unsub")}</span></h3>
          <div className="note w">{t("tf.unsubHint")}</div>
          {subs.data.unsubscribed.map((u) => (
            <div className="li" key={u.meterId}>
              <span><b dir="ltr">{u.meterNumber}</b> <em>{u.customerName}</em></span>
              <button type="button" className="btn sm" disabled={busy} onClick={() => startSub(u.meterId)}>{t("tf.start")}</button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="card">
        <h3><span>{t("tf.subs")}</span>{tariffs.data ? <Badge kind="in">{t("tf.activeSubs", { n: tariffs.data.activeSubscriptions })}</Badge> : null}</h3>
        <div className="bar">
          <div className="sr">
            <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input type="search" value={search} placeholder={t("tf.searchSubs")} aria-label={t("tf.searchSubs")} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </div>
          <select value={status} aria-label={t("x.status")} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">{t("x.allStatus")}</option>
            <option value="ACTIVE">{t("tf.st.ACTIVE")}</option>
            <option value="ENDED">{t("tf.st.ENDED")}</option>
          </select>
        </div>
        {subs.error && !subs.data ? <LoadError onRetry={subs.reload} /> : !subs.data ? <TableSkeleton cols={7} /> : subs.data.items.length === 0 ? (
          <div className="empty">{q || status ? t("x.empty") : t("tf.emptySubs")}</div>
        ) : (
          <div className="tw" style={{ opacity: subs.loading ? 0.6 : 1 }}><table>
            <thead><tr>
              <th>{t("x.customer")}</th><th>{t("x.meter")}</th><th>{t("x.tariff")}</th><th>{t("tf.col.start")}</th><th>{t("tf.col.end")}</th><th>{t("x.status")}</th><th>{t("x.actions")}</th>
            </tr></thead>
            <tbody>{subs.data.items.map((s) => (
              <tr key={s.id}>
                <td data-l={t("x.customer")}><b>{s.customerName}</b></td>
                <td data-l={t("x.meter")} dir="ltr">{s.meterNumber}</td>
                <td data-l={t("x.tariff")}>${trim4(s.pricePerKwh)}/{t("x.kwh")} + ${s.fixedFee}</td>
                <td data-l={t("tf.col.start")}>{s.startDate}</td><td data-l={t("tf.col.end")}>{s.endDate ?? t("x.dash")}</td>
                <td data-l={t("x.status")}><Badge kind={s.status === "ACTIVE" ? "ok" : "mu"}>{t(`tf.st.${s.status}` as Key)}</Badge></td>
                <td data-l="">{s.status === "ACTIVE" ? <div className="acts"><button type="button" className="btn o r sm" onClick={() => setEnding(s.id)}>{t("tf.end")}</button></div> : null}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        {subs.data ? <Pager page={subs.data.page} pageSize={subs.data.pageSize} total={subs.data.total} onPage={setPage} /> : null}
      </div>

      {ending ? <ConfirmModal title={t("tf.end")} message={t("tf.confirmEnd")} confirmLabel={t("tf.end")} danger busy={busy} onConfirm={() => endSub(ending)} onClose={() => setEnding(null)} /> : null}
      {toastNode}
    </Page>
  );
}

/* ---------- create new tariff version ---------- */
function TariffForm({ current, onSaved }: { current: Tariff | null; onSaved: (moved: number) => void }) {
  const { t } = useI18n();
  const [v, setV] = useState({ name: current?.tariffName ?? "Standard", price: current ? trim4(current.pricePerKwh) : "", fee: current?.fixedFee ?? "", desc: "" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);

  function check(): boolean {
    const e: Record<string, string> = {};
    if (!/^\d{1,6}(\.\d{1,4})?$/.test(v.price.trim()) || !/[1-9]/.test(v.price)) e.pricePerKwh = "INVALID_PRICE";
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(v.fee.trim())) e.fixedFee = "INVALID_FEE";
    if (!v.name.trim()) e.tariffName = "REQUIRED";
    setErrs(e); setBanner("");
    if (Object.keys(e).length) return false;
    if (current && Number(current.pricePerKwh) === Number(v.price) && Number(current.fixedFee) === Number(v.fee)) { setBanner(t("tf.noChange")); return false; }
    return true;
  }

  async function save() {
    setBusy(true);
    try {
      const res = await api<{ movedSubscriptions: number }>("/api/admin/tariffs", {
        method: "POST", json: { tariffName: v.name, pricePerKwh: v.price.trim(), fixedFee: v.fee.trim(), description: v.desc },
      });
      setReview(false); onSaved(res.movedSubscriptions);
    } catch (e) {
      const f = failOf(e); setReview(false);
      if (f.fields && Object.keys(f.fields).length) setErrs(f.fields); else setBanner(errText(t, f.code));
    } finally { setBusy(false); }
  }

  return (
    <>
      {current ? (
        <div className="tcard" style={{ marginBottom: 12 }}>
          <div><div className="bigprice">${trim4(current.pricePerKwh)}<small style={{ fontSize: 13, color: "var(--n)" }}> /{t("x.kwh")}</small></div><div className="hint">+ ${current.fixedFee} · {current.tariffName}</div></div>
        </div>
      ) : <div className="note w">{t("tf.noCurrent")}</div>}
      <div className="note">{t("tf.note")}</div>
      <form noValidate onSubmit={(e) => { e.preventDefault(); if (check()) setReview(true); }}>
        <div className="fgrid">
          <Field label={t("tf.price")} error={errs.pricePerKwh}><input dir="ltr" inputMode="decimal" className={errs.pricePerKwh ? "bad" : ""} value={v.price} onChange={(e) => setV({ ...v, price: e.target.value })} /></Field>
          <Field label={t("tf.fee")} error={errs.fixedFee}><input dir="ltr" inputMode="decimal" className={errs.fixedFee ? "bad" : ""} value={v.fee} onChange={(e) => setV({ ...v, fee: e.target.value })} /></Field>
          <Field label={t("tf.name")} error={errs.tariffName}><input className={errs.tariffName ? "bad" : ""} value={v.name} maxLength={100} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label={t("tf.effective")}><input value={t("tf.effectiveToday")} readOnly disabled /></Field>
          <div className="full"><Field label={t("tf.desc")} error={errs.description}><input value={v.desc} maxLength={255} onChange={(e) => setV({ ...v, desc: e.target.value })} /></Field></div>
        </div>
        {banner ? <div className="note e" role="alert" style={{ marginTop: 12 }}>{banner}</div> : null}
        <div style={{ marginTop: 14 }}><button type="submit" className="btn">{t(current ? "tf.review" : "tf.createFirst")}</button></div>
      </form>
      {review ? (
        <Modal title={t("tf.confirmTitle")} onClose={() => setReview(false)}>
          <div className="note w">{t("tf.note")}</div>
          <div className="tot">
            <div><span>{t("tf.price")}</span><b dir="ltr">{current ? `$${trim4(current.pricePerKwh)} → ` : ""}${trim4(v.price.trim())}</b></div>
            <div><span>{t("tf.fee")}</span><b dir="ltr">{current ? `$${current.fixedFee} → ` : ""}${v.fee.trim()}</b></div>
            <div><span>{t("tf.effective")}</span><b>{t("tf.effectiveToday")}</b></div>
          </div>
          <div className="mf">
            <button type="button" className="btn o" onClick={() => setReview(false)} disabled={busy}>{t("c.cancel")}</button>
            <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? t("c.saving") : t("tf.confirm")}</button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
