import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  select: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: { select: mocks.select },
}));

import { getBillDetails } from "../../lib/billing";

const firstBillId = "11111111-1111-4111-8111-111111111111";
const secondBillId = "22222222-2222-4222-8222-222222222222";

function setupSelectResults(results: unknown[][]) {
  mocks.select.mockImplementation(() => {
    const result = results.shift() ?? [];
    const builder = {
      from: vi.fn(() => builder),
      innerJoin: vi.fn(() => builder),
      leftJoin: vi.fn(() => builder),
      where: vi.fn(() => builder),
      limit: vi.fn(() => Promise.resolve(result)),
      orderBy: vi.fn(() => Promise.resolve(result)),
    };
    return builder;
  });
}

function billDetails(id: string, customerName: string, meterNumber: string) {
  return {
    id,
    billingPeriod: "2026-12-01",
    consumptionKwh: id === firstBillId ? "15.50" : "20.00",
    pricePerKwhSnapshot: "0.2000",
    fixedFeeSnapshot: "5.00",
    amount: id === firstBillId ? "8.10" : "9.00",
    issueDate: "2026-12-10",
    dueDate: "2026-12-20",
    billStatus: "PAID",
    customerId: "33333333-3333-4333-8333-333333333333",
    customerName,
    customerPhone: "555-0100",
    customerAddress: "1 Main Street",
    customerArea: "Central",
    meterId: "44444444-4444-4444-8444-444444444444",
    meterNumber,
    meterType: "Residential",
    meterStatus: "ACTIVE",
    installationDate: "2025-01-01",
    currentReadingId: "55555555-5555-4555-8555-555555555555",
    currentReadingDate: id === firstBillId ? "2026-12-07" : "2026-12-10",
    currentReadingValue: id === firstBillId ? "105.50" : "120.00",
    previousReadingId: "66666666-6666-4666-8666-666666666666",
    previousReadingDate: id === firstBillId ? "2026-12-01" : "2026-12-03",
    previousReadingValue: id === firstBillId ? "90.00" : "100.00",
    paidAmount: id === firstBillId ? "8.10" : "9.00",
    remainingAmount: "0.00",
  };
}

describe("bill details retrieval", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns each selected bill's linked customer, readings, snapshots, and payments", async () => {
    const first = billDetails(firstBillId, "Sara Mansour", "M-001");
    const firstPayment = {
      id: "77777777-7777-4777-8777-777777777777",
      amountPaid: "8.10",
      paymentDate: new Date("2026-12-11T10:00:00.000Z"),
      paymentMethod: "CASH",
      recordedByName: "Admin One",
      voidedAt: null,
      voidReason: null,
      voidedByName: null,
    };
    setupSelectResults([[first], [{ id: firstBillId }], [firstPayment]]);
    const firstResult = await getBillDetails(firstBillId);

    expect(firstResult.bill).toMatchObject({
      id: firstBillId,
      customerName: "Sara Mansour",
      meterNumber: "M-001",
      currentReadingId: first.currentReadingId,
      currentReadingValue: "105.50",
      previousReadingId: first.previousReadingId,
      previousReadingValue: "90.00",
      pricePerKwhSnapshot: "0.2000",
      fixedFeeSnapshot: "5.00",
      consumptionKwh: "15.50",
    });
    expect(firstResult.payments).toEqual([firstPayment]);

    const second = billDetails(secondBillId, "Omar Khalil", "M-002");
    const secondPayment = {
      ...firstPayment,
      id: "88888888-8888-4888-8888-888888888888",
      amountPaid: "9.00",
      recordedByName: "Admin Two",
    };
    setupSelectResults([[second], [{ id: secondBillId }], [secondPayment]]);
    const secondResult = await getBillDetails(secondBillId);

    expect(secondResult.bill).toMatchObject({
      id: secondBillId,
      customerName: "Omar Khalil",
      meterNumber: "M-002",
      currentReadingValue: "120.00",
      previousReadingValue: "100.00",
      consumptionKwh: "20.00",
      pricePerKwhSnapshot: "0.2000",
      fixedFeeSnapshot: "5.00",
    });
    expect(secondResult.payments).toEqual([secondPayment]);
  });
});
