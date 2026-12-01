"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import AuthShell from "@/components/auth-shell";
import GoogleButton from "@/components/google-button";
import { authClient } from "@/lib/auth-client";
import { dashboard_routes, isUserRole } from "@/lib/roles";
import { loginSchema } from "@/lib/validation";

export default function StaffLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("error");
    if (!code) return;
    setErrorMessage(
      code === "signup_disabled"
        ? "This Google account isn't linked to a staff account. Please contact an administrator."
        : code.includes("session")
          ? "This account can't sign in right now. Please contact an administrator."
          : "Google sign-in failed. Please try again.",
    );
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  async function handleGoogle() {
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/api/post-login",
        errorCallbackURL: "/staff-login",
      });
      if (result?.error) {
        setErrorMessage(
          result.error.message ?? "Google sign-in failed. Please try again.",
        );
        setIsSubmitting(false);
      }
    } catch {
      setErrorMessage("Google sign-in failed. Please try again.");
      setIsSubmitting(false);
    }
  }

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
        await authClient.signOut();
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
    <AuthShell
      backLabel="Back to home"
      brand="Ishtirak"
      description="Workers and administrators manage customers, bills, and collections from one connected place."
      eyebrow="Ishtirak staff"
      features={[
        { title: "Customers", text: "Every subscription in one view" },
        { title: "Bills", text: "Monthly billing is ready" },
        { title: "Collections", text: "Payments recorded and balances updated" },
      ]}
      headline="Run every subscription from"
      highlight="one place."
    >
      <p className="ishtirak-kicker">Secure sign in</p>
      <h1 className="ishtirak-title">Staff login</h1>
      <p className="ishtirak-subtitle">
        Sign in with your company email and password.
      </p>

      <div className="ishtirak-social">
        <GoogleButton
          disabled={isSubmitting}
          label="Continue with Google"
          onClick={handleGoogle}
        />
        <div className="ishtirak-divider">
          <span>or</span>
        </div>
      </div>

      <form className="ishtirak-form" noValidate onSubmit={handleSubmit}>
        <label className="ishtirak-field">
          <span className="ishtirak-label">Email address</span>
          <input
            autoComplete="username"
            className="ishtirak-input"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@company.com"
            required
            type="email"
            value={email}
          />
        </label>

        <label className="ishtirak-field">
          <span className="ishtirak-label">Password</span>
          <span className="ishtirak-input-wrap">
            <input
              autoComplete="current-password"
              className="ishtirak-input has-toggle"
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              type={showPassword ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="ishtirak-toggle"
              onClick={() => setShowPassword((value) => !value)}
              type="button"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        {errorMessage && (
          <p aria-live="polite" className="ishtirak-error" role="alert">
            {errorMessage}
          </p>
        )}

        <button
          className="ishtirak-button"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Please wait..." : "Sign in"}
        </button>
      </form>

      <div className="ishtirak-links">
        <Link className="ishtirak-link" href="/forgot-password">
          Forgot password?
        </Link>
        <Link className="ishtirak-link-quiet" href="/login">
          Customer login
        </Link>
      </div>
    </AuthShell>
  );
}