"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export default function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    let saved = false;
    try { saved = localStorage.getItem("cx-theme") === "dark"; } catch {}
    setDark(saved);
    document.documentElement.dataset.cxTheme = saved ? "dark" : "light";
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.cxTheme = next ? "dark" : "light";
    try { localStorage.setItem("cx-theme", next ? "dark" : "light"); } catch {}
  }

  return (
    <button
      type="button"
      className="cx-bell"
      onClick={toggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}