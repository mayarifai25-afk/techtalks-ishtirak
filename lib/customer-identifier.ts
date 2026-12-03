import { z } from "zod";

const lebaneseMobileNumber = /^(?:3\d{6}|(?:70|71|76|78|79|81)\d{6})$/;
const emailSchema = z.email();

export type CustomerIdentifier =
  | { kind: "email"; value: string }
  | { kind: "phone"; value: string };

export function normalizeLebanesePhoneNumber(value: string): string | null {
  if (!/^[+\d\s().-]+$/.test(value.trim())) return null;

  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00961")) {
    digits = digits.slice(5);
  } else if (digits.startsWith("961")) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  return lebaneseMobileNumber.test(digits) ? `+961${digits}` : null;
}

export function isLebanesePhoneNumber(value: string): boolean {
  return normalizeLebanesePhoneNumber(value) === value;
}

export function looksLikePhoneNumber(value: string): boolean {
  return /^\+?[\d\s().-]+$/.test(value.trim()) && /\d/.test(value);
}

export function normalizeCustomerIdentifier(
  input: unknown,
): CustomerIdentifier | null {
  if (typeof input !== "string") return null;

  const value = input.trim();
  if (!value) return null;

  const phoneNumber = normalizeLebanesePhoneNumber(value);
  if (phoneNumber) return { kind: "phone", value: phoneNumber };

  const email = value.toLowerCase();
  if (emailSchema.safeParse(email).success) return { kind: "email", value: email };

  return null;
}

export function normalizeCustomerOtpIdentifier(
  body: Record<string, unknown>,
  kind: CustomerIdentifier["kind"],
): string | null {
  const field = kind === "email" ? "email" : "phoneNumber";
  const identifier = normalizeCustomerIdentifier(body[field]);
  if (!identifier || identifier.kind !== kind) return null;

  body[field] = identifier.value;
  return identifier.value;
}
