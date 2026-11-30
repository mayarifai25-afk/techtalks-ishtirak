import { z } from "zod";
import { normalizeCustomerIdentifier } from "./customer-identifier.ts";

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

export const customerSignupSchema = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5).max(255),
}).strict();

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

// TypeScript types inferred from Zod
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
export type OtpInput = z.infer<typeof otpSchema>;
export type StaffCreationInput = z.infer<typeof staffCreationSchema>;
export type WorkerCreationInput = z.infer<typeof workerCreationSchema>;
export type StaffInvitationInput = z.infer<typeof staffInvitationSchema>;
