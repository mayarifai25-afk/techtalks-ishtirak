// app/admin/profile/page.tsx
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ProfileSkeleton } from "@/components/ProfileSkeleton";
import { ProfileView } from "@/components/ProfileView";
import { getAdminProfile } from "@/lib/admin-profile";

// The session read (headers) is dynamic, so it must live inside a Suspense boundary.
async function ProfileLoader() {
  let me;
  try {
    me = await getAdminProfile();
  } catch {
    redirect("/login");
  }
  if (!me) redirect("/login");
  return <ProfileView initial={me} />;
}

export default function AdminProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <ProfileLoader />
    </Suspense>
  );
}