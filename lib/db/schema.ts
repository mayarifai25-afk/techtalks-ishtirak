import { sql } from "drizzle-orm";
import {
  check, date, index, pgEnum, pgTable, text, timestamp, uuid,
} from "drizzle-orm/pg-core";

// Tables follow TDD Section 4. Only `users`, `customers` (needed for users.customer_id)
// and `workers` are defined here. The other tables belong to other team members.

export const userRole = pgEnum("user_role", ["ADMIN", "WORKER", "CUSTOMER"]);
export const accountStatus = pgEnum("account_status", ["ACTIVE", "DEACTIVATED"]);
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

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull().unique(),
  email: text("email").unique(),
  passwordHash: text("password_hash").notNull(),
  role: userRole("role").notNull(),
  accountStatus: accountStatus("account_status").notNull().default("ACTIVE"),
  customerId: uuid("customer_id").unique().references(() => customers.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, (t) => [
  check("users_customer_role_chk", sql`(${t.role} = 'CUSTOMER') = (${t.customerId} IS NOT NULL)`),
]);

export const workers = pgTable("workers", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "restrict" }),
  hireDate: date("hire_date"),
  jobTitle: text("job_title"),
  // Added on top of TDD v1.0 by team decision (shown in the workers table and filters).
  area: text("area"),
});
