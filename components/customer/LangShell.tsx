"use client";

import type { ReactNode } from "react";
import { useI18n } from "@/i18n/provider";

export default function LangShell({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  return (
    <div className="cx-app" lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      {children}
    </div>
  );
}