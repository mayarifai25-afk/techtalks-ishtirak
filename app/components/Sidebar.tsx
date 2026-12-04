"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { 
 
  Users,
  LogOut,
Zap,
} from "lucide-react";

const menuItems = [
{
  label: "Dashboard",
  href: "/",
  icon: (
    <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
      <path
        d="M15 3 L3 13.5 H6.5 V25.5 C6.5 26.1 6.9 26.5 7.5 26.5 H12.5 V19 H17.5 V26.5 H22.5 C23.1 26.5 23.5 26.1 23.5 25.5 V13.5 H27 L15 3 Z"
        fill="white"
        stroke="white"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  ),
},
 {
  label: "Profile",
  href: "/profile",
  icon: (
    <svg width="30" height="30" viewBox="0 0 30 30" fill="none">
      {/* Circle (outline only) */}
      <circle cx="15" cy="15" r="12.5" stroke="white" strokeWidth="2.5" />
      {/* Head */}
      <circle cx="15" cy="12" r="4.2" fill="white" />
      {/* Shoulders */}
      <path
        d="M7.5 23.5 C8.5 19 11.5 17.5 15 17.5 C18.5 17.5 21.5 19 22.5 23.5 C20.5 25.5 18 26.5 15 26.5 C12 26.5 9.5 25.5 7.5 23.5 Z"
        fill="white"
      />
    </svg>
  ),
},
  {
    label: "New Customers",
    href: "/customers",
    icon:<Users size={32} fill="white" strokeWidth={2.5} />,
  },
];

export default function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      {/* Logo */}
    <div className="sidebar-logo">
  <div className="logo-icon">
    <svg
      width="52"
      height="52"
      viewBox="0 0 52 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="bolt-gradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD43B" />
          <stop offset="100%" stopColor="#FFA62B" />
        </linearGradient>
      </defs>

      {/* Chimney */}
      <rect x="35" y="8" width="7" height="15" rx="1.5" fill="#0f2a5c" />

      {/* Roof */}
      <path
        d="M4.5 28 L26 9 L47.5 28"
        stroke="#0f2a5c"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Walls */}
      <path
        d="M11 26 V45 H41 V26"
        stroke="#0f2a5c"
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Lightning bolt */}
      <path
        d="M28.5 20 L20.5 32.5 H26 L23.5 41 L32.5 28 H27 L28.5 20 Z"
        fill="url(#bolt-gradient)"
      />
    </svg>
  </div>

  <div className="logo-text">
    <h2>Ishtirak</h2>
    
  </div>
</div>

      
     

      {/* Navigation */}
      <nav className="sidebar-navigation">
        {menuItems.map((item) => {
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`sidebar-item ${isActive ? "active" : ""}`}
            >
              <span className="sidebar-item-icon">
                {item.icon}
              </span>

              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="sidebar-footer">
        <button type="button" className="logout-button">
          <span className="logout-icon">
  <LogOut size={25} />
</span>
          <span>Logout</span>
        </button>

      </div>
            {/* Bottom decoration */}
      <div className="sidebar-decoration" aria-hidden="true">
        <svg viewBox="0 0 230 260" preserveAspectRatio="xMidYMax slice" fill="none">
          {/* Waves */}
          <path
            d="M0 120 C40 70 100 90 140 110 C180 130 210 120 230 100 V260 H0 Z"
            fill="rgba(90,150,235,0.35)"
          />
          <path
            d="M0 175 C50 145 110 155 160 178 C190 192 215 188 230 178 V260 H0 Z"
            fill="rgba(110,170,245,0.5)"
          />

          {/* Power lines */}
          <g stroke="rgba(255,255,255,0.3)" strokeWidth="1">
            <path d="M120 60 Q60 80 0 72" />
            <path d="M108 100 Q55 120 0 110" />
            <path d="M96 140 Q50 160 0 150" />
            <path d="M180 60 Q205 70 230 66" />
            <path d="M192 100 Q210 110 230 106" />
          </g>

          {/* Tower */}
          <g stroke="rgba(255,255,255,0.55)" strokeWidth="1.3" strokeLinecap="round">
            <path d="M150 10 L126 250 M150 10 L174 250" />
            {/* crossbars */}
            <path d="M143.4 60 H156.6 M139.7 100 H160.3 M136 140 H164 M130.5 200 H169.5 M126 250 H174" />
            {/* arms */}
            <path d="M120 60 H180 M108 100 H192 M96 140 H204" />
            {/* bracing */}
            <path d="M143.4 60 L160.3 100 M156.6 60 L139.7 100" />
            <path d="M139.7 100 L164 140 M160.3 100 L136 140" />
            <path d="M136 140 L169.5 200 M164 140 L130.5 200" />
            <path d="M130.5 200 L174 250 M169.5 200 L126 250" />
          </g>
        </svg>
      </div>
    </aside>
  );
}