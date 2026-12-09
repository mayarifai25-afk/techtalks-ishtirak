import assert from "node:assert/strict";
import test from "node:test";
import {
  billingListQuery,
  cashPaymentSchema,
  paymentListQuery,
  paymentVoidSchema,
} from "../../lib/validation.ts";

test("billing query validates customer, month, status, and bounded pagination", () => {
  const valid = billingListQuery.safeParse({
    customerId: "11111111-1111-4111-8111-111111111111",
    billingPeriod: "2026-12",
    status: "UNPAID",
    page: "2",
    pageSize: "25",
  });
  assert.equal(valid.success, true);
  assert.equal(
    billingListQuery.safeParse({ billingPeriod: "2026-13" }).success,
    false,
  );
  assert.equal(
    billingListQuery.safeParse({ page: "0", pageSize: "100" }).success,
    false,
  );
});

test("cash payment accepts only positive decimal amounts with at most two places", () => {
  assert.equal(cashPaymentSchema.parse({ amountPaid: "59" }).amountPaid, "59.00");
  assert.equal(cashPaymentSchema.safeParse({ amountPaid: "0" }).success, false);
  assert.equal(cashPaymentSchema.safeParse({ amountPaid: "59.001" }).success, false);
  assert.equal(
    cashPaymentSchema.safeParse({ amountPaid: "59.00", paymentMethod: "CARD" }).success,
    false,
  );
});

test("payment filters and void reasons are validated", () => {
  assert.equal(paymentListQuery.safeParse({ status: "VOIDED" }).success, true);
  assert.equal(paymentListQuery.safeParse({ status: "OVERDUE" }).success, false);
  assert.equal(paymentVoidSchema.safeParse({ reason: "Duplicate entry" }).success, true);
  assert.equal(paymentVoidSchema.safeParse({ reason: "  " }).success, false);
});

test("payment filters accept a worker and a real calendar date with bounded pagination", () => {
  const parsed = paymentListQuery.parse({
    workerId: "11111111-1111-4111-8111-111111111111",
    date: "2026-12-07",
    page: "3",
    pageSize: "20",
  });
  assert.equal(parsed.workerId, "11111111-1111-4111-8111-111111111111");
  assert.equal(parsed.date, "2026-12-07");
  assert.equal(parsed.page, 3);
  assert.equal(parsed.pageSize, 20);
  assert.equal(paymentListQuery.safeParse({ date: "2026-02-30" }).success, false);
  assert.equal(paymentListQuery.safeParse({ workerId: "not-a-uuid" }).success, false);
});
