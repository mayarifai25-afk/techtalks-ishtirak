
"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

export type Locale = "en" | "ar";

type LanguageContextType = {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string) => string;
};

const translations: Record<Locale, Record<string, string>> = {
  en: {
    "customer.dashboard": "Customer Dashboard",
    overview: "Overview",
    consumption: "Consumption",
    bills: "Bills & Payments",
    profile: "My Profile",
    language: "English",
    welcome: "Welcome back",
    "account.summary": "Account Summary",
    notifications: "Notifications",
  },

  ar: {
    "customer.dashboard": "لوحة تحكم المشترك",
    overview: "نظرة عامة",
    consumption: "الاستهلاك",
    bills: "الفواتير والمدفوعات",
    profile: "ملفي الشخصي",
    language: "العربية",
    welcome: "أهلاً بعودتك",
    "account.summary": "ملخص الحساب",
    notifications: "الإشعارات",
  },
};

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined
);

export function LanguageProvider({
  children,
  initialLocale,
}: {
  children: ReactNode;
  initialLocale: Locale;
}) {
  const router = useRouter();

  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
  }, [locale]);

  function setLocale(newLocale: Locale) {
    if (newLocale === locale) return;

    setLocaleState(newLocale);

    document.cookie = [
      `ishtirak-locale=${newLocale}`,
      "path=/",
      "max-age=31536000",
      "SameSite=Lax",
    ].join("; ");

    router.refresh();
  }

  function t(key: string) {
    return translations[locale][key] ?? key;
  }

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error("useLanguage must be used inside LanguageProvider");
  }

  return context;
}
