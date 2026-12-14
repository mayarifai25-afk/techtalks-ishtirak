"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartLine, LayoutGrid, Menu, MessageCircle, Receipt, User, X} from "lucide-react";
import { useI18n } from "@/i18n/provider";

const WHATSAPP = "https://wa.me/96181259629?text=" + encodeURIComponent("Hello, I have a question about my bill.");

const items = [
  { href: "/customer", label: "cx.nav.overview", icon: LayoutGrid },
  { href: "/customer/bills", label: "cx.nav.bills", icon: Receipt },
  { href: "/customer/consumption", label: "cx.nav.consumption", icon: ChartLine },
  { href: "/customer/profile", label: "cx.nav.profile", icon: User },
] as const;

export default function CustomerSidebar() {
  const pathname = usePathname();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  // Escape closes the drawer, the page behind it does not scroll while it is open,
  // and it closes by itself if the window grows to desktop size.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onResize = () => window.innerWidth >= 1024 && setOpen(false);
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  return (
    <>
      {/* small screens: header with the menu button */}
      <header className="cx-mbar">
        <button type="button" className="cx-burger" aria-label={t("cx.openMenu")}
          aria-expanded={open} aria-controls="cx-drawer" onClick={() => setOpen(true)}>
          <Menu size={22} />
        </button>
      </header>

      <div className={`cx-backdrop${open ? " is-open" : ""}`} onClick={() => setOpen(false)} aria-hidden="true" />

      <aside id="cx-drawer" className={`cx-sidebar${open ? " is-open" : ""}`}>
        <div className="cx-brand">
          <span className="cx-brand-icon">
<svg width="44" height="44" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <path d="M3 15 16 4l13 11M7 13v15h18V13M22 9V5h3v7" stroke="#fff" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />
  <path d="M18 12l-6 9h4l-2 6 7-9h-4z" fill="#f59e0b" />
</svg>
          </span>
          <span>
            <span className="cx-brand-name">Ishtirak</span>
            <span className="cx-brand-ar">اشتراك</span>
          </span>
          <button type="button" className="cx-close" aria-label={t("cx.closeMenu")} onClick={() => setOpen(false)}>
            <X size={20} />
          </button>
        </div>

        <nav className="cx-nav">
          <div className="cx-nav-title">{t("cx.menu")}</div>
          {items.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href}
              className={pathname === href ? "is-active" : undefined}
              aria-current={pathname === href ? "page" : undefined}
              onClick={() => setOpen(false)}>
              <Icon size={20} />
              {t(label)}
            </Link>
          ))}
        </nav>

        {/* decorative power tower */}
        <svg className="cx-tower" viewBox="0 0 120 220" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M60 4V30M18 40H102M28 70H92M18 40L60 56L102 40M28 70L60 84L92 70" />
          <path d="M60 30L34 214M60 30L86 214" />
          <path d="M48.7 110H71.3M43 150H77M37.4 190H82.6M34 214H86" />
          <path d="M48.7 110L77 150M71.3 110L43 150M43 150L82.6 190M77 150L37.4 190M37.4 190L86 214M82.6 190L34 214" />
        </svg>

        <div className="cx-chat">
          <strong>{t("cx.chatTitle")}</strong>
          <span>{t("cx.chatText")}</span>
          <a href={WHATSAPP} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={16} />
            {t("cx.whatsapp")}
          </a>
        </div>
      </aside>
    </>
  );
}