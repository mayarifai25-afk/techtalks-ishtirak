"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import AuthShell from "@/components/auth-shell";
import GoogleButton from "@/components/google-button";
import { authClient } from "@/lib/auth-client";
import { dashboard_routes, isUserRole } from "@/lib/roles";
import {
  customerSignupSchema,
  loginSchema,
  otpSchema,
  passwordSchema,
} from "@/lib/validation";

type AuthMode = "login" | "register";
type Language = "en" | "ar";
type Step = "details" | "code";

const copy = {
  en: {
    brand: "Ishtirak",
    back: "Back to home",
    language: "Select language",
    eyebrow: "Ishtirak",
    headline: "Your electricity subscription,",
    highlight: "made simple.",
    description:
      "Check your bills, track your payments, and stay in control of your subscription.",
    f1Title: "Subscription active",
    f1Text: "Your service is running normally",
    f2Title: "Bill ready",
    f2Text: "Your monthly bill is available",
    f3Title: "Payment received",
    f3Text: "Your balance has been updated",
    loginKicker: "Secure sign in",
    loginTitle: "Welcome back",
    loginSubtitle: "Sign in to manage your electricity subscription.",
    registerKicker: "New account",
    registerTitle: "Create your account",
    registerSubtitle: "Get started with smarter electricity management.",
    verifyKicker: "Verification",
    verifyTitle: "Verify your email",
    codeSent: "We sent a 6-digit code to",
    name: "Full name",
    address: "Service address",
    email: "Email address",
    password: "Password",
    show: "Show",
    hide: "Hide",
    code: "6-digit verification code",
    signIn: "Sign in",
    continue: "Send verification code",
    verify: "Verify and create account",
    loading: "Please wait...",
    forgot: "Forgot password?",
    resend: "Resend code",
    resendIn: "Resend code in",
    changeDetails: "Change my details",
    switchLogin: "Already have an account? Login",
    switchRegister: "New to Ishtirak? Create an account",
    staffLogin: "Staff login",
    invalidCredentials: "Invalid email or password.",
    emailError: "Enter a valid email address.",
    passwordError: "Password must be between 8 and 128 characters.",
    detailsError:
      "Check your name (2-100 characters) and address (5-255 characters).",
    codeError: "Enter the 6-digit code.",
    codeInvalid: "The code is invalid or has expired.",
    exists: "An account with this email already exists. Please log in.",
    genericError: "We couldn't complete your request. Please try again.",
    google: "Continue with Google",
    or: "or",
    googleNoAccount:
      "No account found for this Google email. Please create an account first.",
    googleBlocked:
      "This account can't sign in right now. Please contact support.",
    googleFailed: "Google sign-in failed. Please try again.",
  },
  ar: {
    brand: "اشتراك",
    back: "العودة إلى الرئيسية",
    language: "اختر اللغة",
    eyebrow: "اشتراك",
    headline: "اشتراك الكهرباء الخاص بك،",
    highlight: "بكل بساطة.",
    description: "تابع فواتيرك ودفعاتك وتحكّم باشتراكك بسهولة.",
    f1Title: "الاشتراك فعّال",
    f1Text: "خدمتك تعمل بشكل طبيعي",
    f2Title: "الفاتورة جاهزة",
    f2Text: "فاتورتك الشهرية متاحة",
    f3Title: "تم استلام الدفعة",
    f3Text: "تم تحديث رصيدك",
    loginKicker: "تسجيل دخول آمن",
    loginTitle: "مرحبًا بعودتك",
    loginSubtitle: "سجّل الدخول لإدارة اشتراك الكهرباء.",
    registerKicker: "حساب جديد",
    registerTitle: "أنشئ حسابك",
    registerSubtitle: "ابدأ بإدارة أذكى للكهرباء.",
    verifyKicker: "التحقق",
    verifyTitle: "تحقّق من بريدك الإلكتروني",
    codeSent: "أرسلنا رمزًا من 6 أرقام إلى",
    name: "الاسم الكامل",
    address: "عنوان الخدمة",
    email: "البريد الإلكتروني",
    password: "كلمة المرور",
    show: "إظهار",
    hide: "إخفاء",
    code: "رمز التحقق المكوّن من 6 أرقام",
    signIn: "تسجيل الدخول",
    continue: "إرسال رمز التحقق",
    verify: "تحقّق وأنشئ الحساب",
    loading: "يرجى الانتظار...",
    forgot: "نسيت كلمة المرور؟",
    resend: "إعادة إرسال الرمز",
    resendIn: "إعادة الإرسال بعد",
    changeDetails: "تعديل بياناتي",
    switchLogin: "لديك حساب؟ سجّل الدخول",
    switchRegister: "جديد في اشتراك؟ أنشئ حسابًا",
    staffLogin: "تسجيل دخول الموظفين",
    invalidCredentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    emailError: "أدخل بريدًا إلكترونيًا صالحًا.",
    passwordError: "يجب أن تتراوح كلمة المرور بين 8 و128 حرفًا.",
    detailsError:
      "تحقّق من الاسم (2-100 حرف) والعنوان (5-255 حرفًا).",
    codeError: "أدخل الرمز المكوّن من 6 أرقام.",
    codeInvalid: "الرمز غير صحيح أو منتهي الصلاحية.",
    exists: "يوجد حساب بهذا البريد الإلكتروني. يُرجى تسجيل الدخول.",
    genericError: "تعذّر إكمال طلبك. يُرجى المحاولة مرة أخرى.",
    google: "المتابعة باستخدام Google",
    or: "أو",
    googleNoAccount: "لا يوجد حساب بهذا البريد. يُرجى إنشاء حساب أولاً.",
    googleBlocked:
      "لا يمكن تسجيل الدخول بهذا الحساب حالياً. يُرجى التواصل مع الدعم.",
    googleFailed: "تعذّر تسجيل الدخول عبر Google. يُرجى المحاولة مرة أخرى.",
  },
} satisfies Record<Language, Record<string, string>>;

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>("en");
  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [oauthError, setOauthError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const [cooldown, setCooldown] = useState(0);

  const isArabic = language === "ar";
  const text = copy[language];
  const isLogin = mode === "login";
  const isCodeStep = !isLogin && step === "code";

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isArabic ? "rtl" : "ltr";
  }, [isArabic, language]);

  useEffect(() => {
    if (!isLogin) return;
    const urlError = new URLSearchParams(window.location.search).get("error");
    if (urlError) {
      setOauthError(urlError);
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [isLogin]);

  useEffect(() => {
    if (!sentAt) return;
    const update = () =>
      setCooldown(Math.max(0, Math.ceil((sentAt + 60_000 - Date.now()) / 1000)));
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [sentAt]);

  const googleErrorText = !oauthError
    ? ""
    : oauthError === "signup_disabled"
      ? text.googleNoAccount
      : oauthError.includes("session")
        ? text.googleBlocked
        : text.googleFailed;
  const shownError = errorMessage || googleErrorText;

  async function sendCode(targetEmail: string): Promise<boolean> {
    const result = await authClient.emailOtp.sendVerificationOtp({
      email: targetEmail,
      type: "sign-in",
    });
    if (result.error) {
      setErrorMessage(result.error.message ?? text.genericError);
      return false;
    }
    setSentAt(Date.now());
    return true;
  }

  async function handleLogin() {
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(text.invalidCredentials);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.email(parsed.data);
      if (result.error) {
        setErrorMessage(text.invalidCredentials);
        return;
      }

      const response = await fetch("/api/me", { cache: "no-store" });
      if (!response.ok) {
        setErrorMessage(text.genericError);
        return;
      }
      const currentUser = (await response.json()) as {
        user?: { role?: unknown };
      };
      const role = currentUser.user?.role;
      if (!isUserRole(role) || role !== "customer") {
        await authClient.signOut();
        setErrorMessage(text.invalidCredentials);
        return;
      }

      router.replace(dashboard_routes.customer);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDetails() {
    const credentials = loginSchema.safeParse({ email, password });
    if (!credentials.success) {
      setErrorMessage(
        passwordSchema.safeParse(password).success
          ? text.emailError
          : text.passwordError,
      );
      return;
    }
    const profile = customerSignupSchema.safeParse({ name, address });
    if (!profile.success) {
      setErrorMessage(text.detailsError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (await sendCode(credentials.data.email)) {
        setEmail(credentials.data.email);
        setCode("");
        setStep("code");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerify() {
    const codeResult = otpSchema.safeParse({ code });
    if (!codeResult.success) {
      setErrorMessage(text.codeError);
      return;
    }
    const profile = customerSignupSchema.safeParse({ name, address });
    const validPassword = passwordSchema.safeParse(password);
    if (!profile.success || !validPassword.success) {
      setErrorMessage(text.genericError);
      return;
    }

    setIsSubmitting(true);
    try {
      // Names and addresses may contain Arabic, so the headers are URL-encoded.
      const headers = new Headers({
        "content-type": "application/json",
        "x-ishtirak-customer-name": encodeURIComponent(profile.data.name),
        "x-ishtirak-customer-address": encodeURIComponent(profile.data.address),
      });
      const verification = await fetch("/api/auth/sign-in/email-otp", {
        method: "POST",
        headers,
        body: JSON.stringify({ email, otp: codeResult.data.code }),
      });
      if (!verification.ok) {
        setErrorMessage(text.codeInvalid);
        return;
      }

      const saved = await fetch("/api/customer/password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password: validPassword.data }),
      });
      if (!saved.ok) {
        await authClient.signOut();
        setErrorMessage(saved.status === 409 ? text.exists : text.genericError);
        return;
      }

      router.replace(dashboard_routes.customer);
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
      await sendCode(email);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleGoogle() {
    setErrorMessage("");
    setOauthError("");
    setIsSubmitting(true);
    try {
      const result = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/api/post-login",
        errorCallbackURL: "/login",
      });
      if (result?.error) {
        setErrorMessage(result.error.message ?? text.googleFailed);
        setIsSubmitting(false);
      }
    } catch {
      setErrorMessage(text.googleFailed);
      setIsSubmitting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setOauthError("");

    if (isLogin) return handleLogin();
    if (step === "details") return handleDetails();
    return handleVerify();
  }

  const title = isLogin
    ? text.loginTitle
    : isCodeStep
      ? text.verifyTitle
      : text.registerTitle;
  const subtitle = isLogin
    ? text.loginSubtitle
    : isCodeStep
      ? `${text.codeSent} ${email}`
      : text.registerSubtitle;
  const kicker = isLogin
    ? text.loginKicker
    : isCodeStep
      ? text.verifyKicker
      : text.registerKicker;
  const submitLabel = isLogin
    ? text.signIn
    : isCodeStep
      ? text.verify
      : text.continue;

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
      <p className="ishtirak-kicker">{kicker}</p>
      <h1 className="ishtirak-title">{title}</h1>
      <p className="ishtirak-subtitle">{subtitle}</p>

      {isLogin && (
        <div className="ishtirak-social">
          <GoogleButton
            disabled={isSubmitting}
            label={text.google}
            onClick={handleGoogle}
          />
          <div className="ishtirak-divider">
            <span>{text.or}</span>
          </div>
        </div>
      )}

      <form className="ishtirak-form" noValidate onSubmit={handleSubmit}>
        {isCodeStep ? (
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
        ) : (
          <>
            {!isLogin && (
              <>
                <label className="ishtirak-field">
                  <span className="ishtirak-label">{text.name}</span>
                  <input
                    autoComplete="name"
                    className="ishtirak-input"
                    maxLength={100}
                    onChange={(event) => setName(event.target.value)}
                    required
                    value={name}
                  />
                </label>
                <label className="ishtirak-field">
                  <span className="ishtirak-label">{text.address}</span>
                  <input
                    autoComplete="street-address"
                    className="ishtirak-input"
                    maxLength={255}
                    onChange={(event) => setAddress(event.target.value)}
                    required
                    value={address}
                  />
                </label>
              </>
            )}
            <label className="ishtirak-field">
              <span className="ishtirak-label">{text.email}</span>
              <input
                autoComplete="username"
                className="ishtirak-input"
                dir="ltr"
                name="email"
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                required
                type="email"
                value={email}
              />
            </label>
            <label className="ishtirak-field">
              <span className="ishtirak-label">{text.password}</span>
              <span className="ishtirak-input-wrap">
                <input
                  autoComplete={isLogin ? "current-password" : "new-password"}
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
          </>
        )}

        {shownError && (
          <p aria-live="polite" className="ishtirak-error" role="alert">
            {shownError}
          </p>
        )}

        <button
          className="ishtirak-button"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? text.loading : submitLabel}
        </button>
      </form>

      <div className="ishtirak-links">
        {isLogin && (
          <Link className="ishtirak-link" href="/forgot-password">
            {text.forgot}
          </Link>
        )}
        {isCodeStep ? (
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
                setStep("details");
                setCode("");
                setErrorMessage("");
              }}
              type="button"
            >
              {text.changeDetails}
            </button>
          </>
        ) : (
          <Link
            className="ishtirak-link"
            href={isLogin ? "/register" : "/login"}
          >
            {isLogin ? text.switchRegister : text.switchLogin}
          </Link>
        )}
        {isLogin && (
          <Link className="ishtirak-link-quiet" href="/staff-login">
            {text.staffLogin}
          </Link>
        )}
      </div>
    </AuthShell>
  );
}