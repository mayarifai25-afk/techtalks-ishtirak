"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { normalizeCustomerIdentifier } from "@/lib/customer-identifier";
import { customerSignupSchema } from "@/lib/validation";

type AuthMode = "login" | "register";
type Language = "en" | "ar";

const copy = {
  en: {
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
    language: "Select language",
  },
  ar: {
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
    language: "اختر اللغة",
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
      const result = customerIdentifier.kind === "email"
        ? await authClient.emailOtp.sendVerificationOtp({
            email: customerIdentifier.value,
            type: "sign-in",
          })
        : await authClient.phoneNumber.sendOtp({
            phoneNumber: customerIdentifier.value,
          });

      if (result.error) {
        setErrorMessage(result.error.message ?? text.genericError);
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
    <main
      className={`ishtirak-page relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10 text-[#0e1e40] ${
        isArabic ? "ishtirak-arabic" : ""
      }`}
      dir={isArabic ? "rtl" : "ltr"}
    >
      <div aria-hidden="true" className="ishtirak-background" />
      <section className="relative z-10 w-full max-w-md rounded-2xl border border-white/90 bg-white/[0.84] p-6 shadow-[0_10px_30px_-5px_rgba(0,36,100,0.12)] backdrop-blur-xl sm:p-8">
        <div className="mb-7 flex items-center justify-between gap-4">
          <Link
            className="flex items-center gap-2 font-bold tracking-tight"
            href="/"
          >
            <svg aria-hidden="true" className="h-9 w-9" viewBox="0 0 48 48">
              <path
                d="M7 23.5 24 8.5l11.5 10.1V12H40v10.5l1 1M10 24v17h28V24"
                fill="none"
                stroke="#0e1e40"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="4.5"
              />
              <path
                d="m22 17-7.5 11.5H23L21 39l9.5-12.5h-8l2-9.5H22Z"
                fill="#ffaa00"
              />
            </svg>
            {isArabic ? "اشتراك" : "Ishtirak"}
          </Link>
          <div
            aria-label={text.language}
            className="flex items-center rounded-full border border-white/80 bg-white/70 p-1"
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

        <h1 className="text-2xl font-bold tracking-tight">
          {isLogin ? text.loginTitle : text.registerTitle}
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          {isLogin ? text.loginSubtitle : text.registerSubtitle}
        </p>

        <form className="mt-7 space-y-4" noValidate onSubmit={handleSubmit}>
          {!isLogin && (
            <>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>{text.name}</span>
                <input
                  autoComplete="name"
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  minLength={2}
                  required
                  value={name}
                />
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                <span>{text.address}</span>
                <input
                  autoComplete="street-address"
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
                  maxLength={255}
                  minLength={5}
                  onChange={(event) => setAddress(event.target.value)}
                  required
                  value={address}
                />
              </label>
            </>
          )}
          <label className="block space-y-1.5 text-sm font-medium">
            <span>{text.identifier}</span>
            <input
              autoComplete={isPhoneLogin ? "tel" : "username"}
              className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 outline-none focus:border-[#0051d5] focus:ring-2 focus:ring-blue-100"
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
            <p aria-live="polite" className="text-sm text-red-700" role="alert">
              {errorMessage}
            </p>
          )}
          {statusMessage && (
            <p aria-live="polite" className="text-sm text-emerald-800">
              {statusMessage}
            </p>
          )}

          <button
            className="min-h-11 w-full rounded-full bg-[#0051d5] px-5 text-sm font-bold text-white hover:bg-[#0044b5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0051d5] disabled:cursor-wait disabled:opacity-70"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? text.loading : text.sendCode}
          </button>
        </form>

        <Link
          className="mt-5 block text-center text-sm font-medium text-[#0051d5] hover:underline"
          href={isLogin ? "/register" : "/login"}
        >
          {isLogin ? text.switchRegister : text.switchLogin}
        </Link>
        {isLogin && (
          <Link
            className="mt-3 block text-center text-sm font-medium text-[#0051d5] hover:underline"
            href="/staff-login"
          >
            {text.staffLogin}
          </Link>
        )}
        <Link
          className="mt-5 block text-center text-sm text-slate-600 hover:text-[#0051d5]"
          href="/"
        >
          {text.back}
        </Link>
      </section>
    </main>
  );
}
