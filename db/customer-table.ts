import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const customerStatusEnum = pgEnum("customer_status", [
  "ACTIVE",
  "DEACTIVATED",
]);

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    address: text("address").notNull(),
    area: text("area"),
    registrationDate: date("registration_date").notNull().defaultNow(),
    customerStatus: customerStatusEnum("customer_status")
      .notNull()
      .default("ACTIVE"),
  },
  (table) => [
    uniqueIndex("customers_phone_unique").on(table.phone),
    index("customers_full_name_idx").on(table.fullName),
  ],
);
