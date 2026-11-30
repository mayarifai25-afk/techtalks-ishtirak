import assert from "node:assert/strict";
import test from "node:test";
import {
  allowsAuthentication,
  allowsCustomerOtpAuthentication,
  mapUserRole,
} from "../../lib/roles.ts";

test("only customer roles may use OTP authentication", () => {
  assert.equal(allowsCustomerOtpAuthentication("customer"), true);
  assert.equal(allowsCustomerOtpAuthentication("worker"), false);
  assert.equal(allowsCustomerOtpAuthentication("admin"), false);
});

test("deactivated customers cannot authenticate with OTP", () => {
  assert.equal(allowsAuthentication("customer", "DEACTIVATED", "otp"), false);
  assert.equal(allowsAuthentication("customer", "ACTIVE", "otp"), true);
});

test("OTP authorization works with database enum roles", () => {
  assert.equal(
    allowsCustomerOtpAuthentication(mapUserRole("CUSTOMER")),
    true,
  );
  assert.equal(
    allowsCustomerOtpAuthentication(mapUserRole("WORKER")),
    false,
  );
});