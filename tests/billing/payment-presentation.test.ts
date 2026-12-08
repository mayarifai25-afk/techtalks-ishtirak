import assert from "node:assert/strict";
import test from "node:test";
import {
  calculatePaymentBalance,
  formatPaymentMoney,
  paymentAmountMatchesBill,
} from "../../lib/payment-domain.ts";

test("payment amount and balance calculations preserve decimal precision", () => {
  assert.equal(calculatePaymentBalance("99999999.99", "0.01"), "99999999.98");
  assert.equal(calculatePaymentBalance("10.00", "11.25"), "-1.25");
  assert.equal(paymentAmountMatchesBill("100000.00", "100000.00"), true);
  assert.equal(paymentAmountMatchesBill("100000.00", "99999.99"), false);
});

test("payment currency formatting never emits NaN and rejects malformed database values", () => {
  assert.equal(formatPaymentMoney("37850.00", "en-US"), "$37,850.00");
  assert.equal(formatPaymentMoney("99999999.99", "en-US"), "$99,999,999.99");
  assert.equal(formatPaymentMoney("-0.50", "en-US"), "-$0.50");
  assert.throws(() => formatPaymentMoney("not-a-number", "en-US"), RangeError);
  assert.throws(() => formatPaymentMoney("1e10", "en-US"), RangeError);
});
