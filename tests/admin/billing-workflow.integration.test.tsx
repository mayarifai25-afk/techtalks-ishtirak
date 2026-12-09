import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BillingView } from "@/components/BillingView";
import { PaymentsView } from "@/components/PaymentsView";
import { ReadingsView } from "@/components/ReadingsView";
import { I18nProvider } from "@/i18n/provider";

const readingId = "11111111-1111-4111-8111-111111111111";
const meterId = "22222222-2222-4222-8222-222222222222";
const previousReadingId = "33333333-3333-4333-8333-333333333333";
const billId = "44444444-4444-4444-8444-444444444444";
const paymentId = "55555555-5555-4555-8555-555555555555";

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

let readingStatus: "ACCEPTED" | "APPROVED";
let billStatus: "UNPAID" | "PAID";
let payment: {
  id: string;
  amountPaid: string;
  paymentDate: string;
  voidedAt: string | null;
  voidReason: string | null;
} | null;
let readingListRequest = deferred<Response>();
let billingListRequest = deferred<Response>();
let paymentListRequest = deferred<Response>();
let holdFirstReadingList: boolean;
let holdFirstBillingList: boolean;
let holdFirstPaymentList: boolean;
let fetchMock: ReturnType<typeof vi.fn>;

const reading = () => ({
  id: readingId,
  readingDate: "2026-12-07",
  customerName: "Sara Mansour",
  meterNumber: "M-001",
  meterId,
  readingValue: "105.50",
  previousApprovedValue: "90.00",
  previousApprovedDate: "2026-12-01",
  submittedByName: "Worker One",
  submittedByRole: "WORKER" as const,
  status: readingStatus,
  reviewReason: null,
  consumption: "15.50",
  createdAt: "2026-12-07T10:00:00.000Z",
});

const bill = () => ({
  id: billId,
  billingPeriod: "2026-12",
  consumptionKwh: "15.50",
  pricePerKwhSnapshot: "0.2000",
  fixedFeeSnapshot: "5.00",
  amount: "8.10",
  paidAmount: billStatus === "PAID" ? "8.10" : "0.00",
  remainingAmount: billStatus === "PAID" ? "0.00" : "8.10",
  issueDate: "2026-12-08",
  dueDate: "2026-12-18",
  billStatus,
  customerId: "66666666-6666-4666-8666-666666666666",
  customerName: "Sara Mansour",
  meterId,
  meterNumber: "M-001",
});

function paymentDetails() {
  if (!payment) return null;
  return {
    id: payment.id,
    billId,
    billingPeriod: "2026-12",
    billAmount: "8.10",
    billStatus,
    customerName: "Sara Mansour",
    paymentAmount: payment.amountPaid,
    paymentDate: payment.paymentDate,
    paymentMethod: "CASH" as const,
    recordedByName: "Admin One",
    recordedByRole: "ADMIN" as const,
    remainingBalance: payment.voidedAt ? "8.10" : "0.00",
    amountMatchesBill: true,
    voidedAt: payment.voidedAt,
    voidReason: payment.voidReason,
    voidedByName: payment.voidedAt ? "Admin One" : null,
  };
}

function renderDashboard(component: React.ReactNode) {
  return render(
    <I18nProvider initialLang="en">
      {component}
    </I18nProvider>,
  );
}

beforeEach(() => {
  readingStatus = "ACCEPTED";
  billStatus = "UNPAID";
  payment = null;
  readingListRequest = deferred<Response>();
  billingListRequest = deferred<Response>();
  paymentListRequest = deferred<Response>();
  holdFirstReadingList = true;
  holdFirstBillingList = true;
  holdFirstPaymentList = true;

  fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost");
    const method = init?.method?.toUpperCase() ?? "GET";

    if (url.pathname === "/api/admin/readings" && method === "GET") {
      if (holdFirstReadingList) {
        holdFirstReadingList = false;
        return readingListRequest.promise;
      }
      return response({
        items: [reading()],
        total: 1,
        page: 1,
        pageSize: 10,
        stats: { total: 1, accepted: readingStatus === "ACCEPTED" ? 1 : 0, pending: 0, rejected: 0 },
        customers: [],
        meters: [],
      });
    }

    if (url.pathname === `/api/admin/readings/${readingId}`) {
      if (method === "PATCH") {
        readingStatus = "APPROVED";
        billStatus = "UNPAID";
        return response({
          reading: {
            ...reading(),
            customerId: "66666666-6666-4666-8666-666666666666",
            customerPhone: "555-0100",
            customerAddress: "1 Main Street",
            customerArea: "Central",
            meterType: "Residential",
            meterStatus: "INSTALLED",
            previousApprovedReading: "90.00",
            reviewedAt: "2026-12-08T10:00:00.000Z",
            reviewedByName: "Admin One",
          },
          history: [],
          billing: { generated: true, id: billId, amount: "8.10" },
        });
      }
      return response({
        reading: {
          ...reading(),
          customerId: "66666666-6666-4666-8666-666666666666",
          customerPhone: "555-0100",
          customerAddress: "1 Main Street",
          customerArea: "Central",
          meterType: "Residential",
          meterStatus: "INSTALLED",
          previousApprovedReading: "90.00",
          reviewedAt: null,
          reviewedByName: null,
        },
        history: [],
      });
    }

    if (url.pathname === "/api/bills/generation-options") {
      return response({ items: [] });
    }
    if (url.pathname === "/api/bills" && method === "GET") {
      if (holdFirstBillingList) {
        holdFirstBillingList = false;
        return billingListRequest.promise;
      }
      const currentBill = bill();
      return response({ items: [currentBill], total: 1, page: 1, pageSize: 10 });
    }
    if (url.pathname === `/api/bills/${billId}` && method === "GET") {
      return response({
        bill: {
          ...bill(),
          customerPhone: "555-0100",
          customerAddress: "1 Main Street",
          customerArea: "Central",
          meterType: "Residential",
          meterStatus: "INSTALLED",
          installationDate: "2026-01-01",
          currentReadingId: readingId,
          currentReadingDate: "2026-12-07",
          currentReadingValue: "105.50",
          previousReadingId,
          previousReadingDate: "2026-12-01",
          previousReadingValue: "90.00",
        },
        payments: payment
          ? [{
              id: payment.id,
              amountPaid: payment.amountPaid,
              paymentDate: payment.paymentDate,
              paymentMethod: "CASH",
              recordedByName: "Admin One",
              voidedAt: payment.voidedAt,
              voidReason: payment.voidReason,
              voidedByName: payment.voidedAt ? "Admin One" : null,
            }]
          : [],
      });
    }

    if (url.pathname === "/api/payments" && method === "GET") {
      if (holdFirstPaymentList) {
        holdFirstPaymentList = false;
        return paymentListRequest.promise;
      }
      return response({
        items: payment
          ? [{
              id: payment.id,
              billId,
              billingPeriod: "2026-12",
              billAmount: "8.10",
              customerName: "Sara Mansour",
              amountPaid: payment.amountPaid,
              amountMatchesBill: true,
              paymentDate: payment.paymentDate,
              recordedByName: "Admin One",
              recordedByRole: "ADMIN",
            }]
          : [],
        total: payment ? 1 : 0,
        page: 1,
        pageSize: 10,
        workers: [],
        stats: {
          collected: payment && !payment.voidedAt ? "8.10" : "0.00",
          outstanding: billStatus === "UNPAID" ? "8.10" : "0.00",
        },
      });
    }
    if (url.pathname === `/api/payments/${paymentId}` && method === "GET") {
      return response(paymentDetails());
    }
    if (url.pathname === "/api/bills/unpaid-options" && method === "GET") {
      return response({
        items: billStatus === "UNPAID" && (!payment || payment.voidedAt)
          ? [{ id: billId, billingPeriod: "2026-12", amount: "8.10", customerName: "Sara Mansour" }]
          : [],
      });
    }
    if (url.pathname === `/api/bills/${billId}/payments` && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { amountPaid: string };
      payment = {
        id: paymentId,
        amountPaid: body.amountPaid,
        paymentDate: "2026-12-08T11:00:00.000Z",
        voidedAt: null,
        voidReason: null,
      };
      billStatus = "PAID";
      return response({ payment: { id: paymentId }, billStatus }, 201);
    }
    if (url.pathname === `/api/payments/${paymentId}/void` && method === "POST") {
      const body = JSON.parse(String(init?.body)) as { reason: string };
      if (payment) {
        payment.voidedAt = "2026-12-08T12:00:00.000Z";
        payment.voidReason = body.reason;
      }
      billStatus = "UNPAID";
      return response({ paymentId, billStatus });
    }
    return response({ code: "NOT_FOUND" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("admin readings, billing, and payments workflow", () => {
  it("propagates approval, generated bill, cash payment, and void across dashboards", async () => {
    const readingsPage = renderDashboard(<ReadingsView />);
    expect(readingsPage.container.querySelector('[aria-busy="true"]')).toBeTruthy();
    readingListRequest.resolve(response({ code: "INTERNAL_ERROR" }, 500));

    const readingsError = await screen.findByRole("alert");
    fireEvent.click(within(readingsError).getByRole("button", { name: "Retry" }));
    await screen.findByText("Sara Mansour");
    expect(fetchMock.mock.calls.some(([url, init]) =>
      new URL(String(url), "http://localhost").pathname === "/api/admin/readings" &&
      init?.cache === "no-store",
    )).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Review" }));
    const reviewDialog = await screen.findByRole("dialog");
    fireEvent.click(await within(reviewDialog).findByRole("button", { name: "Approve" }));
    expect(await screen.findByText(/Reading approved\. A bill of \$8\.10 was created\./)).toBeTruthy();
    readingsPage.unmount();

    const billingPage = renderDashboard(<BillingView />);
    expect(billingPage.container.querySelector('[aria-busy="true"]')).toBeTruthy();
    billingListRequest.resolve(response({ code: "INTERNAL_ERROR" }, 500));
    const billingError = await screen.findByRole("alert");
    fireEvent.click(within(billingError).getByRole("button", { name: "Retry" }));
    await screen.findByText("Sara Mansour");

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const billDialog = await screen.findByRole("dialog");
    await waitFor(() => expect(billDialog).toHaveTextContent("M-001"));
    expect(billDialog).toHaveTextContent("15.50");
    expect(billDialog).toHaveTextContent("$8.10");
    fireEvent.click(within(billDialog).getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByRole("button", { name: "Generate Bill" }));
    const generationDialog = await screen.findByRole("dialog");
    expect(await within(generationDialog).findByRole("status")).toHaveTextContent(
      /prior approved reading.*active subscription.*tariff effective.*same meter.*calendar month/i,
    );
    billingPage.unmount();

    const paymentsPage = renderDashboard(<PaymentsView />);
    expect(paymentsPage.container.querySelector('[aria-busy="true"]')).toBeTruthy();
    paymentListRequest.resolve(response({ code: "INTERNAL_ERROR" }, 500));
    const paymentError = await screen.findByRole("alert");
    fireEvent.click(within(paymentError).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) =>
      new URL(String(url), "http://localhost").pathname === "/api/payments",
    )).toBe(true));

    fireEvent.click(screen.getByRole("button", { name: "Record Payment" }));
    const recordDialog = await screen.findByRole("dialog");
    const billSelect = await within(recordDialog).findByLabelText("Unpaid bill");
    await waitFor(() => expect(billSelect.querySelectorAll("option")).toHaveLength(2));
    fireEvent.change(billSelect, { target: { value: billId } });
    fireEvent.click(within(recordDialog).getByRole("button", { name: "Record Payment" }));
    await screen.findByText("Full cash payment recorded and bill marked Paid.");
    await screen.findByText("55555555");
    expect(payment?.amountPaid).toBe("8.10");
    expect(billStatus).toBe("PAID");

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const paymentDialog = await screen.findByRole("dialog");
    expect(await within(paymentDialog).findByText("Paid")).toBeTruthy();
    fireEvent.click(within(paymentDialog).getByRole("button", { name: "Void" }));
    const voidDialog = (await screen.findAllByRole("dialog"))[1];
    fireEvent.change(within(voidDialog).getByLabelText("Reason for voiding"), {
      target: { value: "Duplicate entry" },
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    fireEvent.click(within(voidDialog).getByRole("button", { name: "Confirm Void" }));
    await screen.findByText("Payment voided; bill returned to Unpaid.");
    await screen.findByText("55555555");
    expect(payment?.voidReason).toBe("Duplicate entry");
    expect(billStatus).toBe("UNPAID");

    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const voidedPaymentDialog = await screen.findByRole("dialog");
    expect(await within(voidedPaymentDialog).findByText("Duplicate entry")).toBeTruthy();
    paymentsPage.unmount();

    renderDashboard(<BillingView />);
    await screen.findByText("Sara Mansour");
    expect(within(screen.getAllByRole("row")[1]).getByText("Unpaid")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    const finalBillDialog = await screen.findByRole("dialog");
    expect(await within(finalBillDialog).findByText("Duplicate entry")).toBeTruthy();
  });
});
