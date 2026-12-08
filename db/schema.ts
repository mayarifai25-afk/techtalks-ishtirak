import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  customType,
} from "drizzle-orm/pg-core";
import type { DatabaseUserRole } from "@/lib/roles";
import { customerStatusEnum, customers } from "./customer-table";
export { customerStatusEnum, customers } from "./customer-table";

export const userRoleEnum = pgEnum("user_role", [
  "ADMIN",
  "WORKER",
  "CUSTOMER",
]);

export const accountStatusEnum = pgEnum("account_status", [
  "ACTIVE",
  "DEACTIVATED",
]);

export const billStatusEnum = pgEnum("bill_status", ["UNPAID", "PAID"]);

export const userRole = userRoleEnum;
export const accountStatus = accountStatusEnum;
export const customerStatus = customerStatusEnum;

export const meterStatusEnum = pgEnum("meter_status", [
  "AWAITING_INSTALLATION",
  "INSTALLED",
  "INACTIVE",
]);

export const meterReadingStatusEnum = pgEnum("meter_reading_status", [
  "ACCEPTED",
  "FLAGGED",
  "APPROVED",
  "REJECTED",
  "new_value",
]);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull().unique(),
    email: text("email").unique(),
    passwordHash: text("password_hash").notNull(),
    role: userRoleEnum("role").$type<DatabaseUserRole>().notNull(),
    accountStatus: accountStatusEnum("account_status")
      .default("ACTIVE")
      .notNull(),
    customerId: uuid("customer_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    phoneVerified: boolean("phone_verified").default(false).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: "users_customer_id_customers_id_fk",
      columns: [table.customerId],
      foreignColumns: [customers.id],
    }),
    check(
      "users_customer_role_check",
      sql`(${table.role} = 'CUSTOMER' AND ${table.customerId} IS NOT NULL) OR (${table.role} <> 'CUSTOMER' AND ${table.customerId} IS NULL)`,
    ),
  ],
);

export const workers = pgTable(
  "workers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    hireDate: date("hire_date"),
    jobTitle: text("job_title"),
  },
  (table) => [uniqueIndex("workers_user_id_unique").on(table.userId)],
);

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_userId_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").notNull(),
  },
  (table) => [index("account_userId_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const meters = pgTable(
  "meters",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meterNumber: text("meter_number"),
    customerId: uuid("customer_id")
      .notNull()
      .references(() => customers.id),
    meterType: text("meter_type"),
    meterStatus: meterStatusEnum("meter_status")
      .default("AWAITING_INSTALLATION")
      .notNull(),
    installationDate: date("installation_date"),
    baselineReading: numeric("baseline_reading"),
    installedBy: uuid("installed_by").references(() => users.id),
  },
  (table) => [
    index("meters_customer_id_idx").on(table.customerId),
    index("meters_installed_by_idx").on(table.installedBy),
    uniqueIndex("meters_meter_number_unique").on(table.meterNumber),
  ],
);

export const meterReadings = pgTable(
  "meter_readings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    meterId: uuid("meter_id")
      .notNull()
      .references(() => meters.id),
    readingDate: date("reading_date").notNull(),
    readingValue: numeric("reading_value").notNull(),
    photoData: bytea("photo_data").notNull(),
    photoMime: text("photo_mime").notNull(),
    status: meterReadingStatusEnum("status").default("ACCEPTED").notNull(),
    submittedBy: uuid("submitted_by").notNull().references(() => users.id),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: timestamp("reviewed_at"),
    reviewReason: text("review_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("meter_readings_meter_id_idx").on(table.meterId),
    index("meter_readings_status_idx").on(table.status),
    index("meter_readings_submitted_by_idx").on(table.submittedBy),
  ],
);

export const tariffs = pgTable("tariffs", {
  id: uuid("id").primaryKey(),
  tariffName: text("tariff_name").notNull(),
  pricePerKwh: numeric("price_per_kwh", { precision: 10, scale: 4 }).notNull(),
  fixedFee: numeric("fixed_fee", { precision: 10, scale: 2 }).notNull(),
  effectiveFrom: date("effective_from").notNull(),
  effectiveTo: date("effective_to"),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  createdBy: uuid("created_by")
    .notNull()
    .references(() => users.id, { onDelete: "restrict" }),
});

export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").defaultRandom().primaryKey(),
  meterId: uuid("meter_id")
    .notNull()
    .references(() => meters.id, { onDelete: "restrict" }),
  tariffId: uuid("tariff_id")
    .notNull()
    .references(() => tariffs.id, { onDelete: "restrict" }),
  startDate: date("start_date").notNull(),
  endDate: date("end_date"),
  subscriptionStatus: text("subscription_status").notNull(),
});

export const bills = pgTable(
  "bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "restrict" }),
    billingPeriod: date("billing_period").notNull(),
    currentReadingId: uuid("current_reading_id")
      .notNull()
      .references(() => meterReadings.id, { onDelete: "restrict" }),
    previousReadingId: uuid("previous_reading_id")
      .references(() => meterReadings.id, { onDelete: "restrict" }),
    consumptionKwh: numeric("consumption_kwh", {
      precision: 12,
      scale: 2,
    }).notNull(),
    pricePerKwhSnapshot: numeric("price_per_kwh_snapshot", {
      precision: 10,
      scale: 4,
    }).notNull(),
    fixedFeeSnapshot: numeric("fixed_fee_snapshot", {
      precision: 10,
      scale: 2,
    }).notNull(),
    amount: numeric("amount", { precision: 10, scale: 2 }).notNull(),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date").notNull(),
    billStatus: billStatusEnum("bill_status").default("UNPAID").notNull(),
  },
  (table) => [
    index("bills_status_idx").on(table.billStatus),
    uniqueIndex("bills_subscription_period_unique").on(
      table.subscriptionId,
      table.billingPeriod,
    ),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "restrict" }),
    amountPaid: numeric("amount_paid", { precision: 10, scale: 2 }).notNull(),
    paymentDate: timestamp("payment_date").defaultNow().notNull(),
    paymentMethod: text("payment_method")
      .$type<"CASH">()
      .default("CASH")
      .notNull(),
    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    voidedAt: timestamp("voided_at"),
    voidedBy: uuid("voided_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    voidReason: text("void_reason"),
  },
  (table) => [
    index("payments_bill_id_idx").on(table.billId),
    uniqueIndex("payments_one_active_per_bill_unique")
      .on(table.billId)
      .where(sql`${table.voidedAt} IS NULL`),
  ],
);

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  workers: many(workers),
  createdTariffs: many(tariffs),
  submittedReadings: many(meterReadings, {
    relationName: "readingSubmitter",
  }),
  reviewedReadings: many(meterReadings, {
    relationName: "readingReviewer",
  }),
  recordedPayments: many(payments, { relationName: "paymentRecorder" }),
  voidedPayments: many(payments, { relationName: "paymentVoider" }),
}));

export const customersRelations = relations(customers, ({ many }) => ({
  meters: many(meters),
}));

export const workersRelations = relations(workers, ({ one }) => ({
  user: one(users, {
    fields: [workers.userId],
    references: [users.id],
  }),
}));

export const metersRelations = relations(meters, ({ one, many }) => ({
  customer: one(customers, {
    fields: [meters.customerId],
    references: [customers.id],
  }),
  subscriptions: many(subscriptions),
  readings: many(meterReadings),
}));

export const meterReadingsRelations = relations(
  meterReadings,
  ({ one, many }) => ({
    meter: one(meters, {
      fields: [meterReadings.meterId],
      references: [meters.id],
    }),
    submitter: one(users, {
      fields: [meterReadings.submittedBy],
      references: [users.id],
      relationName: "readingSubmitter",
    }),
    reviewer: one(users, {
      fields: [meterReadings.reviewedBy],
      references: [users.id],
      relationName: "readingReviewer",
    }),
    currentBills: many(bills, { relationName: "billCurrentReading" }),
    previousBills: many(bills, { relationName: "billPreviousReading" }),
  }),
);

export const tariffsRelations = relations(tariffs, ({ one, many }) => ({
  creator: one(users, {
    fields: [tariffs.createdBy],
    references: [users.id],
  }),
  subscriptions: many(subscriptions),
}));

export const subscriptionsRelations = relations(
  subscriptions,
  ({ one, many }) => ({
    meter: one(meters, {
      fields: [subscriptions.meterId],
      references: [meters.id],
    }),
    tariff: one(tariffs, {
      fields: [subscriptions.tariffId],
      references: [tariffs.id],
    }),
    bills: many(bills),
  }),
);

export const billsRelations = relations(bills, ({ one, many }) => ({
  subscription: one(subscriptions, {
    fields: [bills.subscriptionId],
    references: [subscriptions.id],
  }),
  currentReading: one(meterReadings, {
    fields: [bills.currentReadingId],
    references: [meterReadings.id],
    relationName: "billCurrentReading",
  }),
  previousReading: one(meterReadings, {
    fields: [bills.previousReadingId],
    references: [meterReadings.id],
    relationName: "billPreviousReading",
  }),
  payments: many(payments),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  bill: one(bills, {
    fields: [payments.billId],
    references: [bills.id],
  }),
  recorder: one(users, {
    fields: [payments.recordedBy],
    references: [users.id],
    relationName: "paymentRecorder",
  }),
  voider: one(users, {
    fields: [payments.voidedBy],
    references: [users.id],
    relationName: "paymentVoider",
  }),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(users, {
    fields: [session.userId],
    references: [users.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(users, {
    fields: [account.userId],
    references: [users.id],
  }),
}));
