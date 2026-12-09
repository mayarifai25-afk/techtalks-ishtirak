import {
  pgTable,
  uuid,
  text,
  date,
  numeric,
  pgEnum,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

import { customers } from "./customer-table";
import { users } from "./schema";

export const meterStatusEnum = pgEnum("meter_status", [
  "AWAITING_INSTALLATION",
  "INSTALLED",
  "INACTIVE",
]);

export const meters = pgTable(
  "meters",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id, {
        onDelete: "restrict",
      }),

    meterNumber: text("meter_number"),

    meterType: text("meter_type"),

    meterStatus: meterStatusEnum("meter_status")
      .notNull()
      .default("AWAITING_INSTALLATION"),

    installationDate: date("installation_date"),

    baselineReading: numeric("baseline_reading", {
      precision: 12,
      scale: 2,
    }),

    installedBy: uuid("installed_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("meters_meter_number_unique").on(table.meterNumber),
    index("meters_customer_id_idx").on(table.customerId),
    index("meters_installed_by_idx").on(table.installedBy),
  ]
);