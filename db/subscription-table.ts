import {
  pgTable,
  uuid,
  text,
  date,
} from "drizzle-orm/pg-core";

import { tariffs } from "./tariff-table";
import { meters } from "./meter-table";

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").defaultRandom().primaryKey(),

  tariffId: uuid("tariff_id")
    .notNull()
    .references(() => tariffs.id, {
      onDelete: "restrict",
    }),

  meterId: uuid("meter_id")
    .notNull()
    .references(() => meters.id, {
      onDelete: "restrict",
    }),

  subscriptionStatus: text("subscription_status").notNull(),

  startDate: date("start_date").notNull(),

  endDate: date("end_date"),
});