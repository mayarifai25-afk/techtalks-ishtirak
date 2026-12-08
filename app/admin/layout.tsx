
import type { Viewport } from "next";
import { cookies } from "next/headers";
import { AdminShell } from "@/components/AdminShell";
import type { Lang } from "@/i18n/dict";
import { I18nProvider } from "@/i18n/provider";
import "./admin.css";
import "./admin-extra.css";

export const instant = false;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const lang: Lang = (await cookies()).get("lang")?.value === "ar" ? "ar" : "en";

  return (
    <I18nProvider initialLang={lang}>
      <AdminShell>{children}</AdminShell>
    </I18nProvider>
  );
}