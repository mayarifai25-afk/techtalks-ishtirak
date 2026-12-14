import T from "@/components/customer/T";
import { Suspense } from "react";
import EmptyState from "@/components/customer/EmptyState";
import OverviewCards from "@/components/customer/OverviewCards";
import TodayDate from "@/components/customer/TodayDate";
import { firstName, getCurrentCustomer } from "@/lib/customer";

export const instant = false;

const banner = [
  "linear-gradient(90deg, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.6) 45%, rgba(255,255,255,0) 100%)",
  "url('/hero.svg')",
  "linear-gradient(135deg, #dbeafe, #bfdbfe 55%, #93c5fd)",
].join(", ");

export default async function OverviewPage() {
  const { customer, error } = await getCurrentCustomer();
  if (!customer) return <EmptyState error={error} />;

  return (
    <>
      <section className="cx-banner" style={{ backgroundImage: banner }}>
        <h1 className="cx-title"><T s="Welcome back, {n}!" v={{ n: firstName(customer.fullName) }} /></h1>
        <p className="cx-sub"><T s="Here is an overview of your account" /></p>
        <Suspense fallback={<span className="cx-date" style={{ visibility: "hidden" }}>&nbsp;</span>}>
          <TodayDate />
        </Suspense>
      </section>
      <OverviewCards />
    </>
  );
}