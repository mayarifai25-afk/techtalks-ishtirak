"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { authClient } from "@/lib/auth-client";
import { dashboard_routes, isUserRole } from "@/lib/roles";
import { otpSchema } from "@/lib/validation";

type PendingOtp = {
  method: "email" | "phone";
  identifier: string;
  name?: string;
  address?: string;
};

const genericError = "We couldn't complete your request. Please try again.";
const subscribeToOtpState = () => () => {};
const getPendingOtpSnapshot = () => {
  try {
    return sessionStorage.getItem("ishtirak:pending-otp");
  } catch {
    return null;
  }
};
const getSentAtSnapshot = () => {
  try {
    return sessionStorage.getItem("ishtirak:pending-otp-sent-at");
  } catch {
    return null;
  }
};

export default function VerifyOtpPage() {
  const router = useRouter();
  const pendingSnapshot = useSyncExternalStore(
    subscribeToOtpState,
    getPendingOtpSnapshot,
    () => null,
  );
  const sentAtSnapshot = useSyncExternalStore(
    subscribeToOtpState,
    getSentAtSnapshot,
    () => null,
  );
  const pending = useMemo(() => {
    try {
      const parsed: unknown = pendingSnapshot
        ? JSON.parse(pendingSnapshot)
        : null;
      if (
        parsed &&
        typeof parsed === "object" &&
        "method" in parsed &&
        "identifier" in parsed &&
        (parsed.method === "email" || parsed.method === "phone") &&
        typeof parsed.identifier === "string"
      ) {
        const profile =
          "name" in parsed &&
          typeof parsed.name === "string" &&
          "address" in parsed &&
          typeof parsed.address === "string"
            ? { name: parsed.name, address: parsed.address }
            : {};
        return {
          method: parsed.method,
          identifier: parsed.identifier,
          ...profile,
        } satisfies PendingOtp;
      }
    } catch {
      return null;
    }
    return null;
  }, [pendingSnapshot]);
  const [code, setCode] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [resentAt, setResentAt] = useState<number | null>(null);
  const storedSentAt = Number(sentAtSnapshot);
  const sentAt =
    resentAt ??
    (Number.isFinite(storedSentAt) && storedSentAt > 0 ? storedSentAt : 0);

  useEffect(() => {
    if (!sentAt) return;
    const updateCooldown = () =>
      setCooldown(
        Math.max(0, Math.ceil((sentAt + 60_000 - Date.now()) / 1000)),
      );
    updateCooldown();
    const interval = window.setInterval(updateCooldown, 1000);
    return () => window.clearInterval(interval);
  }, [sentAt]);

  async function sendCode(identifier: PendingOtp) {
    if (identifier.method === "email") {
      return authClient.emailOtp.sendVerificationOtp({
        email: identifier.identifier,
        type: "sign-in",
      });
    }
    return authClient.phoneNumber.sendOtp({
      phoneNumber: identifier.identifier,
    });
  }

  async function handleResend() {
    if (!pending || cooldown > 0 || isSubmitting) return;
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const result = await sendCode(pending);
      if (result.error) {
        setErrorMessage(result.error.message ?? genericError);
        return;
      }
      const timestamp = Date.now();
      sessionStorage.setItem(
        "ishtirak:pending-otp-sent-at",
        timestamp.toString(),
      );
      setResentAt(timestamp);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : genericError);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!pending) {
      setErrorMessage("Start by requesting a verification code.");
      return;
    }
    const validation = otpSchema.safeParse({ code });
    if (!validation.success) {
      setErrorMessage(
        validation.error.issues[0]?.message ?? "Enter the 6-digit code.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const headers = new Headers({ "content-type": "application/json" });
      if (pending.name) {
        headers.set("x-ishtirak-customer-name", pending.name);
      }
      if (pending.address) {
        headers.set("x-ishtirak-customer-address", pending.address);
      }
      const verificationResponse = await fetch(
        pending.method === "email"
          ? "/api/auth/sign-in/email-otp"
          : "/api/auth/phone-number/verify",
        {
          method: "POST",
          headers,
          body: JSON.stringify(
            pending.method === "email"
              ? { email: pending.identifier, otp: validation.data.code }
              : {
                  phoneNumber: pending.identifier,
                  code: validation.data.code,
                },
          ),
        },
      );
      const result = (await verificationResponse.json()) as {
        message?: string;
        error?: string;
      };
      if (!verificationResponse.ok) {
        setErrorMessage(result.message ?? result.error ?? genericError);
        return;
      }

      const response = await fetch("/api/me", { cache: "no-store" });
      if (!response.ok) {
        setErrorMessage(genericError);
        return;
      }
      const currentUser = (await response.json()) as {
        user?: { role?: unknown };
      };
      if (!isUserRole(currentUser.user?.role)) {
        setErrorMessage(genericError);
        return;
      }

      sessionStorage.removeItem("ishtirak:pending-otp");
      sessionStorage.removeItem("ishtirak:pending-otp-sent-at");
      router.replace(dashboard_routes[currentUser.user.role]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : genericError);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="ishtirak-page relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 text-[#0e1e40]">
      <div aria-hidden="true" className="ishtirak-background" />
      <section className="relative z-10 w-full max-w-md rounded-2xl border border-white/90 bg-white/[0.84] p-6 shadow-[0_10px_30px_-5px_rgba(0,36,100,0.12)] backdrop-blur-xl sm:p-8">
        <Link className="font-bold tracking-tight" href="/">
          Ishtirak
        </Link>
        <h1 className="mt-7 text-2xl font-bold tracking-tight">
          Verify your code
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {pending
            ? `Enter the 6-digit code sent to ${pending.identifier}.`
            : "Request a code to continue."}
        </p>

        <form className="mt-7 space-y-4" noValidate onSubmit={handleSubmit}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>6-digit verification code</span>
            <input
              autoComplete="one-time-code"
              className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-left tracking-[0.35em] outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
              dir="ltr"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
              pattern="[0-9]{6}"
              value={code}
            />
          </label>

          {errorMessage && (
            <p aria-live="polite" className="text-sm text-red-700" role="alert">
              {errorMessage}
            </p>
          )}

          <button
            className="min-h-11 w-full rounded-full bg-[#0051d5] px-5 text-sm font-bold text-white hover:bg-[#0044b5] disabled:cursor-wait disabled:opacity-70"
            disabled={isSubmitting || !pending}
            type="submit"
          >
            {isSubmitting ? "Please wait..." : "Verify and continue"}
          </button>
        </form>

        <button
          className="mt-4 w-full text-center text-sm font-medium text-[#0051d5] hover:underline disabled:cursor-not-allowed disabled:text-slate-400"
          disabled={!pending || cooldown > 0 || isSubmitting}
          onClick={handleResend}
          type="button"
        >
          {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
        </button>
        <Link
          className="mt-5 block text-center text-sm text-slate-600 hover:text-[#0051d5]"
          href="/login"
        >
          Back to login
        </Link>
      </section>
    </main>
  );
}
