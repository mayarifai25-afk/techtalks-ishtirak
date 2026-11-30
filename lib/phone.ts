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
    `https://graph.facebook.com/v27.0/${encodeURIComponent(phoneId)}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: phoneNumber.replace(/\D/g, ""),
        type: "template",
        template: {
          name: "otp_code",
          language: { code: "en_US" },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: code }],
            },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [{ type: "text", text: code }],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(10_000),
    },
  );

  if (!response.ok) {
    throw new Error(
      `WhatsApp could not send the verification OTP (HTTP ${response.status}).`,
    );
  }
}
