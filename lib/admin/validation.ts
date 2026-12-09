import { z } from "zod";
import { phoneSchema } from "@/lib/validation";
import { isIsoDate, todayBeirut } from "./util";

const emptyToUndef = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export const idSchema = z.uuid("INVALID_ID");

/** Decimal as a string with at most `scale` decimals and `maxInt` integer digits. */
const decimal = (scale: number, maxInt: number, code: string, positive: boolean) =>
  z
    .union([z.string(), z.number()], code)
    .transform((v) => String(v).trim())
    .pipe(
      z
        .string(code)
        .regex(new RegExp(`^\\d{1,${maxInt}}(\\.\\d{1,${scale}})?$`), code)
        .refine((v) => !positive || /[1-9]/.test(v), code),
    );

export const isoDate = (code = "INVALID_DATE") => z.string(code).refine(isIsoDate, code);

/* ---------------- customers ---------------- */
const name = z.string("REQUIRED").trim().min(1, "REQUIRED").max(100, "TOO_LONG");
const address = z.string("REQUIRED").trim().min(1, "REQUIRED").max(255, "TOO_LONG");
const area = z.string().trim().max(100, "TOO_LONG");

export const customerCreateSchema = z.object({
  fullName: name,
  phone: phoneSchema,
  address,
  area: z.preprocess(emptyToUndef, area.optional()),
});

export const customerUpdateSchema = z.object({
  fullName: name.optional(),
  phone: phoneSchema.optional(),
  address: address.optional(),
  area: z.preprocess(emptyToNull, area.nullable().optional()),
  customerStatus: z.enum(["ACTIVE", "DEACTIVATED"], "INVALID").optional(),
});

const page = z.coerce.number().int().min(1).default(1);
const pageSize = z.coerce.number().int().min(1).max(50).default(10);
const search = z.string().trim().max(100).optional();

export const customerListQuery = z.object({
  search,
  status: z.enum(["ACTIVE", "DEACTIVATED"]).optional(),
  area: z.string().trim().max(100).optional(),
  page,
  pageSize,
});

/* ---------------- meters ---------------- */
const meterNumber = z.string("REQUIRED").trim().min(1, "REQUIRED").max(40, "TOO_LONG");
export const installSchema = z.object({
  meterNumber,
  baselineReading: decimal(2, 10, "INVALID_READING", false),
  installationDate: isoDate().refine((v) => v <= todayBeirut(), "FUTURE_DATE"),
});

export const meterCreateSchema = z.object({
  customerId: idSchema,
  meterType: z.preprocess(emptyToUndef, z.string().trim().max(50, "TOO_LONG").optional()),
  install: installSchema.optional(),
});

export const meterUpdateSchema = z.object({
  customerId: idSchema.optional(),
  meterType: z.preprocess(emptyToNull, z.string().trim().max(50, "TOO_LONG").nullable().optional()),
  action: z.enum(["INSTALL", "DEACTIVATE", "REACTIVATE"], "INVALID").optional(),
  install: installSchema.optional(),
});

export const meterListQuery = z.object({
  search,
  status: z.enum(["AWAITING_INSTALLATION", "INSTALLED", "INACTIVE"]).optional(),
  page,
  pageSize,
});

/* ---------------- tariffs & subscriptions ---------------- */
export const tariffCreateSchema = z.object({
  tariffName: z.preprocess(emptyToUndef, z.string().trim().min(1, "REQUIRED").max(100, "TOO_LONG").default("Standard")),
  pricePerKwh: decimal(4, 6, "INVALID_PRICE", true),
  fixedFee: decimal(2, 8, "INVALID_FEE", false),
  description: z.preprocess(emptyToUndef, z.string().trim().max(255, "TOO_LONG").optional()),
});

export const subscriptionListQuery = z.object({
  search,
  status: z.enum(["ACTIVE", "ENDED"]).optional(),
  page,
  pageSize,
});
export const subscriptionStartSchema = z.object({ meterId: idSchema });

/* ---------------- reports ---------------- */
export const reportQuery = z.object({
  from: z.preprocess(emptyToUndef, isoDate("INVALID_RANGE").optional()),
  to: z.preprocess(emptyToUndef, isoDate("INVALID_RANGE").optional()),
});
