"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutGrid,
  User,
  Users,
  LogOut,
  Menu,
  X,
  Gauge,
  Wallet,
} from "lucide-react";

const menuItems = [
  { label: "Dashboard", href: "/worker", icon: LayoutGrid },
  { label: "Meter Readings", href: "/worker/meter-readings", icon: Gauge },
  { label: "Collections", href: "/worker/collections", icon: Wallet },
  { label: "Profile", href: "/profile", icon: User },
  { label: "New Customers", href: "/customers", icon: Users },
];

export default function Sidebar({
  mobileActions,
}: {
  /** optional: theme / language / bell / user buttons shown on the right of the mobile top bar */
  mobileActions?: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // sign out (Better Auth), then go to the login page
  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/sign-out", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        credentials: "same-origin",
      });
    } catch {
      // even if the request fails, leave the page; the server will re-check the session
    }
    window.location.assign("/login");
  }

  // close the drawer when the page changes
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // close the drawer with the Escape key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const logo = (size: number) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 52 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={`bolt-gradient-${size}`}
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0%" stopColor="#FFD43B" />
          <stop offset="100%" stopColor="#FFA62B" />
        </linearGradient>
      </defs>

      <rect x="35" y="8" width="7" height="15" rx="1.5" fill="#0f2a5c" />

      <path
        d="M4.5 28 L26 9 L47.5 28"
        stroke="#0f2a5c"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M11 26 V45 H41 V26"
        stroke="#0f2a5c"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      <path
        d="M28.5 20 L20.5 32.5 H26 L23.5 41 L32.5 28 H27 L28.5 20 Z"
        fill={`url(#bolt-gradient-${size})`}
      />
    </svg>
  );

  return (
    <>
      <header className="worker-side-mobile-bar">
        <button
          type="button"
          className="worker-side-burger"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          aria-controls="worker-sidebar"
        >
          <Menu size={20} />
        </button>

        <span className="worker-side-mobile-brand">Ishtirak</span>

        {mobileActions ? (
          <div className="worker-side-mobile-actions">{mobileActions}</div>
        ) : null}
      </header>

      <div
        className={`worker-side-backdrop ${open ? "worker-side-open" : ""}`}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      <aside
        id="worker-sidebar"
        className={`worker-side-sidebar ${open ? "worker-side-open" : ""}`}
      >
        {/* Logo */}

        <div className="worker-side-brand">
          <span className="worker-side-brand-icon">{logo(32)}</span>

          <div>
            <span className="worker-side-brand-name">Ishtirak</span>
            <span className="worker-side-brand-ar">اشتراك</span>
          </div>

          <button
            type="button"
            className="worker-side-close"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        {/* Navigation */}

        <nav className="worker-side-nav" aria-label="Worker menu">
          <div className="worker-side-nav-title">MENU</div>

          {menuItems.map(({ label, href, icon: Icon }) => {
            const isActive =
              href === "/worker"
                ? pathname === "/worker"
                : pathname === href || pathname.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                className={isActive ? "worker-side-active" : ""}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Tower & waves decoration */}
        <div className="worker-side-decoration" aria-hidden="true">
          <svg
            viewBox="0 0 230 280"
            fill="none"
            preserveAspectRatio="xMidYMax slice"
          >
            {/* background waves */}
            <path
              d="M0 115 Q 65 95, 130 125 T 230 120 L230 280 L0 280 Z"
              fill="rgba(255, 255, 255, 0.06)"
            />
            <path
              d="M0 165 Q 75 145, 145 175 T 230 168 L230 280 L0 280 Z"
              fill="rgba(255, 255, 255, 0.08)"
            />
            <path
              d="M0 215 Q 60 198, 125 222 T 230 215 L230 280 L0 280 Z"
              fill="rgba(255, 255, 255, 0.1)"
            />

            {/* curved wires */}
            <g
              className="worker-side-wires"
              stroke="#fff"
              strokeWidth="1.35"
              strokeLinecap="round"
            >
              <path d="M0 68 Q 62 82, 120 60" />
              <path d="M180 60 Q 205 68, 230 62" />

              <path d="M0 106 Q 55 120, 108 100" />
              <path d="M192 100 Q 212 108, 230 103" />

              <path d="M0 146 Q 48 160, 96 140" />
              <path d="M204 140 Q 218 147, 230 143" />
            </g>

            {/* power tower */}
            <g
              className="worker-side-tower"
              stroke="#fff"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M150 10 L126 250 M150 10 L174 250" />
              <path d="M143.4 60 H156.6 M139.7 100 H160.3 M136 140 H164 M130.5 200 H169.5 M126 250 H174" />
              <path d="M120 60 H180 M108 100 H192 M96 140 H204" />
              <path d="M143.4 60 L160.3 100 M156.6 60 L139.7 100" />
              <path d="M139.7 100 L164 140 M160.3 100 L136 140" />
              <path d="M136 140 L169.5 200 M164 140 L130.5 200" />
              <path d="M130.5 200 L174 250 M169.5 200 L126 250" />
            </g>
          </svg>
        </div>

        {/* Logout */}

        <button
          type="button"
          className="worker-side-logout"
          onClick={handleLogout}
          disabled={loggingOut}
        >
          <LogOut size={19} aria-hidden="true" />
          <span>{loggingOut ? "Logging out..." : "Logout"}</span>
        </button>
      </aside>
    </>
  );
}