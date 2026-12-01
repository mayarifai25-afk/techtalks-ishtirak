import { z } from "zod";

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export const phoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-()]/g, ""))
  .pipe(z.string().regex(/^\+?[0-9]{7,15}$/, "INVALID_PHONE"));

const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("INVALID_EMAIL"));
export const passwordSchema = z.string().min(8, "PASSWORD_SHORT").max(72, "PASSWORD_LONG");
const text100 = z.string().trim().min(1).max(100, "TOO_LONG");
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "INVALID_DATE").refine((v) => !Number.isNaN(Date.parse(v)), "INVALID_DATE");

export const workerCreateSchema = z.object({
  fullName: z.string().trim().min(1, "REQUIRED").max(100, "TOO_LONG"),
  phone: phoneSchema,
  email: z.preprocess(emptyToUndef, emailSchema.optional()),
  password: passwordSchema,
  area: z.preprocess(emptyToUndef, text100.optional()),
  jobTitle: z.preprocess(emptyToUndef, text100.optional()),
  hireDate: z.preprocess(emptyToUndef, dateSchema.optional()),
});

// null clears an optional field; password is only changed when provided.
export const workerUpdateSchema = z.object({
  fullName: z.string().trim().min(1, "REQUIRED").max(100, "TOO_LONG").optional(),
  phone: phoneSchema.optional(),
  email: z.preprocess(emptyToNull, emailSchema.nullable().optional()),
  password: z.preprocess(emptyToUndef, passwordSchema.optional()),
  area: z.preprocess(emptyToNull, text100.nullable().optional()),
  jobTitle: z.preprocess(emptyToNull, text100.nullable().optional()),
  hireDate: z.preprocess(emptyToNull, dateSchema.nullable().optional()),
  accountStatus: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
});

export const workerListQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
  area: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export const profileUpdateSchema = z.object({
  email: emailSchema.optional(),
  phone: phoneSchema.optional(),
  currentPassword: z.string().min(1, "REQUIRED").optional(),
  newPassword: passwordSchema.optional(),
}).refine((v) => !v.newPassword || !!v.currentPassword, { path: ["currentPassword"], message: "REQUIRED" });

export const uuidSchema = z.string().uuid();
