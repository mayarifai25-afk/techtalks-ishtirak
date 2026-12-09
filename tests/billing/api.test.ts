import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../lib/api";

const mocks = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listBillGenerationOptions: vi.fn(),
  listUnpaidBillOptions: vi.fn(),
  generateBillForApprovedReadingById: vi.fn(),
}));

vi.mock("@/lib/session", () => ({
  requireAdmin: mocks.requireAdmin,
}));

vi.mock("@/lib/billing", () => ({
  listBillGenerationOptions: mocks.listBillGenerationOptions,
  listUnpaidBillOptions: mocks.listUnpaidBillOptions,
  generateBillForApprovedReadingById: mocks.generateBillForApprovedReadingById,
}));

import { GET as generationOptionsRoute } from "../../app/api/bills/generation-options/route";
import { GET as unpaidBillOptionsRoute } from "../../app/api/bills/unpaid-options/route";
import { POST as generateBillRoute } from "../../app/api/bills/generate/route";

const adminId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const readingId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("manual bill generation routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireAdmin.mockResolvedValue({ id: adminId, role: "ADMIN" });
    mocks.listBillGenerationOptions.mockResolvedValue({ items: [] });
    mocks.listUnpaidBillOptions.mockResolvedValue({ items: [], total: 0 });
    mocks.generateBillForApprovedReadingById.mockResolvedValue({
      generated: true,
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      amount: "8.10",
    });
  });

  it("loads searchable unpaid bill options through the protected route", async () => {
    const response = await unpaidBillOptionsRoute(
      new Request("http://localhost/api/bills/unpaid-options?search=Omar"),
    );

    expect(response.status).toBe(200);
    expect(mocks.listUnpaidBillOptions).toHaveBeenCalledWith("Omar");

    mocks.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Not allowed."),
    );
    const unauthorized = await unpaidBillOptionsRoute(
      new Request("http://localhost/api/bills/unpaid-options"),
    );
    expect(unauthorized.status).toBe(403);
    expect(mocks.listUnpaidBillOptions).toHaveBeenCalledOnce();
  });

  it("protects the eligible-reading list and generation action with Admin authorization", async () => {
    const options = await generationOptionsRoute();
    expect(options.status).toBe(200);
    expect(mocks.listBillGenerationOptions).toHaveBeenCalledOnce();

    const generated = await generateBillRoute(
      new Request("http://localhost/api/bills/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readingId }),
      }),
    );
    expect(generated.status).toBe(201);
    expect(mocks.generateBillForApprovedReadingById).toHaveBeenCalledWith(readingId);
  });

  it("rejects malformed or unauthorized manual generation requests", async () => {
    const invalid = await generateBillRoute(
      new Request("http://localhost/api/bills/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ readingId: "not-a-uuid" }),
      }),
    );
    expect(invalid.status).toBe(400);
    expect(mocks.generateBillForApprovedReadingById).not.toHaveBeenCalled();

    mocks.requireAdmin.mockRejectedValue(
      new ApiError(403, "FORBIDDEN", "Not allowed."),
    );
    const unauthorized = await generationOptionsRoute();
    expect(unauthorized.status).toBe(403);
    expect(mocks.listBillGenerationOptions).not.toHaveBeenCalled();
  });
});
