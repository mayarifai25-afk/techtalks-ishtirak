"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import AuthShell from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";

// Staff keep the email-link reset. Customers use /forgot-password (email code).
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    const result = await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (result.error) {
      setError(result.error.message ?? "Unable to send the reset link.");
      setPending(false);
      return;
    }

    setSent(true);
    setPending(false);
  }

  return (
    <AuthShell
      backLabel="Back to home"
      brand="Ishtirak"
      description="Workers and administrators reset their password with a secure link sent to their company email."
      eyebrow="Ishtirak staff"
      features={[
        { title: "Check your email", text: "We send you a secure reset link" },
        { title: "Choose a new password", text: "At least 8 characters" },
        { title: "Log in again", text: "Back to your workspace" },
      ]}
      headline="Forgot your password?"
      highlight="We'll get you back in."
    >
      <p className="ishtirak-kicker">Staff password recovery</p>
      <h1 className="ishtirak-title">Reset your password</h1>

      {sent ? (
        <>
          <p className="ishtirak-subtitle">
            If an account exists for that email, a reset link is on its way. In
            development, the link is printed to the server console.
          </p>
          <div className="ishtirak-links">
            <Link className="ishtirak-link" href="/staff-login">
              Back to staff login
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="ishtirak-subtitle">
            Enter your company email and we&apos;ll send you a reset link.
          </p>
          <form className="ishtirak-form" noValidate onSubmit={handleSubmit}>
            <label className="ishtirak-field">
              <span className="ishtirak-label">Email address</span>
              <input
                autoComplete="email"
                className="ishtirak-input"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@company.com"
                required
                type="email"
                value={email}
              />
            </label>

            {error && (
              <p className="ishtirak-error" role="alert">
                {error}
              </p>
            )}

            <button className="ishtirak-button" disabled={pending} type="submit">
              {pending ? "Please wait..." : "Send reset link"}
            </button>
          </form>
          <div className="ishtirak-links">
            <Link className="ishtirak-link-quiet" href="/staff-login">
              Back to staff login
            </Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}