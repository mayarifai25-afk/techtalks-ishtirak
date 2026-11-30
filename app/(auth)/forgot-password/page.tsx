"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { z } from "zod";

type Language = "en" | "ar";

const emailSchema = z.email();

const copy = {
  en: {
    title: "Forgot Password?",
    description: "Enter the staff email address linked to your account.",
    identifier: "Email address",
    placeholder: "you@example.com",
    resetLink: "Send Reset Link",
    login: "Back to Login",
    language: "Select language",
    invalidEmail: "Enter a valid email address.",
    emailSuccess:
      "If an account exists for this email, a reset link will be sent.",
    genericError: "We couldn't complete your request. Please try again.",
    loading: "Please wait...",
  },
  ar: {
    title: "هل نسيت كلمة المرور؟",
    description: "أدخل البريد الإلكتروني للموظف المرتبط بحسابك.",
    identifier: "البريد الإلكتروني",
    placeholder: "you@example.com",
    resetLink: "إرسال رابط إعادة التعيين",
    login: "العودة إلى تسجيل الدخول",
    language: "اختر اللغة",
    invalidEmail: "أدخل بريدًا إلكترونيًا صحيحًا.",
    emailSuccess:
      "إذا كان هناك حساب مرتبط بهذا البريد، فسيتم إرسال رابط إعادة التعيين.",
    genericError: "تعذّر إكمال طلبك. يُرجى المحاولة مرة أخرى.",
    loading: "يرجى الانتظار...",
  },
} satisfies Record<Language, Record<string, string>>;

function BrandMark() {
  return (
    <svg aria-hidden="true" className="h-9 w-9" fill="none" viewBox="0 0 48 48">
      <path
        d="M7 23.5 24 8.5l11.5 10.1V12H40v10.5l1 1M10 24v17h28V24"
        stroke="#0e1e40"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="4.5"
      />
      <path
        d="m22 17-7.5 11.5H23L21 39l9.5-12.5h-8l-2-9.5H22Z"
        fill="#ffaa00"
      />
    </svg>
  );
}

export default function ForgotPasswordPage() {
  const [language, setLanguage] = useState<Language>("en");
  const [identifier, setIdentifier] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isArabic = language === "ar";
  const text = copy[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isArabic ? "rtl" : "ltr";
  }, [isArabic, language]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");

    const emailResult = emailSchema.safeParse(identifier.trim().toLowerCase());
    if (!emailResult.success) {
      setErrorMessage(text.invalidEmail);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.requestPasswordReset({
        email: emailResult.data,
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (result.error) {
        setErrorMessage(result.error.message ?? text.genericError);
        return;
      }

      setSuccessMessage(text.emailSuccess);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeIdentifier(value: string) {
    setIdentifier(value);
    setErrorMessage("");
    setSuccessMessage("");
  }

  function changeLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
    setErrorMessage("");
    setSuccessMessage("");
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
          <Link
            aria-label={isArabic ? "اشتراك" : "Ishtirak"}
            className="flex items-center gap-2 font-bold tracking-tight"
            href="/"
          >
            <BrandMark />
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
              onClick={() => changeLanguage("en")}
              type="button"
            >
              EN
            </button>
            <button
              aria-pressed={isArabic}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                isArabic ? "bg-[#0051d5] text-white" : "text-slate-700"
              }`}
              onClick={() => changeLanguage("ar")}
              type="button"
            >
              AR
            </button>
          </div>
        </div>

        <h1 className="text-2xl font-bold tracking-tight">{text.title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {text.description}
        </p>

        <form className="mt-7 space-y-4" noValidate onSubmit={handleSubmit}>
          <label className="block space-y-1.5 text-sm font-medium">
            <span>{text.identifier}</span>
            <input
              autoComplete="username"
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none placeholder:text-slate-400 focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
              dir="ltr"
              onChange={(event) => changeIdentifier(event.target.value)}
              placeholder={text.placeholder}
              required
              type="email"
              value={identifier}
            />
          </label>

          {errorMessage && (
            <p aria-live="polite" className="text-sm text-red-700" role="alert">
              {errorMessage}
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

          <button
            className="min-h-11 w-full rounded-full bg-[#0051d5] px-5 text-sm font-bold text-white hover:bg-[#0044b5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051d5] disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? text.loading : text.resetLink}
          </button>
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
