
import { Suspense } from "react";
import { cookies } from "next/headers";
import EmptyState from "@/components/customer/EmptyState";
import ProfileForm from "@/components/customer/ProfileForm";
import { getCurrentCustomer, initials } from "@/lib/customer";
// app/customer/page.tsx
// app/customer/profile/page.tsx
// app/customer/dashboard/page.tsx (إذا موجودة)
export const instant = false;

async function ProfileContent() {
  const cookieStore = await cookies();
  const locale = cookieStore.get("ishtirak-locale")?.value;
  const isArabic = locale === "ar";

  const { customer, error } = await getCurrentCustomer();

  if (!customer) return <EmptyState error={error} />;

  const active = customer.customerStatus === "ACTIVE";

  return (
    <>
      <div className="cx-card">
        <div className="cx-head">
          <span className="cx-avatar-lg">
            {initials(customer.fullName)}
          </span>

          <div>
            <h1 className="cx-name">{customer.fullName}</h1>

            {customer.registrationDate && (
              <p className="cx-since">
                {isArabic ? "مشترك منذ" : "Customer since"}{" "}
                {customer.registrationDate}
              </p>
            )}

            <span className={`cx-pill ${active ? "on" : "off"}`}>
              {active
                ? isArabic
                  ? "نشط"
                  : "ACTIVE"
                : isArabic
                  ? "غير نشط"
                  : customer.customerStatus ?? "UNKNOWN"}
            </span>
          </div>
        </div>
      </div>

      <ProfileForm
        id={customer.id}
        fullName={customer.fullName}
        phone={customer.phone}
        email={customer.email}
        address={customer.address}
        area={customer.area}
      />
    </>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <p className="cx-loading">
          Loading profile...
        </p>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
