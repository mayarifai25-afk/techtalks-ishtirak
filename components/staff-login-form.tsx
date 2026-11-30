"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { dashboard_routes, isUserRole } from "@/lib/roles";
import { loginSchema } from "@/lib/validation";

export default function StaffLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    const validation = loginSchema.safeParse({
      email: email.trim().toLowerCase(),
      password,
    });
    if (!validation.success) {
      setErrorMessage("Enter a valid email address and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.email(validation.data);
      if (result.error) {
        setErrorMessage(result.error.message ?? "Invalid credentials.");
        return;
      }

      const response = await fetch("/api/me", { cache: "no-store" });
      if (!response.ok) {
        setErrorMessage("Unable to load your account. Please try again.");
        return;
      }
      const currentUser = (await response.json()) as {
        user?: { role?: unknown };
      };
      if (
        !isUserRole(currentUser.user?.role) ||
        currentUser.user.role === "customer"
      ) {
        setErrorMessage("Invalid credentials.");
        return;
      }

      router.replace(dashboard_routes[currentUser.user.role]);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to sign in. Please try again.",
      );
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
        <h1 className="mt-7 text-2xl font-bold tracking-tight">Staff login</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Workers and administrators sign in with their company email and
          password.
        </p>

        <form className="mt-7 space-y-4" noValidate onSubmit={handleSubmit}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Email address</span>
            <input
              autoComplete="username"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Password</span>
            <input
              autoComplete="current-password"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>

          {errorMessage && (
            <p aria-live="polite" className="text-sm text-red-700" role="alert">
              {errorMessage}
            </p>
          )}
          <button
            className="min-h-11 w-full rounded-full bg-[#0051d5] px-5 text-sm font-bold text-white hover:bg-[#0044b5] disabled:cursor-wait disabled:opacity-70"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Please wait..." : "Sign in"}
          </button>
        </form>

        <Link
          className="mt-5 block text-center text-sm font-medium text-[#0051d5] hover:underline"
          href="/forgot-password"
        >
          Forgot password?
        </Link>
        <Link
          className="mt-3 block text-center text-sm text-slate-600 hover:text-[#0051d5]"
          href="/login"
        >
          Customer login
        </Link>
      </section>
    </main>
  );
}
