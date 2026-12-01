"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import AuthShell from "@/components/auth-shell";
import { authClient } from "@/lib/auth-client";
import { normalizeCustomerIdentifier } from "@/lib/customer-identifier";
import { customerSignupSchema } from "@/lib/validation";

type AuthMode = "login" | "register";
type Language = "en" | "ar";

const copy = {
  en: {
    brand: "Ishtirak",
    kicker: "Secure sign in",
    loginTitle: "Welcome back",
    registerTitle: "Create your account",
    loginSubtitle: "Sign in to manage your electricity subscription.",
    registerSubtitle: "Get started with smarter electricity management.",
    name: "Full name",
    address: "Service address",
    identifier: "Email address or Lebanese mobile number",
    sendCode: "Send verification code",
    loading: "Please wait...",
    back: "Back to home",
    switchLogin: "Already have an account? Login",
    switchRegister: "New to Ishtirak? Create an account",
    staffLogin: "Staff login",
    genericError: "We couldn't complete your request. Please try again.",
    accountExists:
      "An account with these details already exists. Please log in.",
    accountNotFound: "No account found. Please create one first.",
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
  },
  ar: {
    brand: "اشتراك",
    kicker: "تسجيل دخول آمن",
    loginTitle: "مرحبًا بعودتك",
    registerTitle: "أنشئ حسابك",
    loginSubtitle: "سجّل الدخول لإدارة اشتراك الكهرباء.",
    registerSubtitle: "ابدأ بإدارة أذكى للكهرباء.",
    name: "الاسم الكامل",
    address: "عنوان الخدمة",
    identifier: "البريد الإلكتروني أو رقم الهاتف اللبناني",
    sendCode: "إرسال رمز التحقق",
    loading: "يرجى الانتظار...",
    back: "العودة إلى الرئيسية",
    switchLogin: "لديك حساب؟ سجّل الدخول",
    switchRegister: "جديد في اشتراك؟ أنشئ حسابًا",
    staffLogin: "تسجيل دخول الموظفين",
    genericError: "تعذّر إكمال طلبك. يُرجى المحاولة مرة أخرى.",
    accountExists: "يوجد حساب بهذه البيانات مسبقًا. يُرجى تسجيل الدخول.",
    accountNotFound: "لا يوجد حساب بهذه البيانات. يُرجى إنشاء حساب أولًا.",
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
  },
} satisfies Record<Language, Record<string, string>>;

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>("en");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const isArabic = language === "ar";
  const text = copy[language];
  const isLogin = mode === "login";
  const isPhoneLogin = !identifier.includes("@");

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = isArabic ? "rtl" : "ltr";
  }, [isArabic, language]);

  function handleIdentifierChange(event: ChangeEvent<HTMLInputElement>) {
    setIdentifier(event.target.value);
    setStatusMessage("");
    setErrorMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    const customerIdentifier = normalizeCustomerIdentifier(identifier);
    if (!customerIdentifier) {
      setErrorMessage(text.genericError);
      return;
    }

    const profile = isLogin
      ? null
      : customerSignupSchema.safeParse({ name, address });
    if (profile && !profile.success) {
      setErrorMessage(text.genericError);
      return;
    }

    setIsSubmitting(true);
    try {
      const method = customerIdentifier.kind;
      // Tell the server whether this is a register or a login attempt.
      const fetchOptions = { headers: { "x-ishtirak-intent": mode } };
      const result = customerIdentifier.kind === "email"
        ? await authClient.emailOtp.sendVerificationOtp({
            email: customerIdentifier.value,
            type: "sign-in",
            fetchOptions,
          })
        : await authClient.phoneNumber.sendOtp({
            phoneNumber: customerIdentifier.value,
            fetchOptions,
          });

      if (result.error) {
        const code = result.error.code;
        setErrorMessage(
          code === "ACCOUNT_EXISTS"
            ? text.accountExists
            : code === "ACCOUNT_NOT_FOUND"
              ? text.accountNotFound
              : (result.error.message ?? text.genericError),
        );
        return;
      }

      sessionStorage.setItem(
        "ishtirak:pending-otp",
        JSON.stringify({
          method,
          identifier: customerIdentifier.value,
          name: profile?.success ? profile.data.name : undefined,
          address: profile?.success ? profile.data.address : undefined,
        }),
      );
      sessionStorage.setItem(
        "ishtirak:pending-otp-sent-at",
        Date.now().toString(),
      );
      router.push("/verify-otp");
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : text.genericError,
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeLanguage(nextLanguage: Language) {
    setLanguage(nextLanguage);
  }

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
      }
      headline={text.headline}
      highlight={text.highlight}
    >
      <p className="ishtirak-kicker">{text.kicker}</p>
      <h1 className="ishtirak-title">
        {isLogin ? text.loginTitle : text.registerTitle}
      </h1>
      <p className="ishtirak-subtitle">
        {isLogin ? text.loginSubtitle : text.registerSubtitle}
      </p>

      <form className="ishtirak-form" noValidate onSubmit={handleSubmit}>
        {!isLogin && (
          <>
            <label className="ishtirak-field">
              <span className="ishtirak-label">{text.name}</span>
              <input
                autoComplete="name"
                className="ishtirak-input"
                maxLength={100}
                minLength={2}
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
                minLength={5}
                onChange={(event) => setAddress(event.target.value)}
                required
                value={address}
              />
            </label>
          </>
        )}

        <label className="ishtirak-field">
          <span className="ishtirak-label">{text.identifier}</span>
          <input
            autoComplete={isPhoneLogin ? "tel" : "username"}
            className="ishtirak-input"
            dir="ltr"
            name="identifier"
            onChange={handleIdentifierChange}
            placeholder="+961 or email"
            required
            type={isPhoneLogin ? "tel" : "email"}
            value={identifier}
          />
        </label>

        {errorMessage && (
          <p aria-live="polite" className="ishtirak-error" role="alert">
            {errorMessage}
          </p>
        )}
        {statusMessage && (
          <p aria-live="polite" className="ishtirak-status">
            {statusMessage}
          </p>
        )}

        <button
          className="ishtirak-button"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? text.loading : text.sendCode}
        </button>
      </form>

      <div className="ishtirak-links">
        <Link
          className="ishtirak-link"
          href={isLogin ? "/register" : "/login"}
        >
          {isLogin ? text.switchRegister : text.switchLogin}
        </Link>
        {isLogin && (
          <Link className="ishtirak-link-quiet" href="/staff-login">
            {text.staffLogin}
          </Link>
        )}
      </div>
    </AuthShell>
  );
}