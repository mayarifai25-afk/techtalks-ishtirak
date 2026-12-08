import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { customers } from "../../db/customer-table";
import { bills, meterReadings, meters, payments, subscriptions, tariffs } from "../../db/ishtirak-tables";
import { users } from "../../db/schema";
import { createCustomer, getCustomerDetail, listCustomers, updateCustomer } from "../../lib/admin/customers";
import { getMeterDetail, listMeters, registerMeter, updateMeter } from "../../lib/admin/meters";
import { buildOverview } from "../../lib/admin/overview";
import { buildReport } from "../../lib/admin/reports";
import { endSubscription, listSubscriptions, startSubscription } from "../../lib/admin/subscriptions";
import { createTariffVersion, getCurrentTariff, getTariffOverview } from "../../lib/admin/tariffs";
import { HttpError, todayBeirut } from "../../lib/admin/util";
import { computeBillAmount } from "../../lib/billing";
import { customerCreateSchema, installSchema, tariffCreateSchema } from "../../lib/admin/validation";

const client = new PGlite();
const db = drizzle(client);
// Tables that already exist in the team's database (as defined by db/schema.ts, worker-table.ts and the ORIGINAL customer-table.ts)
await client.exec(`
  CREATE TYPE user_role AS ENUM ('ADMIN','WORKER','CUSTOMER');
  CREATE TYPE account_status AS ENUM ('ACTIVE','DEACTIVATED');
  CREATE TABLE customers (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, phone text NOT NULL UNIQUE, address text NOT NULL);
  INSERT INTO customers (full_name, phone, address) VALUES ('Old Existing Customer', '+96170000999', 'Old St');
  CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), full_name text NOT NULL, phone text NOT NULL UNIQUE, email text UNIQUE, password_hash text NOT NULL,
    role user_role NOT NULL, account_status account_status NOT NULL DEFAULT 'ACTIVE', customer_id uuid UNIQUE REFERENCES customers(id), created_at timestamp NOT NULL DEFAULT now(),
    email_verified boolean NOT NULL DEFAULT false, phone_verified boolean NOT NULL DEFAULT false, updated_at timestamp NOT NULL DEFAULT now());
  CREATE TABLE workers (id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT, hire_date date, job_title text);
`);
const migration = readFileSync(new URL("../../sql/ishtirak_sprint2.sql", import.meta.url), "utf8");
await client.exec(migration);
await client.exec(migration); // idempotent: second run must not fail

const [admin] = await db.insert(users).values({ fullName: "Admin A", phone: "+96170000001", passwordHash: "x", role: "ADMIN" }).returning();
const [worker] = await db.insert(users).values({ fullName: "Worker W", phone: "+96170000002", passwordHash: "x", role: "WORKER" }).returning();
await client.exec(`INSERT INTO workers (id, user_id) VALUES (gen_random_uuid(), '${worker.id}')`);
const code = async (p: Promise<unknown>) => { try { await p; return "OK"; } catch (e) { return e instanceof HttpError ? e.code : `ERR:${(e as Error).message}`; } };

test("migration: existing customer keeps data and gets defaults", async () => {
  const [c] = await db.select().from(customers).where(eq(customers.phone, "+96170000999"));
  assert.equal(c.customerStatus, "ACTIVE"); assert.equal(c.area, null); assert.ok(c.registrationDate);
});

test("customers: create, duplicate phone, search with literal %, deactivate disables login", async () => {
  const a = await createCustomer(db, { fullName: "Fatima Hussein", phone: "+96170111222", address: "Baalbek", area: "North" });
  assert.equal(await code(createCustomer(db, { fullName: "Dup", phone: "+96170111222", address: "x" })), "PHONE_EXISTS");
  await createCustomer(db, { fullName: "100% Real", phone: "+96170333444", address: "Zahle" });
  const r1 = await listCustomers(db, { search: "%", page: 1, pageSize: 10 });
  assert.equal(r1.total, 1); assert.equal(r1.items[0].fullName, "100% Real");
  const r2 = await listCustomers(db, { area: "North", page: 1, pageSize: 10 });
  assert.deepEqual(r2.items.map((i) => i.fullName), ["Fatima Hussein"]); assert.ok(r2.areas.includes("North"));
  const [cu] = await db.insert(users).values({ fullName: "Fatima Hussein", phone: "+96170111222", passwordHash: "x", role: "CUSTOMER", customerId: a.id }).returning();
  await updateCustomer(db, a.id, { customerStatus: "DEACTIVATED" });
  assert.equal((await db.select().from(users).where(eq(users.id, cu.id)))[0].accountStatus, "DEACTIVATED");
  await updateCustomer(db, a.id, { customerStatus: "ACTIVE" });
  assert.equal((await db.select().from(users).where(eq(users.id, cu.id)))[0].accountStatus, "ACTIVE");
  assert.equal(await code(updateCustomer(db, crypto.randomUUID(), { fullName: "x" })), "NOT_FOUND");
  assert.equal(await code(updateCustomer(db, a.id, { phone: "+96170333444" })), "PHONE_EXISTS");
});

let customerId = "", meterId = "";
test("tariffs: first tariff, version change closes old one, no-change rejected, one current", async () => {
  customerId = (await listCustomers(db, { search: "Fatima", page: 1, pageSize: 5 })).items[0].id;
  assert.equal(await getCurrentTariff(db), null);
  assert.equal(await code(registerMeter(db, admin.id, { customerId, install: { meterNumber: "M1", baselineReading: "1250.00", installationDate: todayBeirut() } })), "NO_ACTIVE_TARIFF");
  assert.equal((await db.select().from(meters)).length, 0, "failed install must roll back the meter");
  const t1 = await createTariffVersion(db, admin.id, { tariffName: "Standard", pricePerKwh: "0.3000", fixedFee: "5.00" });
  assert.equal(t1.movedSubscriptions, 0);
  assert.equal(await code(createTariffVersion(db, admin.id, { tariffName: "Standard", pricePerKwh: "0.30", fixedFee: "5" })), "NO_CHANGE");
  meterId = await registerMeter(db, admin.id, { customerId, meterType: "single-phase", install: { meterNumber: "M1", baselineReading: "1250.00", installationDate: todayBeirut() } });
  const t2 = await createTariffVersion(db, admin.id, { tariffName: "Standard", pricePerKwh: "0.4000", fixedFee: "5.00" });
  assert.equal(t2.movedSubscriptions, 1);
  const ov = await getTariffOverview(db);
  assert.equal(ov.current?.pricePerKwh, "0.4000"); assert.equal(ov.history.length, 2);
  assert.ok(ov.history[1].effectiveTo, "old tariff closed");
  const subs = await db.select().from(subscriptions); assert.equal(subs[0].tariffId, t2.tariff.id);
  await assert.rejects(client.query(`INSERT INTO tariffs (tariff_name, price_per_kwh, fixed_fee, effective_from, created_by) VALUES ('x', 1, 1, current_date, '${admin.id}')`));
});

test("meters: register+install atomically, baseline row, duplicates, history lock, deactivate/reactivate", async () => {
  const d = await getMeterDetail(db, meterId);
  assert.equal(d.meter.meterStatus, "INSTALLED"); assert.equal(d.subscription?.tariffName, "Standard");
  assert.equal(d.readings.length, 1); assert.equal(d.readings[0].isBaseline, true); assert.equal(d.hasReadings, false);
  assert.equal(await code(registerMeter(db, admin.id, { customerId, install: { meterNumber: "M1", baselineReading: "5", installationDate: todayBeirut() } })), "METER_EXISTS");
  assert.equal((await db.select().from(meters)).length, 1, "duplicate must roll back");
  const awaiting = await registerMeter(db, admin.id, { customerId });
  assert.equal(await code(updateMeter(db, admin.id, awaiting, { action: "DEACTIVATE", install: undefined })), "OK");
  assert.equal(await code(updateMeter(db, admin.id, awaiting, { action: "DEACTIVATE" })), "BAD_STATE");
  await updateMeter(db, admin.id, awaiting, { action: "REACTIVATE" });
  assert.equal((await getMeterDetail(db, awaiting)).meter.meterStatus, "AWAITING_INSTALLATION");
  await updateMeter(db, admin.id, awaiting, { action: "INSTALL", install: { meterNumber: "M2", baselineReading: "10.50", installationDate: todayBeirut() } });
  assert.equal(await code(updateMeter(db, admin.id, awaiting, { action: "INSTALL", install: { meterNumber: "M3", baselineReading: "1", installationDate: todayBeirut() } })), "BAD_STATE");
  assert.equal(await code(updateMeter(db, admin.id, awaiting, { action: "INSTALL" as const, install: { meterNumber: "M1", baselineReading: "1", installationDate: todayBeirut() } })), "BAD_STATE");
  // reassign allowed while no real readings, then blocked
  const other = await createCustomer(db, { fullName: "Sara Mansour", phone: "+96170555666", address: "x" });
  assert.equal(await code(updateMeter(db, admin.id, awaiting, { customerId: other.id })), "OK");
  await db.insert(meterReadings).values({ meterId: awaiting, readingValue: "20.00", readingDate: "2099-01-01", status: "ACCEPTED", submittedBy: worker.id, photoData: Buffer.from([1, 2, 3]), photoMime: "image/jpeg" });
  assert.equal(await code(updateMeter(db, admin.id, awaiting, { customerId })), "HAS_HISTORY");
  // deactivate ends the subscription, reactivate starts a new one
  await updateMeter(db, admin.id, awaiting, { action: "DEACTIVATE" });
  const afterDeact = await db.select().from(subscriptions).where(eq(subscriptions.meterId, awaiting));
  assert.equal(afterDeact[0].subscriptionStatus, "ENDED");
  await updateMeter(db, admin.id, awaiting, { action: "REACTIVATE" });
  assert.equal((await db.select().from(subscriptions).where(eq(subscriptions.meterId, awaiting))).length, 2);
  const list = await listMeters(db, { search: "sara", page: 1, pageSize: 10 });
  assert.equal(list.total, 1); assert.equal(list.items[0].currentReading, "20.00"); assert.equal(list.items[0].meterNumber, "M2");
  assert.equal((await listMeters(db, { status: "INSTALLED", page: 1, pageSize: 10 })).total, 2);
  const cd = await getCustomerDetail(db, customerId);
  assert.equal(cd.meters.length, 1); assert.equal(cd.meters[0].tariffName, "Standard");
});

test("subscriptions: list, unsubscribed, start/end rules", async () => {
  const l = await listSubscriptions(db, { status: "ACTIVE", page: 1, pageSize: 10 });
  assert.equal(l.total, 2);
  const sub = l.items.find((s) => s.meterNumber === "M1")!;
  await endSubscription(db, sub.id);
  assert.equal(await code(endSubscription(db, sub.id)), "BAD_STATE");
  assert.equal(await code(endSubscription(db, crypto.randomUUID())), "NOT_FOUND");
  assert.deepEqual((await listSubscriptions(db, { page: 1, pageSize: 10 })).unsubscribed.map((u) => u.meterNumber), ["M1"]);
  await startSubscription(db, meterId);
  assert.equal(await code(startSubscription(db, meterId)), "CONFLICT");
  assert.equal(await code(startSubscription(db, crypto.randomUUID())), "NOT_FOUND");
});

test("reports + overview: real numbers from bills and payments, DB enforces the bill formula", async () => {
  const [base] = await db.select().from(meterReadings).where(eq(meterReadings.meterId, meterId));
  const today = todayBeirut();
  const photo = Buffer.from([1]);
  const [cur] = await db.insert(meterReadings).values({ meterId, readingValue: "1430.00", readingDate: "2099-02-01", status: "ACCEPTED", submittedBy: worker.id, photoData: photo, photoMime: "image/png" }).returning();
  const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.meterId, meterId)).limit(1);
  const amount = computeBillAmount("180.00", "0.4000", "5.00"); assert.equal(amount, "77.00");
  const row = { subscriptionId: sub.id, billingPeriod: today.slice(0, 7), currentReadingId: cur.id, previousReadingId: base.id, consumptionKwh: "180.00", pricePerKwhSnapshot: "0.4000", fixedFeeSnapshot: "5.00", issueDate: today, dueDate: "2000-01-01" };
  await assert.rejects(db.insert(bills).values({ ...row, amount: "59.00" }), "wrong amount must be rejected by the database");
  const [bill] = await db.insert(bills).values({ ...row, amount }).returning();
  const rep0 = await buildReport(db);
  assert.equal(rep0.kpi.billed, "77.00"); assert.equal(rep0.kpi.collected, "0.00"); assert.equal(rep0.kpi.outstanding, "77.00");
  assert.equal(rep0.paidVsUnpaid.unpaid.count, 1); assert.equal(rep0.kpi.overdueCount, 1); assert.equal(rep0.outstanding[0].customerName, "Fatima Hussein");
  assert.equal(rep0.monthly.length, 6);
  await db.insert(payments).values({ billId: bill.id, amountPaid: "77.00", recordedBy: worker.id });
  await db.update(bills).set({ billStatus: "PAID" }).where(eq(bills.id, bill.id));
  await assert.rejects(db.insert(payments).values({ billId: bill.id, amountPaid: "77.00", recordedBy: worker.id }), "second active payment rejected");
  const rep = await buildReport(db);
  assert.equal(rep.kpi.collected, "77.00"); assert.equal(rep.kpi.outstanding, "0.00");
  assert.deepEqual(rep.workers.map((w) => [w.name, w.total, w.share]), [["Worker W", "77.00", 100]]);
  assert.equal(rep.paidVsUnpaid.paid.count, 1);
  assert.equal((await buildReport(db, "2020-01-01", "2020-03-31")).kpi.billed, "0.00");
  assert.equal(await code(buildReport(db, "2026-05-01", "2026-01-01")), "INVALID_RANGE");
  assert.equal(await code(buildReport(db, "2000-01-01", "2026-01-01")), "INVALID_RANGE");
  const ov = await buildOverview(db);
  assert.equal(ov.stats.customers, 4); assert.equal(ov.stats.meters, 2); assert.equal(ov.stats.workers, 1);
  assert.equal(ov.stats.paid, 1); assert.equal(ov.stats.unpaid, 0); assert.equal(ov.stats.monthlyKwh, 180); assert.equal(ov.stats.monthlyRevenue, 77);
  assert.equal(ov.recentBills[0].customerName, "Fatima Hussein"); assert.equal(ov.recentPayments.length, 1);
  assert.equal(ov.workerActivity[0].readings, 2); assert.equal(ov.workerActivity[0].cash, 77);
  assert.equal(ov.latestReadings.length, 2);
  assert.equal((await db.select().from(tariffs)).length, 2);
});

test("validation schemas", () => {
  assert.equal(customerCreateSchema.safeParse({ fullName: " A ", phone: "+961 70 111 222", address: "x" }).data?.phone, "+96170111222");
  assert.equal(customerCreateSchema.safeParse({ fullName: "", phone: "abc", address: "" }).success, false);
  const t = tariffCreateSchema.safeParse({ pricePerKwh: 0.3, fixedFee: "5" }); assert.equal(t.data?.pricePerKwh, "0.3"); assert.equal(t.data?.tariffName, "Standard");
  for (const bad of [{ pricePerKwh: 0, fixedFee: 1 }, { pricePerKwh: "0.12345", fixedFee: 1 }, { pricePerKwh: -1, fixedFee: 1 }, { pricePerKwh: 1, fixedFee: "1.234" }, { pricePerKwh: 1, fixedFee: "abc" }, { pricePerKwh: 1e21, fixedFee: 1 }])
    assert.equal(tariffCreateSchema.safeParse(bad).success, false, JSON.stringify(bad));
  assert.equal(installSchema.safeParse({ meterNumber: "M1", baselineReading: "0", installationDate: "2020-01-31" }).success, true);
  for (const bad of [{ meterNumber: "M1", baselineReading: "-1", installationDate: "2020-01-31" }, { meterNumber: "M1", baselineReading: "1", installationDate: "2020-02-31" }, { meterNumber: "M1", baselineReading: "1", installationDate: "2999-01-01" }, { meterNumber: " ", baselineReading: "1", installationDate: "2020-01-01" }])
    assert.equal(installSchema.safeParse(bad).success, false, JSON.stringify(bad));
});
