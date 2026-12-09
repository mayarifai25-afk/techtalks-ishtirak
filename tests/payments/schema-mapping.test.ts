import { describe, expect, it } from "vitest";
import {
  bills,
  customers,
  meters,
  payments,
  subscriptions,
  users,
  workers,
} from "@/db/schema";

type TableWithRuntimeMetadata = Record<PropertyKey, unknown>;

function column(table: unknown, name: string) {
  const runtimeTable = table as TableWithRuntimeMetadata;
  const columnsSymbol = Object.getOwnPropertySymbols(runtimeTable).find(
    (symbol) => String(symbol) === "Symbol(drizzle:Columns)",
  );
  const columns = columnsSymbol
    ? (runtimeTable[columnsSymbol] as Record<string, {
        name: string;
        dataType: string;
        columnType: string;
        notNull: boolean;
        default?: unknown;
      }>)
    : {};
  const found = Object.values(columns).find((item) => item.name === name);
  if (!found) throw new Error(`Missing column mapping: ${name}`);
  return found;
}

function extraIndexes(table: unknown) {
  const runtimeTable = table as TableWithRuntimeMetadata;
  const extraColumnsSymbol = Object.getOwnPropertySymbols(runtimeTable).find(
    (symbol) => String(symbol) === "Symbol(drizzle:ExtraConfigColumns)",
  );
  const builderSymbol = Object.getOwnPropertySymbols(runtimeTable).find(
    (symbol) => String(symbol) === "Symbol(drizzle:ExtraConfigBuilder)",
  );
  if (!extraColumnsSymbol || !builderSymbol) return [];
  const extraColumns = runtimeTable[extraColumnsSymbol];
  const builder = runtimeTable[builderSymbol] as (columns: unknown) => Array<{
    config: { name?: string };
  }>;
  return builder(extraColumns);
}

describe("Neon payment and relationship Drizzle mappings", () => {
  it("maps payments columns to the verified Neon types and defaults", () => {
    expect(column(payments, "id").dataType).toBe("string");
    expect(column(payments, "bill_id").dataType).toBe("string");
    expect(column(payments, "amount_paid").dataType).toBe("string");
    expect(column(payments, "payment_method").columnType).toBe("PgText");
    expect(column(payments, "payment_method").notNull).toBe(true);
    expect(column(payments, "payment_method").default).toBe("CASH");
    expect(column(payments, "recorded_by").notNull).toBe(true);
    expect(column(payments, "voided_at").notNull).toBe(false);
    expect(column(payments, "voided_by").notNull).toBe(false);
  });

  it("maps bills billing period and previous reading to the verified database shape", () => {
    expect(column(bills, "billing_period").columnType).toBe("PgDateString");
    expect(column(bills, "previous_reading_id").notNull).toBe(false);
    expect(column(bills, "amount").dataType).toBe("string");
    expect(column(bills, "bill_status").notNull).toBe(true);
  });

  it("maps subscriptions and users to text/nullable structures where Neon requires", () => {
    expect(column(subscriptions, "subscription_status").columnType).toBe("PgText");
    expect(column(subscriptions, "subscription_status").notNull).toBe(true);
    expect(column(users, "customer_id").notNull).toBe(false);
  });

  it("maps existing payment and bill relationship indexes", () => {
    const paymentIndexes = extraIndexes(payments);
    expect(paymentIndexes.some((index) =>
      index.config.name === "payments_bill_id_idx",
    )).toBe(true);
    expect(paymentIndexes.some((index) =>
      index.config.name === "payments_one_active_per_bill_unique",
    )).toBe(true);

    const billIndexes = extraIndexes(bills);
    expect(billIndexes.some((index) =>
      index.config.name === "bills_status_idx",
    )).toBe(true);
  });

  it("does not introduce duplicate mappings for the verified customer and worker relations", () => {
    expect(column(customers, "id").notNull).toBe(true);
    expect(column(meters, "customer_id").notNull).toBe(true);
    expect(column(subscriptions, "meter_id").notNull).toBe(true);
    expect(column(workers, "user_id").notNull).toBe(true);
  });
});
