import "./bills.css";
import EmptyState from "@/components/customer/EmptyState";
import CustomerBillingSection from "@/components/customer/CustomerBillingSection";
import { getCurrentCustomer, getCustomerBillingData } from "@/lib/customer";

export const instant = false;

export default async function BillsPage() {
  const { customer, error } = await getCurrentCustomer();
  if (!customer) return <EmptyState error={error} />;

  const { summary, bills, meterReadings } = await getCustomerBillingData(
    customer.id
  );

  return (
    <CustomerBillingSection
      summary={summary}
      bills={bills}
      meterReadings={meterReadings}
    />
  );
}