import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/i18n/provider";
import { ReadingsView } from "@/components/ReadingsView";

const firstId = "11111111-1111-4111-8111-111111111111";
const secondId = "22222222-2222-4222-8222-222222222222";

const rows = [
  {
    id: firstId,
    readingDate: "2026-12-07",
    customerName: "Sara Mansour",
    meterNumber: "M-001",
    meterId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    readingValue: "105.50",
    previousApprovedValue: "90.00",
    previousApprovedDate: "2026-12-01",
    submittedByName: "Admin One",
    submittedByRole: "ADMIN",
    status: "APPROVED",
    reviewReason: null,
    consumption: "15.50",
    createdAt: "2026-12-07T10:00:00.000Z",
  },
  {
    id: secondId,
    readingDate: "2026-12-08",
    customerName: "Omar Khalil",
    meterNumber: "M-002",
    meterId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    readingValue: "205.00",
    previousApprovedValue: null,
    previousApprovedDate: null,
    submittedByName: "Worker One",
    submittedByRole: "WORKER",
    status: "ACCEPTED",
    reviewReason: null,
    consumption: null,
    createdAt: "2026-12-08T10:00:00.000Z",
  },
];

let fetchMock: ReturnType<typeof vi.fn>;

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: status < 400, data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function details(id: string) {
  const row = rows.find((item) => item.id === id)!;
  return {
    reading: {
      ...row,
      customerId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      customerPhone: "555-0100",
      customerAddress: "1 Main Street",
      customerArea: "Central",
      previousApprovedReading: row.previousApprovedValue,
      previousApprovedDate: row.previousApprovedDate,
      reviewedAt: "2026-12-09T10:00:00.000Z",
      reviewedByName: "Admin Reviewer",
    },
    history: [],
  };
}

beforeEach(() => {
  fetchMock = vi.fn(async (input: string) => {
    const url = new URL(input, "http://localhost");
    if (url.pathname === "/api/admin/readings") {
      return response({
        items: rows,
        total: rows.length,
        page: 1,
        pageSize: 10,
        stats: { total: 2, accepted: 1, pending: 0, rejected: 1 },
        customers: [],
        meters: [],
      });
    }
    if (url.pathname === `/api/admin/readings/${firstId}`) return response(details(firstId));
    if (url.pathname === `/api/admin/readings/${secondId}`) return response(details(secondId));
    return response({ code: "NOT_FOUND" }, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe("Readings dashboard", () => {
  it.each([
    [
      "en",
      "All Statuses",
      ["All Statuses", "Accepted", "Flagged", "Approved", "Rejected"],
    ],
    [
      "ar",
      "كل الحالات",
      ["كل الحالات", "مقبولة", "معلّمة للمراجعة", "تمت الموافقة", "مرفوضة"],
    ],
  ] as const)(
    "shows only supported reading status options in %s",
    async (language, allStatusesLabel, expectedLabels) => {
      render(
        <I18nProvider initialLang={language}>
          <ReadingsView />
        </I18nProvider>,
      );

      await screen.findByText("Sara Mansour");
      const statusFilter = screen.getByRole("combobox", {
        name: allStatusesLabel,
      });

      expect(
        Array.from(
          statusFilter.querySelectorAll("option"),
          (option) => option.value,
        ),
      ).toEqual(["", "ACCEPTED", "FLAGGED", "APPROVED", "REJECTED"]);
      expect(
        Array.from(
          statusFilter.querySelectorAll("option"),
          (option) => option.textContent?.trim(),
        ),
      ).toEqual(expectedLabels);
      expect(
        within(statusFilter).queryByRole("option", {
          name: /new value|قيمة جديدة/i,
        }),
      ).toBeNull();
    },
  );

  it("shows a selected-reading View action separately from review actions", async () => {
    render(
      <I18nProvider initialLang="en">
        <ReadingsView />
      </I18nProvider>,
    );

    await screen.findByText("Sara Mansour");
    expect(screen.getAllByRole("button", { name: "View" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Review" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Register Meter" })).toBeNull();

    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("1 Main Street")).toBeTruthy();
    expect(within(dialog).getByText("Admin Reviewer")).toBeTruthy();
    expect(within(dialog).getByText("15.50")).toBeTruthy();
    expect(within(dialog).getByText(/Dec 1, 2026/)).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => url === `/api/admin/readings/${firstId}`)).toBe(true);

    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[1]);
    const secondDialog = await screen.findByRole("dialog");
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([url]) => url === `/api/admin/readings/${secondId}`)).toBe(true);
    });
    expect(within(secondDialog).getByText("Omar Khalil")).toBeTruthy();
    expect(within(secondDialog).queryByRole("button", { name: "Approve" })).toBeNull();
  });
});
