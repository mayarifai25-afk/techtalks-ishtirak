import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: { transaction: mocks.transaction },
}));

import { recordCashPayment, voidCashPayment } from "../../lib/payments";

const billId = "11111111-1111-4111-8111-111111111111";
const paymentId = "22222222-2222-4222-8222-222222222222";
const adminId = "33333333-3333-4333-8333-333333333333";

function setupTransaction(
  selectResults: unknown[][],
  returningResults: unknown[][] = [],
) {
  const inserted: Record<string, unknown>[] = [];
  const updated: Record<string, unknown>[] = [];
  const tx = {
    select: vi.fn(() => {
      const builder = {
        from: vi.fn(() => builder),
        where: vi.fn(() => builder),
        for: vi.fn(() => builder),
        limit: vi.fn(() => Promise.resolve(selectResults.shift() ?? [])),
      };
      return builder;
    }),
    insert: vi.fn(() => ({
      values: vi.fn((values: Record<string, unknown>) => {
        inserted.push(values);
        return {
          returning: vi.fn(() => Promise.resolve(returningResults.shift() ?? [])),
        };
      }),
    })),
    update: vi.fn(() => ({
      set: vi.fn((values: Record<string, unknown>) => {
        updated.push(values);
        return {
          where: vi.fn(() => ({
            returning: vi.fn(() => Promise.resolve(returningResults.shift() ?? [])),
          })),
        };
      }),
    })),
  };
  mocks.transaction.mockImplementation((work) => work(tx));
  return { tx, inserted, updated };
}

describe("payment transactions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("records the exact full cash amount and marks the unpaid bill paid", async () => {
    const { inserted, updated } = setupTransaction(
      [
        [{ id: billId, amount: "45.00", billStatus: "UNPAID" }],
        [],
      ],
      [
        [{ id: paymentId, amountPaid: "45.00", paymentDate: new Date() }],
        [{ id: billId }],
      ],
    );

    const result = await recordCashPayment(
      billId,
      { amountPaid: "45.00" },
      adminId,
    );

    expect(result.billStatus).toBe("PAID");
    expect(inserted[0]).toMatchObject({
      billId,
      amountPaid: "45.00",
      paymentMethod: "CASH",
      recordedBy: adminId,
    });
    expect(updated).toEqual([{ billStatus: "PAID" }]);
  });

  it("rejects partial, over, duplicate, and already-paid bill payments", async () => {
    for (const [inputAmount, activePayment, billStatus, code] of [
      ["44.99", [], "UNPAID", "PAYMENT_MUST_EQUAL_BILL_AMOUNT"],
      ["45.01", [], "UNPAID", "PAYMENT_MUST_EQUAL_BILL_AMOUNT"],
      ["45.00", [{ id: paymentId }], "UNPAID", "PAYMENT_ALREADY_RECORDED"],
      ["45.00", [], "PAID", "BILL_ALREADY_PAID"],
    ] as const) {
      const { inserted, updated } = setupTransaction([
        [{ id: billId, amount: "45.00", billStatus }],
        [...activePayment],
      ]);

      await expect(
        recordCashPayment(billId, { amountPaid: inputAmount }, adminId),
      ).rejects.toMatchObject({ code });
      expect(inserted).toHaveLength(0);
      expect(updated).toHaveLength(0);
    }
  });

  it("does not record a payment when the bill is missing", async () => {
    const { inserted } = setupTransaction([[]]);

    await expect(
      recordCashPayment(billId, { amountPaid: "45.00" }, adminId),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
    expect(inserted).toHaveLength(0);
  });

  it("requires a void reason and preserves the payment while reopening its bill", async () => {
    const { updated } = setupTransaction(
      [
        [{ billId }],
        [{ id: billId, billStatus: "PAID" }],
        [{ id: paymentId, billId, voidedAt: null }],
      ],
      [[{ id: paymentId }], [{ id: billId }]],
    );

    await expect(voidCashPayment(paymentId, "  ", adminId)).rejects.toMatchObject({
      status: 400,
      code: "REQUIRED",
    });
    expect(mocks.transaction).not.toHaveBeenCalled();

    const result = await voidCashPayment(paymentId, "Duplicate entry", adminId);
    expect(result).toEqual({ paymentId, billStatus: "UNPAID" });
    expect(updated[0]).toMatchObject({
      voidedBy: adminId,
      voidReason: "Duplicate entry",
    });
    expect(updated[0].voidedAt).toBeInstanceOf(Date);
    expect(updated[1]).toEqual({ billStatus: "UNPAID" });
  });

  it("returns not found when the payment selected for voiding does not exist", async () => {
    setupTransaction([[]]);

    await expect(
      voidCashPayment(paymentId, "Duplicate entry", adminId),
    ).rejects.toMatchObject({ status: 404, code: "NOT_FOUND" });
  });
});
