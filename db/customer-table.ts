import {
  date,
  index,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Must match the real `customers` table in the database exactly:
// id, full_name, phone, address, area, registration_date, customer_status
export const customerStatusEnum = pgEnum("customer_status", [
  "ACTIVE",
  "DEACTIVATED",
]);

// Same enum under the name used on main, so both branches' imports work.
export const customerStatus = customerStatusEnum;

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