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
  numeric,
  customType,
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


const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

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
]);

// ============================================================================
// Meters Table
// ============================================================================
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

// ============================================================================
// Meter Readings Table
// ============================================================================
export const meterReadings = pgTable(
  "meter_readings",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    meterId: uuid("meter_id")
      .notNull()
      .references(() => meters.id, {
        onDelete: "restrict",
      }),

    readingValue: numeric("reading_value", {
      precision: 12,
      scale: 2,
    }).notNull(),

    readingDate: date("reading_date").notNull(),

    photoData: bytea("photo_data").notNull(),

    photoMime: text("photo_mime").notNull(),

    status: meterReadingStatusEnum("status")
      .notNull()
      .default("ACCEPTED"),

    submittedBy: uuid("submitted_by")
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    reviewedBy: uuid("reviewed_by").references(() => users.id, {
      onDelete: "set null",
    }),

    reviewedAt: timestamp("reviewed_at"),

    reviewReason: text("review_reason"),

    createdAt: timestamp("created_at")
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("meter_readings_meter_id_idx").on(table.meterId),
    index("meter_readings_submitted_by_idx").on(table.submittedBy),
    index("meter_readings_status_idx").on(table.status),
    check(
      "meters_baseline_reading_non_negative_check",
      sql`${meters.baselineReading} IS NULL OR ${meters.baselineReading} >= 0`
    ),
    check(
      "meter_readings_reading_value_non_negative_check",
      sql`${table.readingValue} >= 0`
    ),
    check(
      "meter_readings_photo_size_check",
      sql`octet_length(${table.photoData}) <= 5242880`
    ),
    check(
      "meter_readings_photo_mime_check",
      sql`${table.photoMime} IN ('image/jpeg', 'image/png')`
    ),
  ]
);
/*............................................................................*/
//bill status
export const billStatusEnum = pgEnum("bill_status", [
  "UNPAID",
  "PAID",
]);
//tarrifs table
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
// SUBSCRIPTIONS TABLE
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
//bills table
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

    previousReadingId: uuid("previous_reading_id")
      .references(() => meterReadings.id, {
        onDelete: "restrict",
      }),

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
//payments table
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, {
        onDelete: "restrict",
      }),

    amountPaid: numeric("amount_paid", {
      precision: 12,
      scale: 2,
    }).notNull(),

    paymentDate: timestamp("payment_date")
      .notNull()
      .defaultNow(),

    paymentMethod: text("payment_method")
      .notNull()
      .default("CASH"),

    recordedBy: uuid("recorded_by")
      .notNull()
      .references(() => users.id, {
        onDelete: "restrict",
      }),

    voidedAt: timestamp("voided_at"),

    voidedBy: uuid("voided_by").references(() => users.id, {
      onDelete: "set null",
    }),

    voidReason: text("void_reason"),
  },
  (table) => [
    index("payments_bill_id_idx").on(table.billId),

    uniqueIndex("payments_one_active_per_bill_unique")
      .on(table.billId)
      .where(sql`${table.voidedAt} IS NULL`),

    check(
      "payments_amount_positive_check",
      sql`${table.amountPaid} > 0`
    ),

    check(
      "payments_cash_only_check",
      sql`${table.paymentMethod} = 'CASH'`
    ),
  ]
);