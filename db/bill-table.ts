import {
  pgTable,
  uuid,
  date,
  numeric,
  pgEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

import { subscriptions } from "./subscription-table";
import { meterReadings } from "./meter-reading-table";

export const billStatusEnum = pgEnum("bill_status", [

  "UNPAID",
  "PAID",
]);

export const bills = pgTable(
  "bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, {
        onDelete: "restrict",
      }),

    currentReadingId: uuid("current_reading_id")
      .notNull()
      .references(() => meterReadings.id, {
        onDelete: "restrict",
      }),

    previousReadingId: uuid("previous_reading_id").references(
      () => meterReadings.id,
      { onDelete: "restrict" }
    ),

    billingPeriod: date("billing_period").notNull(),

    consumptionKwh: numeric("consumption_kwh", {
      precision: 12,
      scale: 2,
    }).notNull(),

    amount: numeric("amount", {
      precision: 12,
      scale: 2,
    }).notNull(),

    issueDate: date("issue_date").notNull(),

    dueDate: date("due_date").notNull(),

    pricePerKwhSnapshot: numeric("price_per_kwh_snapshot", {
      precision: 12,
      scale: 2,
    }).notNull(),

    fixedFeeSnapshot: numeric("fixed_fee_snapshot", {
      precision: 12,
      scale: 2,
    }).notNull(),

    billStatus: billStatusEnum("bill_status")
      .notNull()
      .default("UNPAID"),
  },
 (table) => [
  uniqueIndex("bills_current_reading_unique").on(
    table.currentReadingId
  ),
  index("bills_status_idx").on(table.billStatus),
]
);