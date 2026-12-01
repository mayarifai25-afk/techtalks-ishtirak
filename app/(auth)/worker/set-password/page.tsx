import { Suspense } from "react";
import ResetPasswordForm from "@/components/reset-password-form";

type WorkerPasswordSetupPageProps = {
  searchParams: Promise<{
    token?: string | string[];
    error?: string | string[];
  }>;
};

export default async function WorkerPasswordSetupPage({
  searchParams,
}: WorkerPasswordSetupPageProps) {
  return (
    <Suspense fallback={<WorkerPasswordSetupFallback />}>
      <WorkerPasswordSetupContent searchParams={searchParams} />
    </Suspense>
  );
}

async function WorkerPasswordSetupContent({
  searchParams,
}: WorkerPasswordSetupPageProps) {
  const params = await searchParams;
  const token = typeof params.token === "string" ? params.token : "";
  const hasError = typeof params.error === "string" && params.error.length > 0;

  return (
    <ResetPasswordForm
      hasError={hasError}
      mode="worker-setup"
      token={token}
    />
  );
}

function WorkerPasswordSetupFallback() {
  return (
    <main className="ishtirak-page relative flex min-h-screen items-center justify-center px-4 py-8">
      <div aria-hidden="true" className="ishtirak-background" />
      <section
        aria-busy="true"
        aria-label="Loading password setup"
        className="relative z-10 w-full max-w-md rounded-2xl border border-white/90 bg-white/[0.84] p-8 shadow-[0_10px_30px_-5px_rgba(0,36,100,0.12)] backdrop-blur-xl"
      >
        <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-5 h-11 animate-pulse rounded-lg bg-slate-100" />
        <div className="mt-4 h-11 animate-pulse rounded-lg bg-slate-100" />
        <div className="mt-6 h-11 animate-pulse rounded-full bg-blue-100" />
      </section>
    </main>
  );
}
