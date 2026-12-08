import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: { select: mocks.select },
}));

import {
  listBillGenerationOptions,
  listUnpaidBillOptions,
} from "../../lib/billing";

function setupSelect(rows: unknown[]) {
  const conditions: SQL[] = [];
  const joins: SQL[] = [];
  mocks.select.mockImplementation(() => {
    const builder = {
      from: vi.fn(() => builder),
      innerJoin: vi.fn((_table: unknown, condition: SQL) => {
        joins.push(condition);
        return builder;
      }),
      leftJoin: vi.fn(() => builder),
      where: vi.fn((condition: SQL) => {
        conditions.push(condition);
        return builder;
      }),
      orderBy: vi.fn(() => builder),
      limit: vi.fn(() => builder),
      then: (
        resolve: (value: unknown[]) => unknown,
        reject?: (reason: unknown) => unknown,
      ) => Promise.resolve(rows).then(resolve, reject),
    };
    return builder;
  });
  return { conditions, joins };
}

function compile(condition: SQL) {
  return new PgDialect().sqlToQuery(condition);
}

describe("bill option queries", () => {
  beforeEach(() => vi.clearAllMocks());

  it("excludes readings when any subscription on the same meter has a bill that month", async () => {
    const { conditions, joins } = setupSelect([{
      id: "11111111-1111-4111-8111-111111111111",
      readingDate: "2026-12-07",
      readingValue: "105.50",
      previousReadingId: "22222222-2222-4222-8222-222222222222",
      previousReadingValue: "90.00",
      customerName: "Sara Mansour",
      meterNumber: "M-001",
    }]);

    const result = await listBillGenerationOptions();
    const query = compile(conditions[conditions.length - 1]);

    expect(result.items).toMatchObject([{
      id: "11111111-1111-4111-8111-111111111111",
      billingPeriod: "2026-12",
      previousReadingId: "22222222-2222-4222-8222-222222222222",
    }]);
    expect(query.sql).toContain('"meter_readings"."status"');
    expect(query.sql).toContain("prior.status = 'APPROVED'");
    expect(query.sql).toContain('"meter_readings"."reading_value" >=');
    expect(query.sql).toContain("prior.reading_value");
    expect(query.sql).toContain("IS NOT NULL");
    expect(query.params).toContain("APPROVED");
    const subscriptionConditions = joins.map(compile);
    expect(subscriptionConditions.some((join) =>
      join.sql.includes('"generation_subscription"."subscription_status"') &&
      join.params.includes("ACTIVE"),
    )).toBe(true);
    expect(subscriptionConditions.some((join) =>
      join.sql.includes('"generation_tariff"."effective_from"'),
    )).toBe(true);

    const duplicateCondition = compile(conditions[1]);
    expect(duplicateCondition.sql).toContain('"subscriptions"."meter_id" = "meters"."id"');
    expect(duplicateCondition.sql).toContain('"bills"."billing_period"');
    expect(duplicateCondition.sql).not.toContain('"bills"."subscription_id"');
    expect(duplicateCondition.sql).toContain("date_trunc");
  });

  it("lists searchable unpaid bills and excludes bills with active payments but allows voided history", async () => {
    const { conditions } = setupSelect([{
      id: "33333333-3333-4333-8333-333333333333",
      billingPeriod: "2026-12-01",
      amount: "40.00",
      customerName: "Omar Khalil",
    }]);

    const result = await listUnpaidBillOptions("Omar");
    const query = compile(conditions[conditions.length - 1]);
    const activePaymentQuery = compile(conditions[0]);
    const normalizedSql = query.sql.toLowerCase();

    expect(result.items).toMatchObject([{
      id: "33333333-3333-4333-8333-333333333333",
      billingPeriod: "2026-12",
      amount: "40.00",
      customerName: "Omar Khalil",
    }]);
    expect(normalizedSql).toContain('"bills"."bill_status"');
    expect(normalizedSql).toContain('"bills"."id"');
    expect(normalizedSql).toContain('"customers"."full_name"');
    expect(activePaymentQuery.sql.toLowerCase()).toContain('"payments"."voided_at" is null');
    expect(query.params).toContain("UNPAID");
    expect(query.params).toContain("%Omar%");
  });
});
