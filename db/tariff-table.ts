import {
  pgTable,
  uuid,
  text,
  numeric,
  date,
  timestamp,
} from "drizzle-orm/pg-core";

import { users } from "./schema";

export const tariffs = pgTable("tariffs", {
  id: uuid("id").defaultRandom().primaryKey(),

  tariffName: text("tariff_name").notNull(),

  pricePerKwh: numeric("price_per_kwh", {
    precision: 12,
    scale: 2,
  }).notNull(),

  fixedFee: numeric("fixed_fee", {
    precision: 12,
    scale: 2,
  }).notNull(),

  effectiveFrom: date("effective_from").notNull(),

  effectiveTo: date("effective_to"),

  description: text("description"),

  createdAt: timestamp("created_at")
    .notNull()
    .defaultNow(),

  createdBy: uuid("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
});