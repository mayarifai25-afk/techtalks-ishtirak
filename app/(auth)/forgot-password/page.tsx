"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import AuthShell from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { z } from "zod";

type Language = "en" | "ar";

const emailSchema = z.email();

const copy = {
  en: {
    brand: "Ishtirak",
    back: "Back to home",
    eyebrow: "Ishtirak staff",
    headline: "Locked out? Get back in",
    highlight: "in a minute.",
    heroText:
      "We will email a secure link so you can choose a new password for your staff account.",
    features: [
      { title: "Secure link", text: "Sent only to your staff email" },
      { title: "One use", text: "The link works once and expires soon" },
      { title: "Back to work", text: "Sign in again right after resetting" },
    ],
    kicker: "Account recovery",
    title: "Forgot password?",
    description: "Enter the staff email address linked to your account.",
    identifier: "Email address",
    placeholder: "you@example.com",
    resetLink: "Send reset link",
    login: "Back to login",
    language: "Select language",
    invalidEmail: "Enter a valid email address.",
    emailSuccess:
      "If an account exists for this email, a reset link will be sent.",
    genericError: "We couldn't complete your request. Please try again.",
    loading: "Please wait...",
  },
  ar: {
    brand: "اشتراك",
    back: "العودة إلى الرئيسية",
    eyebrow: "موظفو اشتراك",
    headline: "لا تستطيع الدخول؟ ارجع",
    highlight: "خلال دقيقة.",
    heroText:
      "سنرسل لك رابطًا آمنًا عبر البريد الإلكتروني لتختار كلمة مرور جديدة لحساب الموظف.",
    features: [
      { title: "رابط آمن", text: "يُرسل فقط إلى بريدك الإلكتروني" },
      { title: "استخدام واحد", text: "الرابط يعمل مرة واحدة وينتهي قريبًا" },
      { title: "ارجع للعمل", text: "سجّل الدخول مباشرة بعد التعيين" },
    ],
    kicker: "استرداد الحساب",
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
} as const;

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
    <AuthShell
      backLabel={text.back}
      brand={text.brand}
      description={text.heroText}
      eyebrow={text.eyebrow}
      features={[...text.features]}
      headline={text.headline}
      highlight={text.highlight}
    >
      <div
        aria-label={text.language}
        className="ishtirak-lang"
        role="group"
        style={{ width: "fit-content" }}
      >
        <button
          aria-pressed={!isArabic}
          className="ishtirak-lang-btn"
          onClick={() => changeLanguage("en")}
          type="button"
        >
          EN
        </button>
        <button
          aria-pressed={isArabic}
          className="ishtirak-lang-btn"
          onClick={() => changeLanguage("ar")}
          type="button"
        >
          AR
        </button>
      </div>

      <p className="ishtirak-kicker" style={{ marginTop: "1rem" }}>
        {text.kicker}
      </p>
      <h1 className="ishtirak-title">{text.title}</h1>
      <p className="ishtirak-subtitle">{text.description}</p>

      <form className="ishtirak-form" noValidate onSubmit={handleSubmit}>
        <label className="ishtirak-field">
          <span className="ishtirak-label">{text.identifier}</span>
          <input
            autoComplete="username"
            className="ishtirak-input"
            dir="ltr"
            onChange={(event) => changeIdentifier(event.target.value)}
            placeholder={text.placeholder}
            required
            type="email"
            value={identifier}
          />
        </label>

        {errorMessage && (
          <p aria-live="polite" className="ishtirak-error" role="alert">
            {errorMessage}
          </p>
        )}
        {successMessage && (
          <p aria-live="polite" className="ishtirak-status" role="status">
            {successMessage}
          </p>
        )}

        <button
          className="ishtirak-button"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? text.loading : text.resetLink}
        </button>
      </form>

      <div className="ishtirak-links">
        <Link className="ishtirak-link" href="/staff-login">
          {text.login}
        </Link>
      </div>
    </AuthShell>
  );
}