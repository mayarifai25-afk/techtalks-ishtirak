
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartLine,
  LayoutGrid,
  Menu,
  MessageCircle,
  Receipt,
  User,
  X,
  Zap,
} from "lucide-react";
import { useLanguage } from "@/app/providers";

const WHATSAPP =
  "https://wa.me/96181259629?text=" +
  encodeURIComponent("Hello, I have a question about my bill.");

export default function CustomerSidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { locale } = useLanguage();

  const isArabic = locale === "ar";

  const items = [
    {
      href: "/customer",
      label: isArabic ? "نظرة عامة" : "Overview",
      icon: LayoutGrid,
      soon: false,
    },
    {
      href: "/customer/profile",
      label: isArabic ? "ملفي الشخصي" : "My Profile",
      icon: User,
      soon: false,
    },
    {
      href: "/customer/consumption",
      label: isArabic ? "الاستهلاك" : "Consumption",
      icon: ChartLine,
      soon: false,
    },
    {
      href: "/customer/bills",
      label: isArabic ? "الفواتير والمدفوعات" : "Bills & Payments",
      icon: Receipt,
      soon: false,
    },
  ];

  useEffect(() => {
    if (!open) return;

    const onKey = (e: KeyboardEvent) =>
      e.key === "Escape" && setOpen(false);

    const onResize = () =>
      window.innerWidth >= 1024 && setOpen(false);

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
      <header className="cx-mbar">
        <button
          type="button"
          className="cx-burger"
          aria-label={isArabic ? "فتح القائمة" : "Open menu"}
          aria-expanded={open}
          aria-controls="cx-drawer"
          onClick={() => setOpen(true)}
        >
          <Menu size={22} />
        </button>
      </header>

      <div
        className={`cx-backdrop${open ? " is-open" : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      <aside
        id="cx-drawer"
        className={`cx-sidebar${open ? " is-open" : ""}`}
      >
        <div className="cx-brand">
          <span className="cx-brand-icon">
            <Zap size={22} />
          </span>

          <span>
            <span className="cx-brand-name">Ishtirak</span>
            <span className="cx-brand-ar">اشتراك</span>
          </span>

          <button
            type="button"
            className="cx-close"
            aria-label={isArabic ? "إغلاق القائمة" : "Close menu"}
            onClick={() => setOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="cx-nav">
          <div className="cx-nav-title">
            {isArabic ? "القائمة" : "MENU"}
          </div>

          {items.map(({ href, label, icon: Icon, soon }) =>
            soon ? (
              <div key={href} className="cx-soon">
                <Icon size={20} />
                {label}
                <small>{isArabic ? "قريباً" : "Soon"}</small>
              </div>
            ) : (
              <Link
                key={href}
                href={href}
                className={pathname === href ? "is-active" : undefined}
                aria-current={pathname === href ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon size={20} />
                {label}
              </Link>
            )
          )}
        </nav>

        <svg
          className="cx-tower"
          viewBox="0 0 120 220"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M60 4V30M18 40H102M28 70H92M18 40L60 56L102 40M28 70L60 84L92 70" />
          <path d="M60 30L34 214M60 30L86 214" />
          <path d="M48.7 110H71.3M43 150H77M37.4 190H82.6M34 214H86" />
          <path d="M48.7 110L77 150M71.3 110L43 150M43 150L82.6 190M77 150L37.4 190M37.4 190L86 214M82.6 190L34 214" />
        </svg>

        <div className="cx-chat">
          <strong>
            {isArabic ? "تواصل مع الإدارة" : "Chat with admin"}
          </strong>

          <span>
            {isArabic
              ? "هل لديك أسئلة حول فاتورتك أو عدادك؟"
              : "Questions about your bill or meter?"}
          </span>

          <a
            href={WHATSAPP}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={16} />
            {isArabic ? "افتح واتساب" : "Open WhatsApp"}
          </a>
        </div>
      </aside>
    </>
  );
}
