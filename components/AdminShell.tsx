"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { useI18n } from "@/i18n/provider";
import type { Key } from "@/i18n/dict";

// Sidebar entries (names only for pages owned by other team members; their routes light up when created).
export const NAV: { id: string; href: string; icon: IconName; label: Key }[] = [
  { id: "dash", href: "/admin", icon: "home", label: "nav.dash" },
  { id: "cust", href: "/admin/customers", icon: "users", label: "nav.cust" },
  { id: "work", href: "/admin/workers", icon: "users", label: "nav.work" },
  { id: "meter", href: "/admin/meters", icon: "gauge", label: "nav.meter" },
  { id: "tariff", href: "/admin/tariffs", icon: "tag", label: "nav.tariff" },
  { id: "read", href: "/admin/readings", icon: "cpu", label: "nav.read" },
  { id: "bill", href: "/admin/billing", icon: "file", label: "nav.bill" },
  { id: "pay", href: "/admin/payments", icon: "card", label: "nav.pay" },
  { id: "rep", href: "/admin/reports", icon: "chart", label: "nav.rep" },
];
const BOTTOM = ["dash", "cust", "read", "bill"];

// Rendered directly (the element uses suppressHydrationWarning because server and browser clocks differ).
export const useToday = () => {
  const { lang } = useI18n();
  return new Date().toLocaleDateString(lang === "ar" ? "ar-LB" : "en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
};

// Theme lives on <html data-theme> (set before paint by the inline script); this hook only reads it.
const themeListeners = new Set<() => void>();
const readDark = () => {
  const th = document.documentElement.dataset.theme;
  return th ? th === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
};
const subscribeTheme = (cb: () => void) => {
  themeListeners.add(cb);
  const mq = matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => { themeListeners.delete(cb); mq.removeEventListener("change", cb); };
};

export function AdminShell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const path = usePathname();
  const router = useRouter();
  const dark = useSyncExternalStore(subscribeTheme, readDark, () => false);
  // A menu is open only on the page where it was opened, so it closes by itself after navigation.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const menu = menuFor === path;
  const more = moreFor === path;
  const setMenu = (v: boolean | ((x: boolean) => boolean)) => setMenuFor((typeof v === "function" ? v(menu) : v) ? path : null);
  const setMore = (v: boolean) => setMoreFor(v ? path : null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [me, setMe] = useState<{ fullName: string } | null>(null);

  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then((j) => j?.success && setMe(j.data)).catch(() => {});
  }, []);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuFor(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggleTheme = () => {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("th", next); } catch {}
    themeListeners.forEach((cb) => cb());
  };
  // Placeholder: the real sign-out belongs to the login feature (API-02).
  const logout = async () => {
    try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
    router.push("/login");
  };

  const active = (n: (typeof NAV)[number]) => (n.href === "/admin" ? path === "/admin" : path === n.href || path.startsWith(n.href + "/"));
  const name = me?.fullName ?? t("app.admin");
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="app" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <aside>
        <div className="logo">
          <Icon name="home" />
          <span>{t("app.name")}<small>{t("app.nameAr")}</small></span>
        </div>
        <nav aria-label="Main">
          {NAV.map((n) => (
            <Link key={n.id} href={n.href} prefetch={false} className={active(n) ? "on" : ""} aria-current={active(n) ? "page" : undefined}>
              <Icon name={n.icon} /><span>{t(n.label)}</span>
            </Link>
          ))}
        </nav>
        <nav className="out">
          <a onClick={logout} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && logout()}><Icon name="logout" /><span>{t("nav.logout")}</span></a>
        </nav>
      </aside>

      <main>
        <div className="top">
          <button className="lgb ic1" onClick={toggleTheme} aria-label={t("app.theme")}><Icon name={dark ? "sun" : "moon"} /></button>
          <button className="lgb" onClick={() => setLang(lang === "ar" ? "en" : "ar")}>{t("app.lang")}</button>
          <span className="bell" aria-label={t("app.notifications")}><Icon name="bell" /></span>
          <div className="me" ref={menuRef}>
            <button className="mebtn" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu">
              <div className="av">{initials || "A"}</div><span>{name} ▾</span>
            </button>
            {menu && (
              <div className="menu" role="menu">
                <Link href="/admin/profile" role="menuitem"><Icon name="user" />{t("nav.profile")}</Link>
                <button role="menuitem" onClick={logout}><Icon name="logout" />{t("nav.logout")}</button>
              </div>
            )}
          </div>
        </div>
        {children}
      </main>

      <div id="bn">
        {BOTTOM.map((id) => {
          const n = NAV.find((x) => x.id === id)!;
          return (
            <Link key={id} href={n.href} prefetch={false} className={active(n) ? "on" : ""}>
              <Icon name={n.icon} /><span>{id === "read" ? t("nav.readShort") : t(n.label)}</span>
            </Link>
          );
        })}
        <a role="button" tabIndex={0} className={BOTTOM.some((id) => active(NAV.find((x) => x.id === id)!)) ? "" : "on"} onClick={() => setMore(true)} onKeyDown={(e) => e.key === "Enter" && setMore(true)}>
          <Icon name="more" /><span>{t("nav.more")}</span>
        </a>
      </div>

      {more && (
        <div className="ov on" onClick={(e) => e.target === e.currentTarget && setMore(false)}>
          <div className="md" role="dialog" aria-label={t("nav.more")}>
            <h2>{t("nav.more")}<span className="x" onClick={() => setMore(false)} aria-label={t("app.close")}>✕</span></h2>
            <div className="mg">
              {NAV.filter((n) => !BOTTOM.includes(n.id)).map((n) => (
                <Link key={n.id} href={n.href} prefetch={false}><Icon name={n.icon} /><span>{t(n.label)}</span></Link>
              ))}
              <Link href="/admin/profile"><Icon name="user" /><span>{t("nav.profile")}</span></Link>
            </div>
            <button className="btn d" style={{ width: "100%", marginTop: 14 }} onClick={logout}>{t("nav.logout")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
