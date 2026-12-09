/**
 * Ishtirak billing tables (TDD section 4): tariffs, meters, subscriptions,
 * meter_readings, bills, payments. NEW tables only; users / workers are not changed.
 * The real database is created by sql/ishtirak_sprint2.sql (kept in sync with this file).
 */
import { sql } from "drizzle-orm";
import {
  boolean, char, check, customType, date, index, numeric, pgEnum, pgTable,
  text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { customers } from "./customer-table";
import { users } from "./schema";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() { return "bytea"; },
});

export const meterStatus = pgEnum("meter_status", ["AWAITING_INSTALLATION", "INSTALLED", "INACTIVE"]);
export const subscriptionStatus = pgEnum("subscription_status", ["ACTIVE", "ENDED"]);
export const readingStatus = pgEnum("reading_status", ["ACCEPTED", "FLAGGED", "APPROVED", "REJECTED"]);
export const billStatus = pgEnum("bill_status", ["UNPAID", "PAID"]);
export const paymentMethod = pgEnum("payment_method", ["CASH"]);

/* tariffs: an edit never updates a row; it closes it and inserts a new one */
export const tariffs = pgTable("tariffs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tariffName: text("tariff_name").notNull(),
  pricePerKwh: numeric("price_per_kwh", { precision: 10, scale: 4 }).notNull(),
  fixedFee: numeric("fixed_fee", { precision: 10, scale: 2 }).notNull(),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  description: text("description"),
  createdBy: uuid("created_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("tariffs_price_positive", sql`${t.pricePerKwh} > 0`),
  check("tariffs_fee_nonneg", sql`${t.fixedFee} >= 0`),
  check("tariffs_dates_ok", sql`${t.effectiveTo} IS NULL OR ${t.effectiveTo} >= ${t.effectiveFrom}`),
  // At most ONE current tariff (a plain unique index on effective_to would not work: NULLs are distinct).
  uniqueIndex("tariffs_one_current").on(sql`(true)`).where(sql`${t.effectiveTo} IS NULL`),
  index("tariffs_effective_from_idx").on(t.effectiveFrom),
]);

export const meters = pgTable("meters", {
  id: uuid("id").primaryKey().defaultRandom(),
  customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "restrict" }),
  meterNumber: text("meter_number").unique(),
  meterType: text("meter_type"),
  meterStatus: meterStatus("meter_status").notNull().default("AWAITING_INSTALLATION"),
  installationDate: date("installation_date"),
  baselineReading: numeric("baseline_reading", { precision: 12, scale: 2 }),
  installedBy: uuid("installed_by").references(() => users.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("meters_baseline_nonneg", sql`${t.baselineReading} IS NULL OR ${t.baselineReading} >= 0`),
  check("meters_installed_complete", sql`${t.meterStatus} <> 'INSTALLED' OR (${t.meterNumber} IS NOT NULL AND ${t.baselineReading} IS NOT NULL AND ${t.installationDate} IS NOT NULL AND ${t.installedBy} IS NOT NULL)`),
  index("meters_status_idx").on(t.meterStatus),
  index("meters_customer_idx").on(t.customerId),
]);

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  meterId: uuid("meter_id").notNull().references(() => meters.id, { onDelete: "restrict" }),
  tariffId: uuid("tariff_id").notNull().references(() => tariffs.id, { onDelete: "restrict" }),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  subscriptionStatus: subscriptionStatus("subscription_status").notNull().default("ACTIVE"),
}, (t) => [
  check("subs_dates_ok", sql`${t.endDate} IS NULL OR ${t.endDate} >= ${t.startDate}`),
  uniqueIndex("subs_one_active_per_meter").on(t.meterId).where(sql`${t.subscriptionStatus} = 'ACTIVE'`),
  index("subs_tariff_idx").on(t.tariffId),
]);

/* meter_readings. Deviation from TDD: the baseline row written at installation has no photo
   (is_baseline = true), so bills.previous_reading_id can always point to a real reading row. */
export const meterReadings = pgTable("meter_readings", {
  id: uuid("id").primaryKey().defaultRandom(),
  meterId: uuid("meter_id").notNull().references(() => meters.id, { onDelete: "restrict" }),
  readingValue: numeric("reading_value", { precision: 12, scale: 2 }).notNull(),
  readingDate: date("reading_date").notNull(),
  photoData: bytea("photo_data"),
  photoMime: text("photo_mime"),
  isBaseline: boolean("is_baseline").notNull().default(false),
  status: readingStatus("status").notNull(),
  submittedBy: uuid("submitted_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  reviewedBy: uuid("reviewed_by").references(() => users.id, { onDelete: "restrict" }),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  reviewReason: text("review_reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("readings_value_nonneg", sql`${t.readingValue} >= 0`),
  check("readings_photo_required", sql`${t.isBaseline} OR (${t.photoData} IS NOT NULL AND ${t.photoMime} IS NOT NULL)`),
  check("readings_photo_size", sql`${t.photoData} IS NULL OR octet_length(${t.photoData}) <= 5242880`),
  check("readings_photo_mime", sql`${t.photoMime} IS NULL OR ${t.photoMime} IN ('image/jpeg','image/png')`),
  check("readings_review_all_or_none", sql`(${t.reviewedBy} IS NULL AND ${t.reviewedAt} IS NULL AND ${t.reviewReason} IS NULL) OR (${t.reviewedBy} IS NOT NULL AND ${t.reviewedAt} IS NOT NULL AND ${t.reviewReason} IS NOT NULL)`),
  uniqueIndex("readings_one_per_day").on(t.meterId, t.readingDate).where(sql`${t.status} <> 'REJECTED'`),
  uniqueIndex("readings_one_baseline").on(t.meterId).where(sql`${t.isBaseline}`),
  index("readings_meter_date_idx").on(t.meterId, t.readingDate),
]);

export const bills = pgTable("bills", {
  id: uuid("id").primaryKey().defaultRandom(),
  subscriptionId: uuid("subscription_id").notNull().references(() => subscriptions.id, { onDelete: "restrict" }),
  billingPeriod: char("billing_period", { length: 7 }).notNull(),
  currentReadingId: uuid("current_reading_id").notNull().unique().references(() => meterReadings.id, { onDelete: "restrict" }),
  previousReadingId: uuid("previous_reading_id").notNull().references(() => meterReadings.id, { onDelete: "restrict" }),
  consumptionKwh: numeric("consumption_kwh", { precision: 12, scale: 2 }).notNull(),
  pricePerKwhSnapshot: numeric("price_per_kwh_snapshot", { precision: 10, scale: 4 }).notNull(),
  fixedFeeSnapshot: numeric("fixed_fee_snapshot", { precision: 10, scale: 2 }).notNull(),
  amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
  issueDate: date("issue_date").notNull(),
  dueDate: date("due_date").notNull(),
  billStatus: billStatus("bill_status").notNull().default("UNPAID"),
}, (t) => [
  check("bills_period_format", sql`${t.billingPeriod} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  check("bills_consumption_nonneg", sql`${t.consumptionKwh} >= 0`),
  check("bills_amount_matches", sql`${t.amount} = ROUND(${t.consumptionKwh} * ${t.pricePerKwhSnapshot} + ${t.fixedFeeSnapshot}, 2)`),
  uniqueIndex("bills_one_per_period").on(t.subscriptionId, t.billingPeriod),
  index("bills_status_idx").on(t.billStatus),
  index("bills_subscription_idx").on(t.subscriptionId),
]);

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  billId: uuid("bill_id").notNull().references(() => bills.id, { onDelete: "restrict" }),
  amountPaid: numeric("amount_paid", { precision: 10, scale: 2 }).notNull(),
  paymentDate: timestamp("payment_date", { withTimezone: true }).notNull().defaultNow(),
  paymentMethod: paymentMethod("payment_method").notNull().default("CASH"),
  recordedBy: uuid("recorded_by").notNull().references(() => users.id, { onDelete: "restrict" }),
  voidedAt: timestamp("voided_at", { withTimezone: true }),
  voidedBy: uuid("voided_by").references(() => users.id, { onDelete: "restrict" }),
  voidReason: text("void_reason"),
}, (t) => [
  check("payments_amount_positive", sql`${t.amountPaid} > 0`),
  check("payments_void_all_or_none", sql`(${t.voidedAt} IS NULL AND ${t.voidedBy} IS NULL AND ${t.voidReason} IS NULL) OR (${t.voidedAt} IS NOT NULL AND ${t.voidedBy} IS NOT NULL AND ${t.voidReason} IS NOT NULL)`),
  uniqueIndex("payments_one_active_per_bill").on(t.billId).where(sql`${t.voidedAt} IS NULL`),
  index("payments_recorded_by_idx").on(t.recordedBy),
]);
