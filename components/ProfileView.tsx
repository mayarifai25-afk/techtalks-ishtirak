
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Hero } from "./Hero";
import { errText, useI18n } from "@/i18n/provider";

type Me = {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
};

async function patchMe(body: unknown) {
  const res = await fetch("/api/admin/profile", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => null);

  return { ok: res.ok && json?.success, json };
}

export function ProfileView() {
  const { t } = useI18n();

  const [me, setMe] = useState<Me | null>(null);
  const [loadErr, setLoadErr] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [conf, setConf] = useState("");

  const [dErr, setDErr] = useState<Record<string, string>>({});
  const [pErr, setPErr] = useState<Record<string, string>>({});

  const [busy, setBusy] = useState<"" | "d" | "p">("");

  const [toast, setToast] = useState<{
    msg: string;
    err?: boolean;
  } | null>(null);

  const notify = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  };

  const apply = (m: Me) => {
    setMe(m);
    setFullName(m.fullName ?? "");
    setEmail(m.email ?? "");
    setPhone(m.phone ?? "");
  };

  useEffect(() => {
    fetch("/api/admin/profile")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          apply(j.data);
        } else {
          setLoadErr(errText(t, j.error?.code));
        }
      })
      .catch(() => setLoadErr(t("err.generic")));

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveDetails(e: FormEvent) {
    e.preventDefault();

    if (busy || !me) return;

    const err: Record<string, string> = {};

    if (!fullName.trim()) {
      err.fullName = "REQUIRED";
    }

    if (!email.trim()) {
      err.email = "REQUIRED";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      err.email = "INVALID_EMAIL";
    }

    if (!/^\+?[0-9]{7,15}$/.test(phone.replace(/[\s\-()]/g, ""))) {
      err.phone = "INVALID_PHONE";
    }

    setDErr(err);

    if (Object.keys(err).length) return;

    const body: Record<string, string> = {};

    if (fullName.trim() !== me.fullName) {
      body.fullName = fullName.trim();
    }

    if (email.trim().toLowerCase() !== (me.email ?? "")) {
      body.email = email.trim();
    }

    if (phone.replace(/[\s\-()]/g, "") !== me.phone) {
      body.phone = phone;
    }

    if (!Object.keys(body).length) {
      return notify(t("pf.nothing"));
    }

    setBusy("d");

    const r = await patchMe(body);

    setBusy("");

    if (r.ok) {
      apply(r.json.data);
      setDErr({});
      notify(t("pf.saved"));
    } else if (r.json?.error?.fields) {
      setDErr(r.json.error.fields);
    } else {
      notify(errText(t, r.json?.error?.code), true);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();

    if (busy) return;

    const err: Record<string, string> = {};

    if (!cur) {
      err.currentPassword = "REQUIRED";
    }

    if (nw.length < 8) {
      err.newPassword = nw ? "PASSWORD_SHORT" : "REQUIRED";
    } else if (nw.length > 72) {
      err.newPassword = "PASSWORD_LONG";
    }

    if (!err.newPassword && conf !== nw) {
      err.confirm = "MISMATCH";
    }

    setPErr(err);

    if (Object.keys(err).length) return;

    setBusy("p");

    const r = await patchMe({
      currentPassword: cur,
      newPassword: nw,
    });

    setBusy("");

    if (r.ok) {
      setCur("");
      setNw("");
      setConf("");
      setPErr({});
      notify(t("pf.passwordChanged"));
    } else if (r.json?.error?.code === "WRONG_PASSWORD") {
      setPErr({ currentPassword: "WRONG_PASSWORD" });
    } else if (r.json?.error?.fields) {
      setPErr(r.json.error.fields);
    } else {
      notify(errText(t, r.json?.error?.code), true);
    }
  }

  const msg = (c?: string) =>
    c === "MISMATCH" ? t("pf.mismatch") : errText(t, c);

  return (
    <>
      <Hero title={t("pf.title")} sub={t("pf.sub")} />

      <div className="wrap">
        {loadErr && <div className="note e">{loadErr}</div>}

        {me && (
          <div className="g g2">
            <form className="card" onSubmit={saveDetails} noValidate>
              <h3>
                <span>{t("pf.details")}</span>
              </h3>

              <label htmlFor="pf-name">
                {t("pf.name")}
              </label>

              <input
                id="pf-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className={dErr.fullName ? "bad" : ""}
                maxLength={150}
              />

              {dErr.fullName && (
                <span className="fe">
                  {msg(dErr.fullName)}
                </span>
              )}

              <label htmlFor="pf-email">
                {t("pf.email")} <span className="req">*</span>
              </label>

              <input
                id="pf-email"
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={dErr.email ? "bad" : ""}
                maxLength={254}
                autoComplete="email"
              />

              {dErr.email && (
                <span className="fe">
                  {msg(dErr.email)}
                </span>
              )}

              <label htmlFor="pf-phone">
                {t("pf.phone")} <span className="req">*</span>
              </label>

              <input
                id="pf-phone"
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={dErr.phone ? "bad" : ""}
                autoComplete="tel"
              />

              {dErr.phone && (
                <span className="fe">
                  {msg(dErr.phone)}
                </span>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: 18,
                }}
              >
                <button
                  className="btn"
                  type="submit"
                  disabled={busy === "d"}
                >
                  {busy === "d" ? t("c.saving") : t("pf.save")}
                </button>
              </div>
            </form>

            <form className="card" onSubmit={savePassword} noValidate>
              <h3>
                <span>{t("pf.passwordSection")}</span>
              </h3>

              <label htmlFor="pf-cur">
                {t("pf.current")}
              </label>

              <input
                id="pf-cur"
                type="password"
                dir="ltr"
                value={cur}
                onChange={(e) => setCur(e.target.value)}
                className={pErr.currentPassword ? "bad" : ""}
                autoComplete="current-password"
              />

              {pErr.currentPassword && (
                <span className="fe">
                  {msg(pErr.currentPassword)}
                </span>
              )}

              <label htmlFor="pf-new">
                {t("pf.new")}
              </label>

              <input
                id="pf-new"
                type="password"
                dir="ltr"
                value={nw}
                onChange={(e) => setNw(e.target.value)}
                className={pErr.newPassword ? "bad" : ""}
                autoComplete="new-password"
                maxLength={72}
              />

              {pErr.newPassword && (
                <span className="fe">
                  {msg(pErr.newPassword)}
                </span>
              )}

              <label htmlFor="pf-conf">
                {t("pf.confirm")}
              </label>

              <input
                id="pf-conf"
                type="password"
                dir="ltr"
                value={conf}
                onChange={(e) => setConf(e.target.value)}
                className={pErr.confirm ? "bad" : ""}
                autoComplete="new-password"
                maxLength={72}
              />

              {pErr.confirm && (
                <span className="fe">
                  {msg(pErr.confirm)}
                </span>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  marginTop: 18,
                }}
              >
                <button
                  className="btn"
                  type="submit"
                  disabled={busy === "p"}
                >
                  {busy === "p" ? t("c.saving") : t("pf.save")}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {toast && (
        <div
          className={`toast ${toast.err ? "err" : ""}`}
          role="status"
        >
          {toast.msg}
        </div>
      )}
    </>
  );
}
