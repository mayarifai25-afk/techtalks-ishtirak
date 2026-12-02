import "server-only";
import nodemailer from "nodemailer";

function getTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  const port = Number(SMTP_PORT ?? 465);
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

async function sendMail(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const transport = getTransport();
  const from = process.env.SMTP_FROM ?? process.env.SMTP_USER;
  if (!transport || !from) {
    throw new Error("Email is not configured. Set the SMTP_* variables.");
  }
  await transport.sendMail({ from, ...opts });
}

export function isPasswordEmailConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
  );
}

export async function sendVerificationOtpEmail(
  email: string,
  otp: string,
  type: "sign-in" | "email-verification" | "forget-password" | "change-email",
): Promise<void> {
  if (process.env.NODE_ENV === "development") {
    console.info(`[auth] Email OTP for ${email}: ${otp}`);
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

  await sendMail({
    to: email,
    subject,
    text: `Your Ishtirak verification code is ${otp}.\n\nUse this code to ${purpose}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;color:#0e1e40"><h2 style="margin-bottom:16px">${subject}</h2><p>Use this verification code to ${purpose}:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;background:#f1f5f9;border-radius:12px;padding:20px;text-align:center">${otp}</div><p style="margin-top:16px;color:#475569">This code expires in 10 minutes.</p><p style="color:#64748b;font-size:13px">If you did not request this code, you can ignore this email.</p></div>`,
  });
}

export async function sendPasswordEmail(
  email: string,
  url: string,
  isStaffInvitation: boolean,
): Promise<void> {
  const subject = isStaffInvitation
    ? "Set up your Ishtirak staff account"
    : "Reset your Ishtirak password";
  const instruction = isStaffInvitation
    ? "Use this secure link to set your Ishtirak staff password:"
    : "Use this link to reset your Ishtirak password:";

  await sendMail({
    to: email,
    subject,
    text: `${instruction}\n\n${url}\n\nIf you did not request this, you can ignore this email.`,
  });
}