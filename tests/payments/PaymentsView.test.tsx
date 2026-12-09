import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/provider";
import { PaymentsView } from "@/components/PaymentsView";

const paymentId = "22222222-2222-4222-8222-222222222222";
const billId = "11111111-1111-4111-8111-111111111111";
const workerId = "33333333-3333-4333-8333-333333333333";
let unpaidBillOptions: Array<{
  id: string;
  billingPeriod: string;
  amount: string;
  customerName: string;
}> = [];

const row = {
  id: paymentId,
  billId,
  billingPeriod: "2026-12",
  billAmount: "40.00",
  billStatus: "PAID",
  customerName: "Sara Mansour",
  amountPaid: "40.00",
  amountMatchesBill: true,
  paymentDate: "2026-12-07T10:00:00.000Z",
  paymentMethod: "CASH",
  recordedByName: "Admin One",
  recordedByRole: "ADMIN",
  voidedAt: null,
  voidReason: null,
  voidedByName: null,
};

const details = {
  ...row,
  paymentAmount: row.amountPaid,
  remainingBalance: "0.00",
};

let fetchMock: ReturnType<typeof vi.fn>;

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function renderPayments(initialLang: "en" | "ar" = "en") {
  return render(
    <I18nProvider initialLang={initialLang}>
      <div dir={initialLang === "ar" ? "rtl" : "ltr"} lang={initialLang}>
        <PaymentsView />
      </div>
    </I18nProvider>,
  );
}

beforeEach(() => {
  unpaidBillOptions = [{
    id: billId,
    billingPeriod: "2026-12",
    amount: "40.00",
    customerName: "Sara Mansour",
  }];
  fetchMock = vi.fn(async (input: string) => {
    const url = new URL(input, "http://localhost");
    if (url.pathname === "/api/payments") {
      return response({
        items: [row],
        total: 21,
        page: Number(url.searchParams.get("page") ?? "1"),
        pageSize: 10,
        workers: [{ id: workerId, name: "Worker One" }],
        stats: {
          collected: "40.00",
          outstanding: "80.00",
        },
      });
    }
    if (url.pathname === `/api/payments/${paymentId}`) return response(details);
    if (url.pathname === "/api/bills/unpaid-options") {
      return response({ items: unpaidBillOptions, total: unpaidBillOptions.length });
    }
    if (url.pathname === `/api/bills/${billId}/payments`) {
      unpaidBillOptions = [];
      return response({ payment: { id: paymentId }, billStatus: "PAID" }, 201);
    }
    if (url.pathname === `/api/payments/${paymentId}/void`) {
      return response({ paymentId, billStatus: "UNPAID" });
    }
    return response({ code: "NOT_FOUND" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Payments dashboard", () => {
  it("renders the reference columns and loads details by the selected payment ID", async () => {
    renderPayments();

    await screen.findByText("Sara Mansour");
    expect(screen.getByText("Total Cash Collections")).toBeTruthy();
    expect(screen.getByText("Outstanding Amount")).toBeTruthy();
    expect(screen.queryByText("Partial Payments")).toBeNull();
    expect(screen.queryByText("Partially Paid")).toBeNull();
    expect(screen.getAllByText("$40.00").length).toBeGreaterThan(0);
    expect(screen.getByText("$80.00")).toBeTruthy();
    expect(screen.queryByText("$NaN")).toBeNull();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "Txn",
      "Date",
      "Customer",
      "Bill",
      "Amount",
      "Recorded By",
      "Action",
    ]);

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(new RegExp(billId))).toBeTruthy();
    expect(within(dialog).getByText(/Admin One/)).toBeTruthy();
    expect(within(dialog).getByText("Cash")).toBeTruthy();
    expect(within(dialog).getByText("$0.00")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url === `/api/payments/${paymentId}`)).toBe(true);
  });

  it("sends search, worker, date, and pagination to the list API", async () => {
    renderPayments();
    await screen.findByText("Sara Mansour");

    fireEvent.change(screen.getByLabelText("Worker filter"), {
      target: { value: workerId },
    });
    fireEvent.change(screen.getByLabelText("Date"), {
      target: { value: "2026-12-07" },
    });
    fireEvent.change(screen.getByLabelText("Search by customer or bill…"), {
      target: { value: "Sara" },
    });

    await waitFor(() => {
      const urls = fetchMock.mock.calls
        .map(([url]) => new URL(String(url), "http://localhost"))
        .filter((url) => url.pathname === "/api/payments");
      expect(urls.some((url) =>
        url.searchParams.get("search") === "Sara" &&
        url.searchParams.get("workerId") === workerId &&
        url.searchParams.get("date") === "2026-12-07",
      )).toBe(true);
    });

    fireEvent.click(screen.getByRole("button", { name: "2" }));
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) =>
        new URL(String(url), "http://localhost").searchParams.get("page") === "2",
      )).toBe(true);
    });
  });

  it("records the selected unpaid bill for its full amount only", async () => {
    renderPayments();
    await screen.findByText("Sara Mansour");
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));

    const dialog = await screen.findByRole("dialog");
    const billSelect = await within(dialog).findByLabelText("Unpaid bill");
    await waitFor(() => {
      expect(billSelect.querySelectorAll("option")).toHaveLength(2);
    });
    fireEvent.change(within(dialog).getByLabelText("Search customer or bill"), {
      target: { value: "Sara" },
    });
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => {
        const requestUrl = new URL(String(url), "http://localhost");
        return requestUrl.pathname === "/api/bills/unpaid-options" &&
          requestUrl.searchParams.get("search") === "Sara";
      })).toBe(true);
    });
    expect(within(dialog).getByRole("option", {
      name: new RegExp(`Sara Mansour.*${billId}.*2026-12.*\\$40\\.00`),
    })).toBeTruthy();
    fireEvent.change(billSelect, { target: { value: billId } });
    expect(within(dialog).getByText("$40.00")).toBeTruthy();
    const recordButton = within(dialog).getByRole("button", { name: "Record Payment" });
    await waitFor(() => expect((recordButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(recordButton);

    await waitFor(() => {
      const recordCall = fetchMock.mock.calls.find(([url]) =>
        url === `/api/bills/${billId}/payments`,
      );
      expect(recordCall?.[1]).toMatchObject({
        method: "POST",
        body: JSON.stringify({ amountPaid: "40.00" }),
      });
    });
    expect(fetchMock.mock.calls.some(([url, init]) =>
      String(url).includes("/api/bills/unpaid-options") && init?.cache === "no-store",
    )).toBe(true);
    await waitFor(() => {
      expect(fetchMock.mock.calls.filter(([url]) =>
        new URL(String(url), "http://localhost").pathname === "/api/payments",
      ).length).toBeGreaterThan(1);
    });

    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    const refreshedDialog = await screen.findByRole("dialog");
    expect(await within(refreshedDialog).findByText("No unpaid bills are available to record.")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url, init]) =>
      new URL(String(url), "http://localhost").pathname === "/api/payments" &&
        init?.cache === "no-store",
    )).toBe(true);
  });

  it("explains when no unpaid bills are available", async () => {
    unpaidBillOptions = [];
    renderPayments();
    await screen.findByText("Sara Mansour");
    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));

    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("No unpaid bills are available to record.")).toBeTruthy();
  });

  it("voids from the selected transaction details with a required reason", async () => {
    renderPayments();
    await screen.findByText("Sara Mansour");
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const detailsDialog = await screen.findByRole("dialog");
    fireEvent.click(await within(detailsDialog).findByRole("button", { name: "Void" }));

    const voidDialog = await screen.findAllByRole("dialog").then((dialogs) => dialogs[1]);
    fireEvent.change(within(voidDialog).getByLabelText("Reason for voiding"), {
      target: { value: "Duplicate entry" },
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(within(voidDialog).getByRole("button", { name: "Confirm Void" }));

    await waitFor(() => {
      const voidCall = fetchMock.mock.calls.find(([url]) =>
        url === `/api/payments/${paymentId}/void`,
      );
      expect(voidCall?.[1]).toMatchObject({
        method: "POST",
        body: JSON.stringify({ reason: "Duplicate entry" }),
      });
    });
  });

  it("renders translated payment labels inside an RTL Arabic container", async () => {
    const { container } = renderPayments("ar");
    await screen.findByText("المدفوعات");

    expect(container.querySelector('[dir="rtl"]')).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((header) => header.textContent)).toEqual([
      "المعاملة",
      "التاريخ",
      "العميل",
      "الفاتورة",
      "المبلغ",
      "سُجلت بواسطة",
      "الإجراء",
    ]);
  });
});
