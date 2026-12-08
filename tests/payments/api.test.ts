import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listPayments: vi.fn(),
  getPaymentDetails: vi.fn(),
  recordCashPayment: vi.fn(),
  voidCashPayment: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/payments", () => ({
  listPayments: mocks.listPayments,
  getPaymentDetails: mocks.getPaymentDetails,
  recordCashPayment: mocks.recordCashPayment,
  voidCashPayment: mocks.voidCashPayment,
}));

vi.mock("@/lib/billing", () => ({
  getBillPaymentHistory: vi.fn(),
}));

import { GET as listPaymentsRoute } from "../../app/api/payments/route";
import { GET as paymentDetailsRoute } from "../../app/api/payments/[id]/route";
import { POST as recordCashPaymentRoute } from "../../app/api/bills/[id]/payments/route";
import { POST as voidPaymentRoute } from "../../app/api/payments/[id]/void/route";

const adminId = "11111111-1111-4111-8111-111111111111";
const paymentId = "22222222-2222-4222-8222-222222222222";
const workerId = "33333333-3333-4333-8333-333333333333";

describe("payment API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ id: adminId, role: "ADMIN" });
    mocks.listPayments.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
      workers: [],
      stats: { collected: "0.00", outstanding: "0.00" },
    });
    mocks.getPaymentDetails.mockResolvedValue({ id: paymentId });
    mocks.recordCashPayment.mockResolvedValue({
      payment: { id: paymentId, amountPaid: "45.00" },
      billStatus: "PAID",
    });
    mocks.voidCashPayment.mockResolvedValue({
      paymentId,
      billStatus: "UNPAID",
    });
  });

  it("passes search, worker, date, and pagination filters to the list service", async () => {
    const request = new Request(
      "http://localhost/api/payments?search=Sara&page=2&pageSize=20&workerId=" +
      workerId +
        "&date=2026-12-07",
    );
    const response = await listPaymentsRoute(request);

    expect(response.status).toBe(200);
    expect(mocks.listPayments).toHaveBeenCalledWith({
      search: "Sara",
      workerId,
      date: "2026-12-07",
      page: 2,
      pageSize: 20,
    });
  });

  it("rejects malformed dates before querying", async () => {
    const response = await listPaymentsRoute(
      new Request("http://localhost/api/payments?date=2026-02-30"),
    );

    expect(response.status).toBe(400);
    expect(mocks.listPayments).not.toHaveBeenCalled();
  });

  it("loads details for the exact selected payment ID", async () => {
    const response = await paymentDetailsRoute(
      new Request(`http://localhost/api/payments/${paymentId}`),
      { params: Promise.resolve({ id: paymentId }) },
    );

    expect(response.status).toBe(200);
    expect(mocks.getPaymentDetails).toHaveBeenCalledWith(paymentId);
  });

  it("rejects invalid payment IDs and returns not found for missing payments", async () => {
    const invalid = await paymentDetailsRoute(
      new Request("http://localhost/api/payments/not-a-uuid"),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(invalid.status).toBe(400);
    expect(mocks.getPaymentDetails).not.toHaveBeenCalled();

    mocks.getPaymentDetails.mockRejectedValue(
      new ApiError(404, "NOT_FOUND", "Payment not found."),
    );
    const missing = await paymentDetailsRoute(
      new Request(`http://localhost/api/payments/${paymentId}`),
      { params: Promise.resolve({ id: paymentId }) },
    );
    expect(missing.status).toBe(404);
  });

  it("rejects non-admin access without loading payment data", async () => {
    mocks.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Not allowed."),
    );
    const response = await paymentDetailsRoute(
      new Request(`http://localhost/api/payments/${paymentId}`),
      { params: Promise.resolve({ id: paymentId }) },
    );

    expect(response.status).toBe(403);
    expect(mocks.getPaymentDetails).not.toHaveBeenCalled();
  });

  it("records only through the protected full-cash bill endpoint", async () => {
    const response = await recordCashPaymentRoute(
      new Request(`http://localhost/api/bills/${paymentId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountPaid: "45" }),
      }),
      { params: Promise.resolve({ id: paymentId }) },
    );

    expect(response.status).toBe(201);
    expect(mocks.recordCashPayment).toHaveBeenCalledWith(
      paymentId,
      { amountPaid: "45.00" },
      adminId,
    );
  });

  it("does not record or void payments for unauthorized users", async () => {
    mocks.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Not allowed."),
    );

    const record = await recordCashPaymentRoute(
      new Request(`http://localhost/api/bills/${paymentId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountPaid: "45.00" }),
      }),
      { params: Promise.resolve({ id: paymentId }) },
    );
    const voidPayment = await voidPaymentRoute(
      new Request(`http://localhost/api/payments/${paymentId}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Duplicate" }),
      }),
      { params: Promise.resolve({ id: paymentId }) },
    );

    expect(record.status).toBe(403);
    expect(voidPayment.status).toBe(403);
    expect(mocks.recordCashPayment).not.toHaveBeenCalled();
    expect(mocks.voidCashPayment).not.toHaveBeenCalled();
  });

  it("validates the payment void reason before calling the void service", async () => {
    const response = await voidPaymentRoute(
      new Request(`http://localhost/api/payments/${paymentId}/void`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "  " }),
      }),
      { params: Promise.resolve({ id: paymentId }) },
    );

    expect(response.status).toBe(400);
    expect(mocks.voidCashPayment).not.toHaveBeenCalled();
  });
});
