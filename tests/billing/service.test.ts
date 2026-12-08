import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: { transaction: mocks.transaction },
}));

import { generateBillForApprovedReadingById } from "../../lib/billing";

const readingId = "11111111-1111-4111-8111-111111111111";
const meterId = "22222222-2222-4222-8222-222222222222";
const otherMeterId = "99999999-9999-4999-8999-999999999999";
const previousId = "33333333-3333-4333-8333-333333333333";
const billId = "44444444-4444-4444-8444-444444444444";

const approvedReading = {
  id: readingId,
  meterId,
  readingDate: "2026-12-07",
  readingValue: "105.50",
  status: "APPROVED",
};

function setupTransaction(
  selectResults: unknown[][],
  insertResult: unknown[] = [],
) {
  const inserted: Record<string, unknown>[] = [];
  const conditions: SQL[] = [];
  const tx = {
    select: vi.fn(() => {
      const builder = {
        from: vi.fn(() => builder),
        innerJoin: vi.fn(() => builder),
        where: vi.fn((condition: SQL) => {
          conditions.push(condition);
          return builder;
        }),
        for: vi.fn(() => builder),
        orderBy: vi.fn(() => builder),
        limit: vi.fn(() => Promise.resolve(selectResults.shift() ?? [])),
      };
      return builder;
    }),
    insert: vi.fn(() => ({
      values: vi.fn((values: Record<string, unknown>) => {
        inserted.push(values);
        return {
          returning: vi.fn(() => Promise.resolve(insertResult)),
        };
      }),
    })),
  };
  mocks.transaction.mockImplementation((work) => work(tx));
  return { inserted, tx, conditions };
}

function eligibleSelects(extra: unknown[][] = [], reading = approvedReading) {
  return [
    [{ meterId: reading.meterId }],
    [{ id: reading.meterId }],
    [reading],
    [{ id: previousId, readingValue: "90.00", status: "APPROVED" }],
    [
      {
        id: "55555555-5555-4555-8555-555555555555",
        tariffId: "66666666-6666-4666-8666-666666666666",
      },
    ],
    ...extra,
  ];
}

describe("manual bill generation service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reuses approved-reading billing rules and snapshots the effective tariff", async () => {
    const { inserted } = setupTransaction(
      eligibleSelects([
        [],
        [
          {
            id: "66666666-6666-4666-8666-666666666666",
            pricePerKwh: "0.2000",
            fixedFee: "5.00",
            effectiveFrom: "2026-01-01",
            effectiveTo: null,
          },
        ],
      ]),
      [{ id: billId }],
    );

    const result = await generateBillForApprovedReadingById(readingId);

    expect(result).toMatchObject({
      generated: true,
      id: billId,
      billingPeriod: "2026-12-01",
      consumptionKwh: "15.50",
      amount: "8.10",
    });
    expect(inserted[0]).toMatchObject({
      currentReadingId: readingId,
      previousReadingId: previousId,
      billingPeriod: "2026-12-01",
      pricePerKwhSnapshot: "0.2000",
      fixedFeeSnapshot: "5.00",
      amount: "8.10",
      billStatus: "UNPAID",
    });
  });

  it("rejects missing, unapproved, baseline, inactive-subscription, and duplicate cases", async () => {
    setupTransaction([[]]);
    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      status: 404,
      code: "NOT_FOUND",
    });

    setupTransaction([
      [{ meterId }],
      [{ id: meterId }],
      [{ ...approvedReading, status: "ACCEPTED" }],
    ]);
    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      code: "READING_NOT_APPROVED",
    });

    setupTransaction([[{ meterId }], [{ id: meterId }], [approvedReading], []]);
    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      code: "BASELINE_READING",
    });

    setupTransaction([
      [{ meterId }],
      [{ id: meterId }],
      [approvedReading],
      [{ id: previousId, readingValue: "90.00", status: "APPROVED" }],
      [],
    ]);
    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      code: "NO_ACTIVE_SUBSCRIPTION",
    });

    const duplicate = setupTransaction(eligibleSelects([[{ id: billId }]]));
    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      code: "METER_MONTH_ALREADY_BILLED",
    });
    expect(duplicate.inserted).toHaveLength(0);
  });

  it("rejects an unapproved previous reading before creating a bill", async () => {
    const { conditions, inserted } = setupTransaction([
      [{ meterId }],
      [{ id: meterId }],
      [approvedReading],
      [{ id: previousId, readingValue: "90.00", status: "ACCEPTED" }],
    ]);

    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      status: 409,
      code: "READING_NOT_APPROVED",
    });

    const previousReadingQuery = new PgDialect().sqlToQuery(conditions[3]);
    expect(previousReadingQuery.sql).toContain('"meter_readings"."status"');
    expect(previousReadingQuery.params).toContain("APPROVED");
    expect(inserted).toHaveLength(0);
  });

  it("blocks a second bill for the same meter and month after its subscription changes", async () => {
    const oldSubscriptionId = "77777777-7777-4777-8777-777777777777";
    const { inserted, conditions } = setupTransaction(
      eligibleSelects([
        [
          {
            id: billId,
            subscriptionId: oldSubscriptionId,
          },
        ],
      ]),
    );

    await expect(
      generateBillForApprovedReadingById(readingId),
    ).rejects.toMatchObject({
      code: "METER_MONTH_ALREADY_BILLED",
    });

    const duplicateQuery = new PgDialect().sqlToQuery(conditions[5]);
    expect(duplicateQuery.sql).toContain('"subscriptions"."meter_id"');
    expect(duplicateQuery.sql).toContain('"bills"."billing_period"');
    expect(duplicateQuery.params).toContain(meterId);
    expect(duplicateQuery.params).toContain("2026-12-01");
    expect(duplicateQuery.sql).not.toContain('"bills"."subscription_id" =');
    expect(inserted).toHaveLength(0);
  });

  it("allows a different meter to generate a bill for the same calendar month", async () => {
    const otherReading = { ...approvedReading, meterId: otherMeterId };
    const { inserted, conditions } = setupTransaction(
      eligibleSelects(
        [
          [],
          [
            {
              id: "66666666-6666-4666-8666-666666666666",
              pricePerKwh: "0.2000",
              fixedFee: "5.00",
              effectiveFrom: "2026-01-01",
              effectiveTo: null,
            },
          ],
        ],
        otherReading,
      ),
      [{ id: billId }],
    );

    const result = await generateBillForApprovedReadingById(readingId);

    expect(result).toMatchObject({
      generated: true,
      billingPeriod: "2026-12-01",
    });
    const duplicateQuery = new PgDialect().sqlToQuery(conditions[5]);
    expect(duplicateQuery.params).toContain(otherMeterId);
    expect(inserted).toHaveLength(1);
  });
});
