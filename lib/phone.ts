import "server-only";

import {
  isLebanesePhoneNumber,
  normalizeLebanesePhoneNumber,
  looksLikePhoneNumber,
} from "@/lib/phone-number";

export {
  isLebanesePhoneNumber,
  normalizeLebanesePhoneNumber,
  looksLikePhoneNumber,
};

export async function sendPhoneVerificationOtp(
  phoneNumber: string,
  code: string,
): Promise<void> {
  if (process.env.NODE_ENV === "development") {
    console.info(`[auth] WhatsApp OTP for ${phoneNumber}: ${code}`);
  }

  const phoneId = process.env.WA_PHONE_ID;
  const token = process.env.WA_TOKEN;
  if (!phoneId || !token) {
    if (process.env.NODE_ENV === "development") return;
    throw new Error("WhatsApp OTP is not configured.");
  }

  const response = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneId)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phoneNumber.replace(/\D/g, ""),
        type: "template",
        template: {
          name: "hello_world",
          language: { code: "en_US" },
        },
      }),
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    const details = await response.text().catch(() => "");
    throw new Error(
      `WhatsApp could not send the verification OTP (HTTP ${response.status}). ${details}`,
    );
  }
}