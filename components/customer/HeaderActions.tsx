"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Bell, ChevronDown, LogOut, User } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/i18n/provider";

type Item = {
  id: string;
  title_en: string;
  message_en: string;
  is_read: boolean;
  date: string;
};

// the var(--hd-...) colors change in dark mode (see rtl.css)
const pill: CSSProperties = {
  display: "flex", alignItems: "center", gap: 6, border: 0, cursor: "pointer",
  background: "var(--hd-bg, #fff)", color: "var(--hd-ink, #0b1e46)", borderRadius: 999,
  minHeight: 32, fontSize: 12, boxShadow: "0 4px 14px rgba(11,30,70,.08)",
};
const panel: CSSProperties = {
  position: "absolute", top: "calc(100% + 8px)", insetInlineEnd: 0, zIndex: 50,
  background: "var(--hd-bg, #fff)", color: "var(--hd-ink, #0b1e46)", borderRadius: 14, padding: 8,
  border: "1px solid var(--hd-line, #e3e9f5)", boxShadow: "0 12px 30px rgba(11,30,70,.15)",
};
const row: CSSProperties = {
  display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "5px 8px",
  border: 0, background: "none", cursor: "pointer", color: "inherit",
  fontFamily: "inherit", fontSize: 12, textDecoration: "none",
};

export default function HeaderActions({ name }: { name: string }) {
  const router = useRouter();
  const { lang, setLang, t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<"bell" | "user" | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const unread = items.filter((i) => !i.is_read).length;

  useEffect(() => {
    fetch("/api/customer/notifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data) => setItems(data.items))
      .catch(() => {});

    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function toggleBell() {
    if (open === "bell") {
      setOpen(null);
      // After closing, show them as read.
      setItems((list) => list.map((i) => ({ ...i, is_read: true })));
      return;
    }
    setOpen("bell");
    if (unread) await fetch("/api/customer/notifications", { method: "POST" });
  }

  async function logout() {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div ref={ref} style={{ display: "flex", gap: 10, alignItems: "center", justifyContent: "flex-end" }}>
      <button type="button" className="cx-bell"
        aria-label={lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
        onClick={() => { setLang(lang === "ar" ? "en" : "ar"); router.refresh(); }}
        style={{ fontWeight: 800, fontSize: 13, fontFamily: "inherit" }}>
        {lang === "ar" ? "EN" : "AR"}
      </button>

      <div style={{ position: "relative" }}>
        <button type="button" aria-label={`${t("cx.notifications")}: ${unread}`} onClick={toggleBell} className="cx-bell">
          <Bell size={20} />
          {unread > 0 && (
            <span style={{ position: "absolute", top: 0, insetInlineEnd: 0, background: "#dc2626", color: "#fff", borderRadius: 999, fontSize: 11, padding: "1px 6px" }}>
              {unread}
            </span>
          )}
        </button>
        {open === "bell" && (
          <div style={{ ...panel, width: 260, maxHeight: 300, fontSize: 12, overflowY: "auto" }}>
            {items.length === 0 && <p style={{ padding: 10 }}>{t("cx.noNotifications")}</p>}
            {items.map((i) => (
              <div key={i.id} dir="auto" style={{ padding: 10, borderRadius: 10, background: i.is_read ? "none" : "rgba(59,130,246,.14)" }}>
                <strong>{i.title_en}</strong>
                <p style={{ margin: "3px 0", fontSize: 11 }}>{i.message_en}</p>
                <small style={{ color: "#64748b" }}>{i.date}</small>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ position: "relative" }}>
        <button type="button" aria-expanded={open === "user"}
          onClick={() => setOpen(open === "user" ? null : "user")}
          style={{ ...pill, paddingBlock: 3, paddingInlineStart: 3, paddingInlineEnd: 10 }}>
          <span style={{ width: 26, height: 26, fontSize: 11, borderRadius: "50%", background: "#1d5fd6", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700 }}>
            {name.charAt(0).toUpperCase()}
          </span>
          {name}
          <ChevronDown size={13} />
        </button>
        {open === "user" && (
          <div style={{ ...panel, width: 140, padding: 4 }}>
            <Link href="/customer/profile" onClick={() => setOpen(null)} style={row}>
              <User size={13} /> {t("cx.nav.profile")}
            </Link>
            <button type="button" onClick={logout} style={{ ...row, color: "#dc2626" }}>
              <LogOut size={13} /> {t("cx.logout")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}