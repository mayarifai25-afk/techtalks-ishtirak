import {
  pgTable,
  uuid,
  numeric,
  timestamp,
  text,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";

import { sql } from "drizzle-orm";
import { bills } from "./bill-table";
import { users } from "./schema";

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