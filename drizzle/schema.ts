import {
  pgTable,
  uuid,
  text,
  timestamp,
  pgEnum,
  uniqueIndex,
  check,
  date,
  index,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
// Customer account status
export const customerStatusEnum = pgEnum("customer_status", [
  "ACTIVE",
  "DEACTIVATED",
]);

// Customers table
export const customers = pgTable(
  "customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    fullName: text("full_name").notNull(),

    phone: text("phone").notNull(),

    address: text("address").notNull(),

    area: text("area"),

    registrationDate: date("registration_date")
      .notNull()
      .defaultNow(),

    customerStatus: customerStatusEnum("customer_status")
      .notNull()
      .default("ACTIVE"),
  },
  (table) => [
    uniqueIndex("customers_phone_unique").on(table.phone),
    index("customers_full_name_idx").on(table.fullName),
  ]
);
// User roles
export const userRoleEnum = pgEnum("user_role", [
  "ADMIN",
  "WORKER",
  "CUSTOMER",
]);

// Account status
export const accountStatusEnum = pgEnum("account_status", [
  "ACTIVE",
  "DEACTIVATED",
]);

// Users table
export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    fullName: text("full_name").notNull(),

    phone: text("phone").notNull(),

    email: text("email"),

    passwordHash: text("password_hash").notNull(),

    role: userRoleEnum("role").notNull(),

    accountStatus: accountStatusEnum("account_status")
      .notNull()
      .default("ACTIVE"),

    
    customerId: uuid("customer_id").references(() => customers.id, {
  onDelete: "restrict",
}),

    createdAt: timestamp("created_at")
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("users_phone_unique").on(table.phone),
    uniqueIndex("users_email_unique").on(table.email),
    uniqueIndex("users_customer_id_unique").on(table.customerId),

    check(
      "users_customer_role_check",
      sql`(${table.role} = 'CUSTOMER') = (${table.customerId} IS NOT NULL)`
    ),
    check(
      "users_full_name_length_check",
      sql`char_length(${table.fullName}) BETWEEN 1 AND 100`
    ),
  ]
);
// Workers table
export const workers = pgTable(
  "workers",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    hireDate: date("hire_date"),

    jobTitle: text("job_title"),
  },
  (table) => [
    uniqueIndex("workers_user_id_unique").on(table.userId),
  ]
);
