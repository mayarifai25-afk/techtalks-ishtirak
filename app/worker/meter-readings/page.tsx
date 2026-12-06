import { Suspense } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import MeterReadingsClient from "./MeterReadingsClient";

export default function MeterReadingsPage() {
  return (
    <Suspense
      fallback={
        <p className="p-6 text-sm font-medium text-slate-600">
          Loading meter readings...
        </p>
      }
    >
      <MeterReadingsGate />
    </Suspense>
  );
}

async function MeterReadingsGate() {
  // Reads fresh cookies on every request
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  // No session -> go to login instead of showing an error
  if (!session) {
    redirect("/login");
  }

  // Case-insensitive role check ("worker" and "WORKER" both pass)
  if (String(session.user.role ?? "").toUpperCase() !== "WORKER") {
    return <p className="p-6 text-sm text-red-600">Unauthorized access.</p>;
  }

  return <MeterReadingsClient />;
}