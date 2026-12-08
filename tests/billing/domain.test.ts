import assert from "node:assert/strict";
import test from "node:test";
import {
  addCalendarDays,
  billingPeriodFromDate,
  calculateBillAmount,
  calculateConsumption,
  compareReadings,
  tariffIsEffectiveOn,
  validateFullCashPayment,
  validatePaymentVoid,
} from "../../lib/billing-domain.ts";

test("approved reading consumption uses exact decimal arithmetic and keeps baseline readings non-billable", () => {
  assert.equal(calculateConsumption("1430.00", null), null);
  assert.equal(calculateConsumption("1430.00", "1250.25"), "179.75");
  assert.equal(compareReadings("1250.10", "1250.09"), 1);
  assert.throws(() => calculateConsumption("10.00", "10.01"), RangeError);
});

test("bill amounts use exact arithmetic and round half up to cents", () => {
  assert.equal(calculateBillAmount("180.00", "0.3000", "5.00"), "59.00");
  assert.equal(calculateBillAmount("1.00", "0.0050", "0.00"), "0.01");
});

test("billing period and due date use calendar dates", () => {
  assert.equal(billingPeriodFromDate("2026-12-01"), "2026-12-01");
  assert.equal(addCalendarDays("2026-12-25", 10), "2027-01-04");
  assert.throws(() => billingPeriodFromDate("2026-02-30"), RangeError);
  assert.throws(() => addCalendarDays("2026-02-30", 10), RangeError);
});

test("tariff validity includes its effective date boundaries", () => {
  assert.equal(tariffIsEffectiveOn("2026-11-01", "2026-11-01", "2026-11-30"), true);
  assert.equal(tariffIsEffectiveOn("2026-12-01", "2026-11-01", "2026-11-30"), false);
  assert.equal(tariffIsEffectiveOn("2026-12-01", "2026-11-01", null), true);
});

test("cash payments must be the full positive bill amount and cannot repeat", () => {
  const base = {
    billStatus: "UNPAID" as const,
    activePaymentExists: false,
    amountPaid: "59.00",
    billAmount: "59.00",
  };
  assert.equal(validateFullCashPayment(base), null);
  assert.equal(
    validateFullCashPayment({ ...base, amountPaid: "58.99" }),
    "PAYMENT_MUST_EQUAL_BILL_AMOUNT",
  );
  assert.equal(
    validateFullCashPayment({ ...base, amountPaid: "59.01" }),
    "PAYMENT_MUST_EQUAL_BILL_AMOUNT",
  );
  assert.equal(
    validateFullCashPayment({ ...base, activePaymentExists: true }),
    "PAYMENT_ALREADY_RECORDED",
  );
  assert.equal(
    validateFullCashPayment({ ...base, billStatus: "PAID" }),
    "BILL_ALREADY_PAID",
  );
});

test("payment voiding requires an active payment and a paid bill", () => {
  assert.equal(
    validatePaymentVoid({ paymentIsVoided: false, billStatus: "PAID" }),
    null,
  );
  assert.equal(
    validatePaymentVoid({ paymentIsVoided: true, billStatus: "PAID" }),
    "PAYMENT_ALREADY_VOIDED",
  );
  assert.equal(
    validatePaymentVoid({ paymentIsVoided: false, billStatus: "UNPAID" }),
    "PAYMENT_BILL_STATE_MISMATCH",
  );
});
