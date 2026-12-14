import "./customer.css";
import "./dark.css";
import "./rtl.css";
import { cookies } from "next/headers";
import { Suspense, type ReactNode } from "react";
import CustomerSidebar from "@/components/customer/CustomerSidebar";
import LangShell from "@/components/customer/LangShell";
import TopBar from "@/components/customer/TopBar";
import { I18nProvider } from "@/i18n/provider";
import { getCurrentCustomer } from "@/lib/customer";
export const instant = false;

// Loads the customer from Neon, then renders the top bar with the name.
async function Header() {
  const { customer } = await getCurrentCustomer();
  return <TopBar name={customer?.fullName ?? "Customer"} />;
}

// Reads the saved language before showing the page.
async function Shell({ children }: { children: ReactNode }) {
  const lang = (await cookies()).get("lang")?.value === "ar" ? "ar" : "en";
  return (
    <I18nProvider initialLang={lang}>
      <LangShell>
        <CustomerSidebar />
        <div className="cx-main">
          <Suspense fallback={<TopBar name="" />}>
            <Header />
          </Suspense>
          <main>
            <Suspense fallback={<p className="cx-loading">...</p>}>{children}</Suspense>
          </main>
        </div>
      </LangShell>
    </I18nProvider>
  );
}

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}