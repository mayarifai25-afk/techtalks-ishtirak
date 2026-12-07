import "./customer.css";
import { Suspense, type ReactNode } from "react";
import CustomerSidebar from "@/components/customer/CustomerSidebar";
import TopBar from "@/components/customer/TopBar";
import { getCurrentCustomer } from "@/lib/customer";

export const instant = false;
// Loads the customer from Neon, then renders the top bar with the name.
async function Header() {
  const { customer } = await getCurrentCustomer();
  return <TopBar name={customer?.fullName ?? "Customer"} />;
}

export default function CustomerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="cx-app">
      <CustomerSidebar />
      <div className="cx-main">
        <Suspense fallback={<div className="cx-topbar" />}>
          <Header />
        </Suspense>
        <main>
          <Suspense fallback={<p className="cx-loading">Loading...</p>}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}