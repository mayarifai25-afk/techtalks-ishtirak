import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/provider";
import { BillingView } from "@/components/BillingView";

const billId = "11111111-1111-4111-8111-111111111111";
const readingId = "22222222-2222-4222-8222-222222222222";
const secondBillId = "55555555-5555-4555-8555-555555555555";

const bill = {
  id: billId,
  billingPeriod: "2026-12",
  consumptionKwh: "15.50",
  pricePerKwhSnapshot: "0.2000",
  fixedFeeSnapshot: "5.00",
  amount: "8.10",
  paidAmount: "0.00",
  remainingAmount: "8.10",
  issueDate: "2026-12-08",
  dueDate: "2026-12-18",
  billStatus: "UNPAID",
  customerId: "33333333-3333-4333-8333-333333333333",
  customerName: "Sara Mansour",
  meterId: "44444444-4444-4444-8444-444444444444",
  meterNumber: "M-001",
};
const secondBill = {
  ...bill,
  id: secondBillId,
  consumptionKwh: "20.00",
  amount: "9.00",
  paidAmount: "9.00",
  remainingAmount: "0.00",
  billStatus: "PAID",
  customerName: "Omar Khalil",
  meterNumber: "M-002",
};
const missingPreviousBill = {
  ...bill,
  id: "99999999-9999-4999-8999-999999999999",
  customerName: "Nora Haddad",
  meterNumber: "M-003",
};

let fetchMock: ReturnType<typeof vi.fn>;
let generationOptions: Array<{
  id: string;
  readingDate: string;
  readingValue: string;
  previousReadingValue: string;
  customerName: string;
  meterNumber: string;
  billingPeriod: string;
}> = [];

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderBilling() {
  return render(
    <I18nProvider initialLang="en">
      <BillingView />
    </I18nProvider>,
  );
}

beforeEach(() => {
  generationOptions = [{
    id: readingId,
    readingDate: "2026-12-07",
    readingValue: "105.50",
    previousReadingValue: "90.00",
    customerName: "Sara Mansour",
    meterNumber: "M-001",
    billingPeriod: "2026-12",
  }];
  fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost");
    if (url.pathname === "/api/bills" && init?.method !== "POST") {
      return response({ items: [bill, secondBill, missingPreviousBill], total: 3, page: 1, pageSize: 10 });
    }
    if (url.pathname === "/api/bills/generation-options") {
      return response({ items: generationOptions });
    }
    if (url.pathname === "/api/bills/generate" && init?.method === "POST") {
      generationOptions = [];
      return response({ generated: true, id: billId, amount: "8.10" }, 201);
    }
    if ([billId, secondBillId, missingPreviousBill.id].some((id) => url.pathname === `/api/bills/${id}`)) {
      const isSecondBill = url.pathname.endsWith(secondBillId);
      const isMissingPreviousBill = url.pathname.endsWith(missingPreviousBill.id);
      const selectedBill = isSecondBill ? secondBill : isMissingPreviousBill ? missingPreviousBill : bill;
      return response({
        bill: {
          ...selectedBill,
          customerPhone: "555-0100",
          customerAddress: "1 Main Street",
          customerArea: "Central",
          meterType: "Residential",
          meterStatus: "ACTIVE",
          installationDate: "2025-01-01",
          currentReadingId: isSecondBill ? "77777777-7777-4777-8777-777777777777" : readingId,
          currentReadingDate: isSecondBill ? "2026-12-10" : "2026-12-07",
          currentReadingValue: isSecondBill ? "120.00" : "105.50",
          previousReadingId: isSecondBill || isMissingPreviousBill ? "88888888-8888-4888-8888-888888888888" : null,
          previousReadingDate: isSecondBill ? "2026-12-01" : null,
          previousReadingValue: isSecondBill ? "100.00" : null,
        },
        payments: isSecondBill ? [{
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          amountPaid: "9.00",
          paymentDate: "2026-12-11T10:00:00.000Z",
          paymentMethod: "CASH",
          recordedByName: "Admin Two",
          voidedAt: null,
          voidReason: null,
          voidedByName: null,
        }] : [],
      });
    }
    return response({ code: "NOT_FOUND" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => vi.unstubAllGlobals());

describe("Billing dashboard", () => {
  it("generates a bill from an eligible approved reading through the manual API", async () => {
    renderBilling();

    await screen.findByText("Sara Mansour");
    const generateButton = screen.getByRole("button", { name: "Generate Bill" });
    expect(generateButton.className).toBe("btn");
    expect(generateButton.querySelector("svg path")?.getAttribute("d")).toBe("M12 5v14M5 12h14");
    fireEvent.click(generateButton);
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url, init]) =>
        url === "/api/bills/generation-options" && init?.cache === "no-store",
      )).toBe(true);
    });
    const readingSelect = await within(dialog).findByLabelText("Approved reading");
    await waitFor(() => expect(readingSelect.querySelectorAll("option")).toHaveLength(2));
    fireEvent.change(readingSelect, { target: { value: readingId } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm & Generate" }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => url === "/api/bills/generate");
      expect(call?.[1]).toMatchObject({
        method: "POST",
        body: JSON.stringify({ readingId }),
      });
    });
    expect(await screen.findByText("Bill generated successfully.")).toBeTruthy();
    await waitFor(() => {
      expect(fetchMock.mock.calls.filter(([url]) =>
        new URL(String(url), "http://localhost").pathname === "/api/bills",
      ).length).toBeGreaterThan(1);
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate Bill" }));
    const refreshedDialog = await screen.findByRole("dialog");
    expect(await within(refreshedDialog).findByText(/prior approved reading.*active subscription.*tariff effective/i)).toBeTruthy();
  });

  it("explains the eligibility rules when no readings can be billed", async () => {
    generationOptions = [];
    renderBilling();

    await screen.findByText("Sara Mansour");
    fireEvent.click(screen.getByRole("button", { name: "Generate Bill" }));
    const dialog = await screen.findByRole("dialog");
    const emptyState = await within(dialog).findByRole("status");

    expect(emptyState).toHaveTextContent(
      /prior approved reading.*active subscription.*tariff effective.*same meter.*calendar month/i,
    );
    expect(emptyState).not.toHaveTextContent(/same subscription and period/i);

    const optionsCalls = () => fetchMock.mock.calls.filter(([url]) =>
      url === "/api/bills/generation-options",
    ).length;
    const callsBeforeRefresh = optionsCalls();
    fireEvent.click(within(dialog).getByRole("button", { name: "Refresh eligible readings" }));
    await waitFor(() => expect(optionsCalls()).toBeGreaterThan(callsBeforeRefresh));
  });

  it("shows existing linked readings and treats a nullable previous reading as a valid null", async () => {
    renderBilling();
    await screen.findByText("Sara Mansour");
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    const dialog = await screen.findByRole("dialog");

    expect(await within(dialog).findByText("105.50")).toBeTruthy();
    expect(within(dialog).queryByText("One or more linked meter readings are unavailable.")).toBeNull();
    expect(within(dialog).getByText("1 Main Street")).toBeTruthy();
  });

  it("loads the actual current and previous readings for the selected bill", async () => {
    renderBilling();
    await screen.findByText("Omar Khalil");
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[1]);
    const dialog = await screen.findByRole("dialog");

    expect(await within(dialog).findByText("100.00")).toBeTruthy();
    expect(within(dialog).getByText("120.00")).toBeTruthy();
    expect(within(dialog).getByText(/Dec 1, 2026/)).toBeTruthy();
    expect(within(dialog).getByText("Omar Khalil")).toBeTruthy();
    expect(within(dialog).getByText("M-002")).toBeTruthy();
    expect(within(dialog).getByText("20.00")).toBeTruthy();
    expect(within(dialog).getByText("0.2000")).toBeTruthy();
    expect(within(dialog).getByText("$5.00")).toBeTruthy();
    expect(within(dialog).getByText(/Admin Two/)).toBeTruthy();
    expect(within(dialog).getByText(/Cash/)).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url === `/api/bills/${secondBillId}`)).toBe(true);
    expect(within(dialog).queryByText("One or more linked meter readings are unavailable.")).toBeNull();
  });

  it("warns when a non-null previous reading link cannot be loaded", async () => {
    renderBilling();
    await screen.findByText("Nora Haddad");
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[2]);
    const dialog = await screen.findByRole("dialog");

    expect(await within(dialog).findByText("One or more linked meter readings are unavailable.")).toBeTruthy();
    expect(within(dialog).getByText("Nora Haddad")).toBeTruthy();
  });
});
