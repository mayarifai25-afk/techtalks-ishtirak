import "server-only";

export function isPasswordEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL);
}

export async function sendVerificationOtpEmail(
  email: string,
  otp: string,
  type: "sign-in" | "email-verification" | "forget-password" | "change-email",
): Promise<void> {
  if (process.env.NODE_ENV === "development") {
    console.info(`[auth] Email OTP for ${email}: ${otp}`);
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey || !from) {
    if (process.env.NODE_ENV === "development") return;
    throw new Error(
      "Email OTP is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL.",
    );
  }

  const subject =
    type === "email-verification"
      ? "Verify your Ishtirak email"
      : type === "forget-password"
        ? "Reset your Ishtirak password"
        : type === "change-email"
          ? "Confirm your new Ishtirak email"
          : "Sign in to Ishtirak";
  const purpose =
    type === "email-verification"
      ? "verify your email address"
      : type === "forget-password"
        ? "reset your password"
        : type === "change-email"
          ? "confirm your email change"
          : "sign in";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      text: `Your Ishtirak verification code is ${otp}.\n\nUse this code to ${purpose}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#0e1e40"><h2 style="margin-bottom:16px">${subject}</h2><p>Use this verification code to ${purpose}:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;background:#f1f5f9;border-radius:12px;padding:20px;text-align:center">${otp}</div><p style="margin-top:16px;color:#475569">This code expires in 10 minutes.</p><p style="color:#64748b;font-size:13px">If you did not request this code, you can ignore this email.</p></div>`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(
      `Resend could not send the verification OTP (HTTP ${response.status}).`,
    );
  }
}

export async function sendPasswordEmail(
  email: string,
  url: string,
  isStaffInvitation: boolean,
): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;

  if (!apiKey || !from) {
    throw new Error(
      "Password email is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL.",
    );
  }

  const subject = isStaffInvitation
    ? "Set up your Ishtirak staff account"
    : "Reset your Ishtirak password";
  const instruction = isStaffInvitation
    ? "Use this secure link to set your Ishtirak staff password:"
    : "Use this link to reset your Ishtirak password:";

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject,
      text: `${instruction}\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(
      `Resend could not send the password email (HTTP ${response.status}).`,
    );
  }
}
