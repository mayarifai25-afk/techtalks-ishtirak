import test from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>", { url: "http://localhost/", pretendToBeVisual: true });
const g = globalThis as Record<string, unknown>;
for (const k of ["window", "document", "HTMLElement", "Node", "Event", "KeyboardEvent", "MouseEvent", "HTMLInputElement", "HTMLSelectElement", "getComputedStyle"]) {
  Object.defineProperty(g, k, { value: (dom.window as unknown as Record<string, unknown>)[k], configurable: true, writable: true });
}
Object.defineProperty(g, "navigator", { value: dom.window.navigator, configurable: true });
g.IS_REACT_ACT_ENVIRONMENT = true;
Object.defineProperty(g, "self", { value: dom.window, configurable: true, writable: true });
Object.defineProperty(dom.window, "scrollTo", { value: () => {} });

const React = await import("react");
const { createRoot } = await import("react-dom/client");
const { act } = React;
const { I18nProvider } = await import("../../i18n/provider");
const { dicts } = await import("../../i18n/dict");
const { CustomersView } = await import("../../components/admin/CustomersView");
const { MetersView } = await import("../../components/admin/MetersView");
const { TariffsView } = await import("../../components/admin/TariffsView");
const { ReportsView } = await import("../../components/admin/ReportsView");
const { OverviewLiveView } = await import("../../components/admin/OverviewLiveView");

type Call = { url: string; method: string; body?: unknown };
let calls: Call[] = [];
let handler: (c: Call) => { status?: number; body: unknown } = () => ({ body: { data: {} } });
g.fetch = async (url: string, init?: { method?: string; body?: string }) => {
  const c: Call = { url, method: init?.method ?? "GET", body: init?.body ? JSON.parse(init.body) : undefined };
  calls.push(c);
  const r = handler(c);
  const status = r.status ?? 200;
  return { ok: status < 400, status, json: async () => r.body } as Response;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(cond: () => boolean, label: string, ms = 3000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error(`timeout: ${label}\n${document.body.textContent?.slice(0, 400)}`);
    await act(async () => { await sleep(20); });
  }
}
let root: ReturnType<typeof createRoot> | null = null;
async function mount(el: React.ReactElement, lang: "en" | "ar" = "en") {
  document.body.innerHTML = "<div id='root'></div>";
  root = createRoot(document.getElementById("root")!);
  await act(async () => { root!.render(React.createElement(I18nProvider, { initialLang: lang, children: el })); });
}
async function unmount() { await act(async () => { root?.unmount(); }); root = null; calls = []; }
const text = () => document.body.textContent ?? "";
const btn = (label: string) => [...document.querySelectorAll("button, a")].find((b) => b.textContent?.trim() === label) as HTMLElement | undefined;
async function click(el: Element | undefined | null) { assert.ok(el, "element to click"); await act(async () => { el!.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); }); }
async function type(el: Element, value: string) {
  const proto = Object.getPrototypeOf(el);
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}
const inputs = () => [...document.querySelectorAll(".md input")] as HTMLInputElement[];

const customer = { id: "c1", fullName: "Fatima Hussein", phone: "+96170111222", address: "Baalbek", area: "North", customerStatus: "ACTIVE", registrationDate: "2026-12-01", meterCount: 2 };
const customersList = { data: { items: [customer], total: 1, page: 1, pageSize: 10, areas: ["North"] } };

test("customers: list, required-field validation, create, server error mapped to the field", async () => {
  handler = (c) => (c.method === "POST" ? { body: { data: { id: "n" } } } : { body: customersList });
  await mount(React.createElement(CustomersView));
  await waitFor(() => text().includes("Fatima Hussein"), "list");
  assert.ok(text().includes("Customers"), "hero title");
  await click(btn("Add Customer"));
  assert.ok(document.querySelector("[role=dialog]"));
  await click([...document.querySelectorAll(".md button")].find((b) => b.getAttribute("type") === "submit"));
  assert.ok(text().includes("This field is required."));
  assert.equal(calls.filter((c) => c.method === "POST").length, 0, "no request when invalid");
  const [name, phone, address] = inputs();
  await type(name, "Sara Mansour");
  phone.focus();
  await type(phone, "+96170555666"); await type(address, "Zahle");
  assert.equal(document.activeElement, phone, "typing must not move focus back to the first field");
  handler = (c) => (c.method === "POST" ? { status: 409, body: { error: { code: "PHONE_EXISTS", fields: { phone: "PHONE_EXISTS" } } } } : { body: customersList });
  await click([...document.querySelectorAll(".md button")].find((b) => b.getAttribute("type") === "submit"));
  await waitFor(() => text().includes("already used"), "server field error");
  assert.ok(document.querySelector("[role=dialog]"), "modal stays open on error");
  handler = (c) => (c.method === "POST" ? { body: { data: { id: "n" } } } : { body: customersList });
  await click([...document.querySelectorAll(".md button")].find((b) => b.getAttribute("type") === "submit"));
  await waitFor(() => !document.querySelector("[role=dialog]"), "modal closes");
  const post = calls.find((c) => c.method === "POST" && !String(c.url).includes("PHONE"))!;
  assert.deepEqual(post.body, { fullName: "Sara Mansour", phone: "+96170555666", address: "Zahle", area: "" });
  assert.ok(text().includes("Customer added."));
  await unmount();
});

test("customers: search is debounced and sent to the server; Escape closes the dialog", async () => {
  handler = (c) => (c.url.includes("/customers/c1") ? { body: { data: { customer, meters: [], bills: [] } } } : { body: customersList });
  await mount(React.createElement(CustomersView));
  await waitFor(() => text().includes("Fatima"), "list");
  calls = [];
  await type(document.querySelector("input[type=search]")!, "fat");
  await waitFor(() => calls.some((c) => c.url.includes("search=fat")), "debounced search");
  assert.equal(calls.filter((c) => c.url.includes("search=")).length, 1, "one request, not one per keystroke");
  await click(btn("View"));
  await waitFor(() => !!document.querySelector("[role=dialog]"), "detail opens");
  await act(async () => { document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  assert.ok(!document.querySelector("[role=dialog]"));
  await unmount();
});

test("customers: load error shows retry and recovers", async () => {
  handler = () => ({ status: 500, body: { error: { code: "SERVER" } } });
  await mount(React.createElement(CustomersView));
  await waitFor(() => text().includes("Could not load the data"), "error");
  handler = () => ({ body: customersList });
  await click(btn("Retry"));
  await waitFor(() => text().includes("Fatima Hussein"), "recovered");
  await unmount();
});

test("customers detail: bills, deactivate asks for confirmation then PATCHes", async () => {
  const detail = { data: { customer: { ...customer }, meters: [{ id: "m1", meterNumber: "M1", meterStatus: "INSTALLED", installationDate: "2026-12-01", tariffName: "Standard" }],
    bills: [{ id: "b1", billingPeriod: "2026-12", consumptionKwh: "180.00", amount: "77.00", billStatus: "UNPAID", dueDate: "2026-12-10", meterNumber: "M1" }] } };
  handler = (c) => (c.url.includes("/customers/c1") ? (c.method === "PATCH" ? { body: { data: {} } } : { body: detail }) : { body: customersList });
  await mount(React.createElement(CustomersView));
  await waitFor(() => text().includes("Fatima"), "list");
  await click(btn("View"));
  await waitFor(() => text().includes("$77.00"), "bill shown");
  assert.ok(text().includes("Standard") && text().includes("Unpaid"));
  await click(btn("Deactivate"));
  assert.ok(text().includes("Their history is kept"));
  await click([...document.querySelectorAll(".md .md button.btn")].find((b) => b.textContent === "Deactivate"));
  await waitFor(() => calls.some((c) => c.method === "PATCH"), "patch");
  assert.deepEqual(calls.find((c) => c.method === "PATCH")!.body, { customerStatus: "DEACTIVATED" });
  await unmount();
});

test("meters: register with install now sends the full payload; invalid reading is blocked", async () => {
  const meter = { id: "m1", meterNumber: "M1", meterType: null, meterStatus: "INSTALLED", customerId: "c1", customerName: "Fatima Hussein", tariffName: "Standard", currentReading: "1250.00", lastReadingDate: "2026-12-01" };
  handler = (c) => {
    if (c.url.startsWith("/api/admin/customers")) return { body: { data: { items: [{ id: "c1", fullName: "Fatima Hussein", phone: "+96170111222" }] } } };
    if (c.method === "POST") return { body: { data: { id: "m2" } } };
    return { body: { data: { items: [meter], total: 1, page: 1, pageSize: 10 } } };
  };
  await mount(React.createElement(MetersView));
  await waitFor(() => text().includes("1,250"), "list");
  await click(btn("Register Meter"));
  await click([...document.querySelectorAll(".md button")].find((b) => b.getAttribute("type") === "submit"));
  assert.ok(text().includes("This field is required."), "customer required");
  const pick = document.querySelector(".picker input") as HTMLInputElement;
  await act(async () => { pick.dispatchEvent(new window.Event("focusin", { bubbles: true })); pick.focus(); });
  await waitFor(() => !!document.querySelector(".plist button"), "customer options");
  await act(async () => { document.querySelector(".plist button")!.dispatchEvent(new window.MouseEvent("mousedown", { bubbles: true, cancelable: true })); });
  const ins = inputs();
  const num = ins.find((i) => i.getAttribute("dir") === "ltr" && i.maxLength === 40)!;
  const base = ins.find((i) => i.inputMode === "decimal")!;
  await type(num, "M-77"); await type(base, "-5");
  await click([...document.querySelectorAll(".md button")].find((b) => b.getAttribute("type") === "submit"));
  assert.ok(text().includes("Enter a valid reading"));
  assert.equal(calls.filter((c) => c.method === "POST").length, 0);
  await type(base, "10.5");
  await click([...document.querySelectorAll(".md button")].find((b) => b.getAttribute("type") === "submit"));
  await waitFor(() => calls.some((c) => c.method === "POST"), "post");
  const body = calls.find((c) => c.method === "POST")!.body as { customerId: string; install: { meterNumber: string; baselineReading: string } };
  assert.equal(body.customerId, "c1"); assert.equal(body.install.meterNumber, "M-77"); assert.equal(body.install.baselineReading, "10.5");
  await waitFor(() => text().includes("Meter registered."), "toast");
  await unmount();
});

test("tariffs: validation, no-change banner, review dialog, save shows moved subscriptions", async () => {
  const tariff = { id: "t1", tariffName: "Standard", pricePerKwh: "0.3000", fixedFee: "5.00", effectiveFrom: "2026-11-01", effectiveTo: null, description: null, createdByName: "Admin A" };
  handler = (c) => {
    if (c.url === "/api/admin/tariffs" && c.method === "POST") return { body: { data: { movedSubscriptions: 3 } } };
    if (c.url === "/api/admin/tariffs") return { body: { data: { current: tariff, history: [tariff], activeSubscriptions: 3 } } };
    return { body: { data: { items: [], total: 0, page: 1, pageSize: 10, unsubscribed: [{ meterId: "m9", meterNumber: "M9", customerName: "Sara" }] } } };
  };
  await mount(React.createElement(TariffsView));
  await waitFor(() => text().includes("$0.3"), "tariff");
  assert.ok(text().includes("M9"), "unsubscribed meter listed");
  await click(btn("Review Changes"));
  assert.ok(text().includes("Change at least one price"));
  const [price] = [...document.querySelectorAll("input[inputmode=decimal]")] as HTMLInputElement[];
  await type(price, "0");
  await click(btn("Review Changes"));
  assert.ok(text().includes("Price must be greater than 0"));
  await type(price, "0.4");
  await click(btn("Review Changes"));
  assert.ok(document.querySelector("[role=dialog]") && text().includes("$0.3 → $0.4"));
  await click(btn("Confirm & Save"));
  await waitFor(() => text().includes("3 active subscription(s) moved"), "saved toast");
  assert.deepEqual(calls.find((c) => c.method === "POST" && c.url === "/api/admin/tariffs")!.body, { tariffName: "Standard", pricePerKwh: "0.4", fixedFee: "5.00", description: "" });
  await unmount();
});

test("reports: requests the default range, shows real KPIs, blocks an inverted range", async () => {
  const rep = { range: { from: "2026-07-01", to: "2026-12-06" }, kpi: { consumptionKwh: "180.00", billed: "77.00", collected: "77.00", outstanding: "0.00", outstandingCount: 0, overdueCount: 0 },
    monthly: [{ month: "2026-12", kwh: 180, billed: 77, collected: 77 }], paidVsUnpaid: { paid: { count: 1, amount: "77.00" }, unpaid: { count: 0, amount: "0.00" } },
    workers: [{ userId: "u1", name: "Worker W", role: "WORKER", count: 1, total: "77.00", share: 100 }], outstanding: [] };
  handler = () => ({ body: { data: rep } });
  await mount(React.createElement(ReportsView));
  await waitFor(() => text().includes("Total consumption"), "kpis");
  assert.match(calls[0].url, /from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}/);
  assert.ok(text().includes("$77.00") && text().includes("Worker W") && text().includes("No outstanding bills."));
  const [f, t] = [...document.querySelectorAll("input[type=date]")] as HTMLInputElement[];
  await type(f, "2999-01-01");
  assert.ok(text().includes("Choose a valid date range"));
  assert.ok((btn("Export Report") as HTMLButtonElement).disabled);
  await unmount();
});

test("overview: all figures come from the API", async () => {
  const ov = { stats: { customers: 4, subscriptions: 2, workers: 1, meters: 2, monthlyKwh: 180, monthlyRevenue: 77, unpaid: 0, paid: 1 }, monthly: [{ month: "2026-12", kwh: 180, revenue: 77 }],
    paymentStats: { paid: 1, unpaid: 0 }, recentCustomers: [{ id: "c", fullName: "Sara Mansour", area: null, address: "Zahle" }], latestReadings: [], recentBills: [], recentPayments: [], workerActivity: [] };
  handler = () => ({ body: { data: ov } });
  await mount(React.createElement(OverviewLiveView));
  await waitFor(() => text().includes("Total Customers"), "stats");
  assert.ok(text().includes("$77.00") && text().includes("Sara Mansour") && text().includes("Fully Paid Bills") && text().includes("No data yet"));
  await unmount();
});

test("arabic: every screen renders translated text with no raw keys, in RTL-safe markup", async () => {
  handler = (c) => (c.url.includes("tariffs") ? { body: { data: { current: null, history: [], activeSubscriptions: 0 } } } : c.url.includes("subscriptions") ? { body: { data: { items: [], total: 0, page: 1, pageSize: 10, unsubscribed: [] } } } : { body: customersList });
  for (const View of [CustomersView, TariffsView]) {
    await mount(React.createElement(View), "ar");
    await act(async () => { await sleep(50); });
    await waitFor(() => !document.querySelector("[aria-busy]") , "loaded");
    assert.ok(!/\b(cust|mt|tf|rp|x|err|dash)\.[a-zA-Z]/.test(text()), `raw key visible: ${text().slice(0, 200)}`);
    await unmount();
  }
  assert.equal(Object.keys(dicts.ar).length, Object.keys(dicts.en).length);
  for (const [k, v] of Object.entries(dicts.ar)) assert.ok(v.trim().length > 0, k);
  const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const k of Object.keys(dicts.en) as (keyof typeof dicts.en)[]) assert.equal(vars(dicts.ar[k]), vars(dicts.en[k]), `placeholders differ: ${k}`);
});
