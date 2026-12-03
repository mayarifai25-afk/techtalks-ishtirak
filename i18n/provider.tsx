"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { dicts, type Key, type Lang } from "./dict";

type Ctx = { lang: Lang; setLang: (l: Lang) => void; t: (k: Key, vars?: Record<string, string | number>) => string };
const I18n = createContext<Ctx | null>(null);

export function I18nProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
  }, []);
  const t = useCallback((k: Key, vars?: Record<string, string | number>) => {
    let s: string = dicts[lang][k] ?? dicts.en[k] ?? k;
    if (vars) for (const [n, v] of Object.entries(vars)) s = s.replace(`{${n}}`, String(v));
    return s;
  }, [lang]);
  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export function useI18n() {
  const c = useContext(I18n);
  if (!c) throw new Error("useI18n must be used inside I18nProvider");
  return c;
}

// Translate a server error code or a field-level code into a user message.
export function errText(t: Ctx["t"], code?: string): string {
  const k = `err.${code}` as Key;
  return code && dicts.en[k] ? t(k) : t("err.invalid");
}
