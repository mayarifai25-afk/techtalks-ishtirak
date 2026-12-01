import type { Viewport } from "next";
import { cookies } from "next/headers";
import { AdminShell } from "@/components/AdminShell";
import type { Lang } from "@/i18n/dict";
import { I18nProvider } from "@/i18n/provider";
import "./admin.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

// Applies the saved theme before first paint (no light/dark flash).
const themeScript = `try{var t=localStorage.getItem('th');if(t)document.documentElement.dataset.theme=t}catch(e){}`;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const lang: Lang = (await cookies()).get("lang")?.value === "ar" ? "ar" : "en";
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <I18nProvider initialLang={lang}>
        <AdminShell>{children}</AdminShell>
      </I18nProvider>
    </>
  );
}
