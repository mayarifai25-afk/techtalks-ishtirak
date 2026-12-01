"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { z } from "zod";

type Language = "en" | "ar";

const passwordSchema = z.string().min(8).max(128);
const confirmationSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
  });

const copy = {
  en: {
    title: "Reset Password",
    description: "Choose a new password for your Ishtirak account.",
    setupTitle: "Set up your staff account",
    setupDescription: "Choose a password to activate your Ishtirak staff account.",
    password: "New password",
    confirmPassword: "Confirm new password",
    submit: "Reset Password",
    loading: "Please wait...",
    passwordError: "Password must be between 8 and 128 characters.",
    confirmationError: "Passwords do not match.",
    invalidToken: "This password reset link is invalid or has expired.",
    genericError: "We couldn't reset your password. Please try again.",
    success: "Your password has been reset. You can now log in.",
    setupSuccess: "Your password is set. You can now log in.",
    login: "Back to Login",
    language: "Select language",
  },
  ar: {
    title: "إعادة تعيين كلمة المرور",
    description: "اختر كلمة مرور جديدة لحساب اشتراك الخاص بك.",
    setupTitle: "إعداد حساب الموظفين",
    setupDescription: "اختر كلمة مرور لتفعيل حسابك في اشتراك.",
    password: "كلمة المرور الجديدة",
    confirmPassword: "تأكيد كلمة المرور الجديدة",
    submit: "إعادة تعيين كلمة المرور",
    loading: "يرجى الانتظار...",
    passwordError: "يجب أن تتراوح كلمة المرور بين 8 و128 حرفًا.",
    confirmationError: "كلمتا المرور غير متطابقتين.",
    invalidToken: "رابط إعادة تعيين كلمة المرور غير صالح أو منتهي الصلاحية.",
    genericError: "تعذّرت إعادة تعيين كلمة المرور. يُرجى المحاولة مرة أخرى.",
    success: "تمت إعادة تعيين كلمة المرور. يمكنك تسجيل الدخول الآن.",
    setupSuccess: "تم تعيين كلمة المرور. يمكنك تسجيل الدخول الآن.",
    login: "العودة إلى تسجيل الدخول",
    language: "اختر اللغة",
  },
} satisfies Record<Language, Record<string, string>>;

export default function ResetPasswordForm({
  hasError,
  token,
  mode = "reset",
}: {
  hasError: boolean;
  token: string;
  mode?: "reset" | "worker-setup";
}) {
  const [language, setLanguage] = useState<Language>("en");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isArabic = language === "ar";
  const text = copy[language];
  const isWorkerSetup = mode === "worker-setup";
  const displayedError =
    errorMessage || (!token || hasError ? text.invalidToken : "");

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isArabic ? "rtl" : "ltr";
  }, [isArabic, language]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    if (!token || hasError) {
      setErrorMessage(text.invalidToken);
      return;
    }

    const validation = confirmationSchema.safeParse({
      password,
      confirmPassword,
    });
    if (!validation.success) {
      const hasPasswordError = !passwordSchema.safeParse(password).success;
      setErrorMessage(
        hasPasswordError ? text.passwordError : text.confirmationError,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (isWorkerSetup) {
        const response = await fetch("/api/worker-invitations/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            newPassword: validation.data.password,
          }),
        });

        if (!response.ok) {
          setErrorMessage(
            response.status === 400 ? text.invalidToken : text.genericError,
          );
          return;
        }
      } else {
        const result = await authClient.resetPassword({
          newPassword: validation.data.password,
          token,
        });
        if (result.error) {
          setErrorMessage(result.error.message ?? text.genericError);
          return;
        }
      }

      setPassword("");
      setConfirmPassword("");
      setSuccessMessage(isWorkerSetup ? text.setupSuccess : text.success);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main
      className={`ishtirak-page relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-8 text-[#0e1e40] sm:py-10 ${
        isArabic ? "ishtirak-arabic" : ""
      }`}
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div aria-hidden="true" className="ishtirak-background" />
      <section className="relative z-10 w-full max-w-md rounded-2xl border border-white/90 bg-white/[0.84] p-5 shadow-[0_10px_30px_-5px_rgba(0,36,100,0.12)] backdrop-blur-xl sm:p-8">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link className="font-bold tracking-tight" href="/">
            {isArabic ? "اشتراك" : "Ishtirak"}
          </Link>
          <div
            aria-label={text.language}
            className="flex shrink-0 items-center rounded-full border border-white/80 bg-white/70 p-1"
            role="group"
          >
            <button
              aria-pressed={!isArabic}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isArabic ? "text-slate-700" : "bg-[#0051d5] text-white"
              }`}
              onClick={() => setLanguage("en")}
              type="button"
            >
              EN
            </button>
            <button
              aria-pressed={isArabic}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isArabic ? "bg-[#0051d5] text-white" : "text-slate-700"
              }`}
              onClick={() => setLanguage("ar")}
              type="button"
            >
              AR
            </button>
          </div>
        </div>

        <h1 className="text-2xl font-bold tracking-tight">
          {isWorkerSetup ? text.setupTitle : text.title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {isWorkerSetup ? text.setupDescription : text.description}
        </p>

        <form className="mt-7 space-y-4" noValidate onSubmit={handleSubmit}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>{text.password}</span>
            <input
              autoComplete="new-password"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
              dir="ltr"
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
          </label>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>{text.confirmPassword}</span>
            <input
              autoComplete="new-password"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
              dir="ltr"
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
              type="password"
              value={confirmPassword}
            />
          </label>

          {displayedError && (
            <p aria-live="polite" className="text-sm text-red-700" role="alert">
              {displayedError}
            </p>
          )}
          {successMessage && (
            <p
              aria-live="polite"
              className="text-sm leading-6 text-emerald-800"
              role="status"
            >
              {successMessage}
            </p>
          )}

          {!successMessage && (
            <button
              className="min-h-11 w-full rounded-full bg-[#0051d5] px-5 text-sm font-bold text-white hover:bg-[#0044b5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051d5] disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSubmitting || !token || hasError}
              type="submit"
            >
              {isSubmitting ? text.loading : text.submit}
            </button>
          )}
        </form>

        <Link
          className="mt-5 block text-center text-sm font-medium text-[#0051d5] hover:underline"
          href="/login"
        >
          {text.login}
        </Link>
      </section>
    </main>
  );
}
