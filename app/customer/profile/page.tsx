import "./profile.css";
import EmptyState from "@/components/customer/EmptyState";
import ProfileView from "@/components/customer/ProfileView";
import { getCurrentCustomer, initials } from "@/lib/customer";

export const instant = false;

export default async function ProfilePage() {
  const { customer, error } = await getCurrentCustomer();
  if (!customer) return <EmptyState error={error} />;

  return (
    <ProfileView
      id={customer.id}
      fullName={customer.fullName}
      phone={customer.phone}
      email={customer.email}
      address={customer.address}
      area={customer.area}
      registrationDate={customer.registrationDate}
      customerStatus={customer.customerStatus}
      avatarInitials={initials(customer.fullName)}
    />
  );
}