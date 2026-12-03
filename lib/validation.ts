import { z } from "zod";
import { normalizeCustomerIdentifier } from "./customer-identifier.ts";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

const emptyToUndef = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;
const emptyToNull = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? null : v;

export const uuidSchema = z.string().uuid();

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

// Validate the user's full name
export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(40, "Use at most 40 characters."),
});

// Validate email or Lebanese phone number
const identifierSchema = z
  .string()
  .trim()
  .min(1, "Email or phone number is required.")
  .refine(
    (value) => normalizeCustomerIdentifier(value) !== null,
    "Enter a valid email or Lebanese phone number.",
  );

// Validate password
export const passwordSchema = z
  .string()
  .min(8, "Password must contain at least 8 characters.")
  .max(128, "Password must contain at most 128 characters.");

// Staff password login validation
export const loginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: passwordSchema,
});

// Customer registration starts with an email or Lebanese phone OTP.
export const registerSchema = z.object({
  identifier: identifierSchema,
});

export const customerSignupSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    address: z.string().trim().min(5).max(255),
  })
  .strict();

export const staffCreationSchema = z
  .object({
    name: profileSchema.shape.name,
    email: z.email().trim().toLowerCase(),
    password: passwordSchema,
  })
  .strict();

export const workerCreationSchema = z
  .object({
    name: profileSchema.shape.name,
    email: z
      .email()
      .trim()
      .toLowerCase()
      .refine((email) => email.endsWith("@ishtirak.com"), {
        message: "Use a company email ending in @ishtirak.com.",
      }),
  })
  .strict();

export const workerPasswordSetupSchema = z
  .object({
    token: z.string().min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict();

export const staffInvitationSchema = z
  .object({
    userId: z.uuid(),
  })
  .strict();

// SMS verification code validation
export const otpSchema = z.object({
  code: z
    .string()
    .length(6, "Verification code must contain 6 digits.")
    .regex(/^[0-9]{6}$/, "Verification code must contain only numbers."),
});

/* ------------------------------------------------------------------ */
/* Admin (workers management, profile)                                 */
/* ------------------------------------------------------------------ */

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ""))
  .pipe(z.string().regex(/^\+?[0-9]{7,15}$/, "INVALID_PHONE"));

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email("INVALID_EMAIL"));

// Named differently from the auth passwordSchema to avoid a clash (error codes kept for the admin UI).
export const adminPasswordSchema = z
  .string()
  .min(8, "PASSWORD_SHORT")
  .max(72, "PASSWORD_LONG");

const text100 = z.string().trim().min(1).max(100, "TOO_LONG");
const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "INVALID_DATE")
  .refine((v) => !Number.isNaN(Date.parse(v)), "INVALID_DATE");

export const workerCreateSchema = z.object({
  fullName: z.string().trim().min(1, "REQUIRED").max(100, "TOO_LONG"),
  phone: phoneSchema,
  email: z.preprocess(emptyToUndef, emailSchema.optional()),
  password: adminPasswordSchema,
  jobTitle: z.preprocess(emptyToUndef, text100.optional()),
  hireDate: z.preprocess(emptyToUndef, dateSchema.optional()),
});

// null clears an optional field; password is only changed when provided.
export const workerUpdateSchema = z.object({
  fullName: z.string().trim().min(1, "REQUIRED").max(100, "TOO_LONG").optional(),
  phone: phoneSchema.optional(),
  email: z.preprocess(emptyToNull, emailSchema.nullable().optional()),
  password: z.preprocess(emptyToUndef, adminPasswordSchema.optional()),
  jobTitle: z.preprocess(emptyToNull, text100.nullable().optional()),
  hireDate: z.preprocess(emptyToNull, dateSchema.nullable().optional()),
  accountStatus: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
});

export const workerListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export const profileUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2, "REQUIRED").max(100, "TOO_LONG").optional(),
    email: emailSchema.optional(),
    phone: phoneSchema.optional(),
    currentPassword: z.string().min(1, "REQUIRED").optional(),
    newPassword: adminPasswordSchema.optional(),
  })
  .refine((v) => !v.newPassword || !!v.currentPassword, {
    path: ["currentPassword"],
    message: "REQUIRED",
  });
/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type OtpInput = z.infer<typeof otpSchema>;
export type StaffCreationInput = z.infer<typeof staffCreationSchema>;
export type WorkerCreationInput = z.infer<typeof workerCreationSchema>;
export type StaffInvitationInput = z.infer<typeof staffInvitationSchema>;