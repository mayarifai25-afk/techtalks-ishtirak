import { date, index, pgEnum, pgTable, text, uuid } from "drizzle-orm/pg-core";

// Must match the real `customers` table in the database exactly:
// id, full_name, phone, address, area, registration_date, customer_status
export const customerStatus = pgEnum("customer_status", ["ACTIVE", "DEACTIVATED"]);

export const customers = pgTable("customers", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().unique(),
  address: text("address").notNull(),
  area: text("area"),
  registrationDate: date("registration_date").notNull().defaultNow(),
  customerStatus: customerStatus("customer_status").notNull().default("ACTIVE"),
}, (t) => [index("customers_full_name_idx").on(t.fullName)]);