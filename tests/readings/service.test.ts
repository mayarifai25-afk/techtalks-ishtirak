import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  select: vi.fn(),
  generateBillForApprovedReading: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    transaction: mocks.transaction,
    select: mocks.select,
  },
}));
vi.mock("@/lib/billing", () => ({
  generateBillForApprovedReading: mocks.generateBillForApprovedReading,
}));

import { reviewReading } from "../../lib/readings";

const readingId = "11111111-1111-4111-8111-111111111111";
const meterId = "22222222-2222-4222-8222-222222222222";
const previousId = "33333333-3333-4333-8333-333333333333";
const adminId = "44444444-4444-4444-8444-444444444444";

function queryBuilder(results: unknown[][]) {
  const builder = {
    from: vi.fn(() => builder),
    innerJoin: vi.fn(() => builder),
    where: vi.fn(() => builder),
    for: vi.fn(() => builder),
    orderBy: vi.fn(() => builder),
    limit: vi.fn(() => Promise.resolve(results.shift() ?? [])),
  };
  return builder;
}

describe("reading approval billing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const txSelectResults = [
      [{ meterId }],
      [{ id: meterId }],
      [{
        id: readingId,
        meterId,
        readingDate: "2026-12-07",
        readingValue: "105.50",
        status: "ACCEPTED",
      }],
      [{
        id: previousId,
        readingValue: "90.00",
        status: "APPROVED",
      }],
    ];
    const tx = {
      select: vi.fn(() => queryBuilder(txSelectResults)),
      update: vi.fn(() => ({
        set: vi.fn(() => ({
          where: vi.fn(() => ({
            returning: vi.fn(() => Promise.resolve([{ status: "APPROVED" }])),
          })),
        })),
      })),
    };
    mocks.transaction.mockImplementation((work) => work(tx));
    const detail = {
      id: readingId,
      meterId,
      readingDate: "2026-12-07",
      readingValue: "105.50",
      previousApprovedReading: "90.00",
      customerName: "Sara Mansour",
      customerId: "55555555-5555-4555-8555-555555555555",
      customerPhone: "555-0100",
      customerAddress: "1 Main Street",
      customerArea: "Central",
      meterNumber: "M-001",
      meterType: "Residential",
      meterStatus: "ACTIVE",
      submittedByName: "Worker One",
      submittedByRole: "WORKER",
      status: "APPROVED",
      reviewReason: null,
      createdAt: new Date("2026-12-07T10:00:00.000Z"),
      reviewedAt: new Date("2026-12-08T10:00:00.000Z"),
      reviewedBy: null,
    };
    mocks.select
      .mockImplementationOnce(() => queryBuilder([[detail]]))
      .mockImplementationOnce(() => queryBuilder([[]]));
    mocks.generateBillForApprovedReading.mockResolvedValue({
      generated: true,
      id: "66666666-6666-4666-8666-666666666666",
      amount: "8.10",
    });
  });

  it("approves an eligible reading and invokes the shared bill generator in the same transaction", async () => {
    const result = await reviewReading(
      readingId,
      { decision: "APPROVE" },
      adminId,
    );

    expect(mocks.generateBillForApprovedReading).toHaveBeenCalledWith(
      expect.any(Object),
      {
        id: readingId,
        meterId,
        readingDate: "2026-12-07",
        readingValue: "105.50",
        currentStatus: "APPROVED",
        previous: {
          id: previousId,
          readingValue: "90.00",
          status: "APPROVED",
        },
      },
    );
    expect(result.billing).toMatchObject({
      generated: true,
      id: "66666666-6666-4666-8666-666666666666",
      amount: "8.10",
    });
  });

  it.each([
    ["TARIFF_NOT_EFFECTIVE", "TARIFF_NOT_EFFECTIVE"],
    ["AMBIGUOUS_ACTIVE_SUBSCRIPTION", "AMBIGUOUS_ACTIVE_SUBSCRIPTION"],
  ] as const)(
    "keeps the reading approved when billing is ineligible: %s",
    async (code, reason) => {
      mocks.generateBillForApprovedReading.mockRejectedValueOnce(
        new ApiError(409, code, "The reading cannot be billed."),
      );

      const result = await reviewReading(
        readingId,
        { decision: "APPROVE" },
        adminId,
      );

      expect(result.reading.status).toBe("APPROVED");
      expect(result.billing).toEqual({ generated: false, reason });
    },
  );
});
