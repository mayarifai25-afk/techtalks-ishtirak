"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import AuthShell from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { otpSchema, passwordSchema } from "@/lib/validation";

type Language = "en" | "ar";
type Step = "email" | "reset" | "done";

const copy = {
  en: {
    brand: "Ishtirak",
    back: "Back to home",
    language: "Select language",
    eyebrow: "Ishtirak",
    headline: "Forgot your password?",
    highlight: "We'll get you back in.",
    description:
      "Enter your email, confirm the 6-digit code we send you, and choose a new password.",
    f1Title: "Check your email",
    f1Text: "We send you a 6-digit code",
    f2Title: "Choose a new password",
    f2Text: "At least 8 characters",
    f3Title: "Log in again",
    f3Text: "Your subscription data stays safe",
    kicker: "Password recovery",
    emailTitle: "Reset your password",
    emailSubtitle: "Enter your email and we'll send you a 6-digit code.",
    resetTitle: "Enter the code",
    resetSubtitle:
      "If an account exists for this email, we sent a 6-digit code to",
    doneTitle: "Password updated",
    doneSubtitle: "Your password has been reset. You can now log in.",
    email: "Email address",
    code: "6-digit verification code",
    password: "New password",
    confirm: "Confirm new password",
    show: "Show",
    hide: "Hide",
    sendCode: "Send code",
    reset: "Reset password",
    loading: "Please wait...",
    resend: "Resend code",
    resendIn: "Resend code in",
    changeEmail: "Use a different email",
    backToLogin: "Back to login",
    emailError: "Enter a valid email address.",
    passwordError: "Password must be between 8 and 128 characters.",
    confirmError: "Passwords do not match.",
    codeError: "Enter the 6-digit code.",
    codeInvalid: "The code is invalid or has expired.",
    rateLimit: "Too many attempts. Please try again in a few minutes.",
    genericError: "We couldn't complete your request. Please try again.",
  },
  ar: {
    brand: "اشتراك",
    back: "العودة إلى الرئيسية",
    language: "اختر اللغة",
    eyebrow: "اشتراك",
    headline: "نسيت كلمة المرور؟",
    highlight: "سنُعيدك إلى حسابك.",
    description:
      "أدخل بريدك الإلكتروني، وأكّد الرمز المكوّن من 6 أرقام الذي نرسله لك، ثم اختر كلمة مرور جديدة.",
    f1Title: "تحقّق من بريدك",
    f1Text: "نرسل لك رمزًا من 6 أرقام",
    f2Title: "اختر كلمة مرور جديدة",
    f2Text: "8 أحرف على الأقل",
    f3Title: "سجّل الدخول من جديد",
    f3Text: "بيانات اشتراكك آمنة",
    kicker: "استعادة كلمة المرور",
    emailTitle: "إعادة تعيين كلمة المرور",
    emailSubtitle: "أدخل بريدك الإلكتروني وسنرسل لك رمزًا من 6 أرقام.",
    resetTitle: "أدخل الرمز",
    resetSubtitle: "إذا كان هناك حساب بهذا البريد، أرسلنا رمزًا من 6 أرقام إلى",
    doneTitle: "تم تحديث كلمة المرور",
    doneSubtitle: "تمت إعادة تعيين كلمة المرور. يمكنك تسجيل الدخول الآن.",
    email: "البريد الإلكتروني",
    code: "رمز التحقق المكوّن من 6 أرقام",
    password: "كلمة المرور الجديدة",
    confirm: "تأكيد كلمة المرور الجديدة",
    show: "إظهار",
    hide: "إخفاء",
    sendCode: "إرسال الرمز",
    reset: "إعادة تعيين كلمة المرور",
    loading: "يرجى الانتظار...",
    resend: "إعادة إرسال الرمز",
    resendIn: "إعادة الإرسال بعد",
    changeEmail: "استخدام بريد آخر",
    backToLogin: "العودة إلى تسجيل الدخول",
    emailError: "أدخل بريدًا إلكترونيًا صالحًا.",
    passwordError: "يجب أن تتراوح كلمة المرور بين 8 و128 حرفًا.",
    confirmError: "كلمتا المرور غير متطابقتين.",
    codeError: "أدخل الرمز المكوّن من 6 أرقام.",
    codeInvalid: "الرمز غير صحيح أو منتهي الصلاحية.",
    rateLimit: "محاولات كثيرة. يُرجى المحاولة بعد بضع دقائق.",
    genericError: "تعذّر إكمال طلبك. يُرجى المحاولة مرة أخرى.",
  },
} satisfies Record<Language, Record<string, string>>;

export default function CustomerForgotPasswordForm() {
  const [language, setLanguage] = useState<Language>("en");
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [cooldown, setCooldown] = useState(0);

  const isArabic = language === "ar";
  const text = copy[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isArabic ? "rtl" : "ltr";
  }, [isArabic, language]);

  useEffect(() => {
    if (!sentAt) return;
    const update = () =>
      setCooldown(Math.max(0, Math.ceil((sentAt + 60_000 - Date.now()) / 1000)));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [sentAt]);

  // The answer is always the same ("if an account exists..."), so this page
  // never reveals whether an email is registered.
  async function requestCode(targetEmail: string): Promise<boolean> {
    const result = await authClient.emailOtp.requestPasswordReset({
      email: targetEmail,
    });
    if (result.error?.status === 429) {
      setErrorMessage(text.rateLimit);
      return false;
    }
    setSentAt(Date.now());
    return true;
  }

  async function handleEmail() {
    const parsed = z.email().safeParse(email.trim().toLowerCase());
    if (!parsed.success) {
      setErrorMessage(text.emailError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (await requestCode(parsed.data)) {
        setEmail(parsed.data);
        setCode("");
        setStep("reset");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleReset() {
    const codeResult = otpSchema.safeParse({ code });
    if (!codeResult.success) {
      setErrorMessage(text.codeError);
      return;
    }
    const validPassword = passwordSchema.safeParse(password);
    if (!validPassword.success) {
      setErrorMessage(text.passwordError);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(text.confirmError);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.emailOtp.resetPassword({
        email,
        otp: codeResult.data.code,
        password: validPassword.data,
      });
      if (result.error) {
        setErrorMessage(
          result.error.status === 429 ? text.rateLimit : text.codeInvalid,
        );
        return;
      }
      setPassword("");
      setConfirmPassword("");
      setCode("");
      setStep("done");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || isSubmitting) return;
    setErrorMessage("");
    setIsSubmitting(true);
    try {
      await requestCode(email);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    if (step === "email") return handleEmail();
    if (step === "reset") return handleReset();
  }

  const title =
    step === "email"
      ? text.emailTitle
      : step === "reset"
        ? text.resetTitle
        : text.doneTitle;
  const subtitle =
    step === "email"
      ? text.emailSubtitle
      : step === "reset"
        ? `${text.resetSubtitle} ${email}.`
        : text.doneSubtitle;

  return (
    <AuthShell
      arabic={isArabic}
      backLabel={text.back}
      brand={text.brand}
      description={text.description}
      eyebrow={text.eyebrow}
      features={[
        { title: text.f1Title, text: text.f1Text },
        { title: text.f2Title, text: text.f2Text },
        { title: text.f3Title, text: text.f3Text },
      ]}
      headerExtra={
        <div
          aria-label={text.language}
          className="ishtirak-lang"
          role="group"
        >
          <button
            aria-pressed={!isArabic}
            className="ishtirak-lang-btn"
            onClick={() => setLanguage("en")}
            type="button"
          >
            EN
          </button>
          <button
            aria-pressed={isArabic}
            className="ishtirak-lang-btn"
            onClick={() => setLanguage("ar")}
            type="button"
          >
            AR
          </button>
        </div>
      }
      headline={text.headline}
      highlight={text.highlight}
    >
      <p className="ishtirak-kicker">{text.kicker}</p>
      <h1 className="ishtirak-title">{title}</h1>
      <p className="ishtirak-subtitle">{subtitle}</p>

      {step !== "done" && (
        <form className="ishtirak-form" noValidate onSubmit={handleSubmit}>
          {step === "email" ? (
            <label className="ishtirak-field">
              <span className="ishtirak-label">{text.email}</span>
              <input
                autoComplete="email"
                className="ishtirak-input"
                dir="ltr"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>
          ) : (
            <>
              <label className="ishtirak-field">
                <span className="ishtirak-label">{text.code}</span>
                <input
                  autoComplete="one-time-code"
                  className="ishtirak-input"
                  dir="ltr"
                  inputMode="numeric"
                  maxLength={6}
                  onChange={(event) =>
                    setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  value={code}
                />
              </label>
              <label className="ishtirak-field">
                <span className="ishtirak-label">{text.password}</span>
                <span className="ishtirak-input-wrap">
                  <input
                    autoComplete="new-password"
                    className="ishtirak-input has-toggle"
                    dir="ltr"
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    type={showPassword ? "text" : "password"}
                    value={password}
                  />
                  <button
                    aria-label={showPassword ? text.hide : text.show}
                    className="ishtirak-toggle"
                    onClick={() => setShowPassword((value) => !value)}
                    type="button"
                  >
                    {showPassword ? text.hide : text.show}
                  </button>
                </span>
              </label>
              <label className="ishtirak-field">
                <span className="ishtirak-label">{text.confirm}</span>
                <input
                  autoComplete="new-password"
                  className="ishtirak-input"
                  dir="ltr"
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  required
                  type={showPassword ? "text" : "password"}
                  value={confirmPassword}
                />
              </label>
            </>
          )}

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
            {isSubmitting
              ? text.loading
              : step === "email"
                ? text.sendCode
                : text.reset}
          </button>
        </form>
      )}

      <div className="ishtirak-links">
        {step === "reset" && (
          <>
            <button
              className="ishtirak-link"
              disabled={cooldown > 0 || isSubmitting}
              onClick={handleResend}
              type="button"
            >
              {cooldown > 0 ? `${text.resendIn} ${cooldown}s` : text.resend}
            </button>
            <button
              className="ishtirak-link-quiet"
              onClick={() => {
                setStep("email");
                setCode("");
                setErrorMessage("");
              }}
              type="button"
            >
              {text.changeEmail}
            </button>
          </>
        )}
        <Link
          className={step === "done" ? "ishtirak-link" : "ishtirak-link-quiet"}
          href="/login"
        >
          {text.backToLogin}
        </Link>
      </div>
    </AuthShell>
  );
}