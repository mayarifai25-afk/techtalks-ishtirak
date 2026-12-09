import {
  pgTable,
  uuid,
  numeric,
  date,
  text,
  timestamp,
  pgEnum,
  index,
  check,
  customType,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";
import { meters } from "./meter-table";
import { users } from "./schema";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const meterReadingStatusEnum = pgEnum("meter_reading_status", [
  "ACCEPTED",
  "FLAGGED",
  "APPROVED",
  "REJECTED",
]);

export const meterReadings = pgTable(
  "meter_readings",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    meterId: uuid("meter_id")
      .notNull()
      .references(() => meters.id, {
        onDelete: "restrict",
      }),

    readingValue: numeric("reading_value", {
      precision: 12,
      scale: 2,
    }).notNull(),

    readingDate: date("reading_date").notNull(),

    photoData: bytea("photo_data").notNull(),

    photoMime: text("photo_mime").notNull(),

    status: meterReadingStatusEnum("status")
      .notNull()
      .default("ACCEPTED"),

    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),

    reviewedAt: timestamp("reviewed_at"),

    reviewReason: text("review_reason"),

    createdAt: timestamp("created_at")
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("meter_readings_meter_id_idx").on(table.meterId),
    index("meter_readings_submitted_by_idx").on(table.submittedBy),
    index("meter_readings_status_idx").on(table.status),

    check(
      "meter_readings_reading_value_non_negative_check",
      sql`${table.readingValue} >= 0`
    ),

    check(
      "meter_readings_photo_size_check",
      sql`octet_length(${table.photoData}) <= 5242880`
    ),

    check(
      "meter_readings_photo_mime_check",
      sql`${table.photoMime} IN ('image/jpeg', 'image/png')`
    ),
  ]
);