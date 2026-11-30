import assert from "node:assert/strict";
import test from "node:test";
import {
  allowsAuthentication,
  allowsPasswordAuthentication,
  mapUserRole,
} from "../../lib/roles.ts";
import { authRateLimitPolicy } from "../../lib/auth-rate-limit-policy.ts";

test("password authentication is available only to staff roles", () => {
  assert.equal(allowsPasswordAuthentication("worker"), true);
  assert.equal(allowsPasswordAuthentication("admin"), true);
  assert.equal(allowsPasswordAuthentication("customer"), false);
});

test("database roles map to the application roles used after login", () => {
  assert.equal(mapUserRole("WORKER"), "worker");
  assert.equal(mapUserRole("ADMIN"), "admin");
  assert.equal(mapUserRole("CUSTOMER"), "customer");
});

test("deactivated staff cannot authenticate with passwords", () => {
  assert.equal(allowsAuthentication("worker", "DEACTIVATED", "password"), false);
  assert.equal(allowsAuthentication("admin", "DEACTIVATED", "password"), false);
  assert.equal(allowsAuthentication("worker", "ACTIVE", "password"), true);
});

test("OTP sends and password login have explicit IP and identifier rate limits", () => {
  assert.deepEqual(authRateLimitPolicy.emailOtpSend, {
    maximum: 3,
    windowSeconds: 60,
  });
  assert.deepEqual(authRateLimitPolicy.phoneOtpSend, {
    maximum: 3,
    windowSeconds: 60,
  });
  assert.deepEqual(authRateLimitPolicy.passwordLogin, {
    maximum: 5,
    windowSeconds: 60,
  });
});