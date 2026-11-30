import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCustomerIdentifier } from "../../lib/customer-identifier.ts";
import { customerSignupSchema } from "../../lib/validation.ts";

test("customer registration accepts an email without requiring a phone", () => {
  assert.deepEqual(normalizeCustomerIdentifier(" Customer@Example.com "), {
    kind: "email",
    value: "customer@example.com",
  });
});

test("customer registration accepts a Lebanese phone without requiring email", () => {
  assert.deepEqual(normalizeCustomerIdentifier("076 123 456"), {
    kind: "phone",
    value: "+96176123456",
  });
});

test("customer registration rejects a missing or invalid identifier", () => {
  assert.equal(normalizeCustomerIdentifier(undefined), null);
  assert.equal(normalizeCustomerIdentifier("not-an-email-or-phone"), null);
});

test("customer registration requires a 2-100 character name and 5-255 character address", () => {
  assert.equal(
    customerSignupSchema.safeParse({
      name: "Customer",
      address: "123 Main Street",
    }).success,
    true,
  );
  assert.equal(
    customerSignupSchema.safeParse({
      name: "A",
      address: "123 Main Street",
    }).success,
    false,
  );
  assert.equal(
    customerSignupSchema.safeParse({
      name: "Customer",
      address: "123",
    }).success,
    false,
  );
  assert.equal(
    customerSignupSchema.safeParse({
      name: "Customer",
      address: "123 Main Street",
      role: "admin",
      customerId: "8fdb2d45-5e8a-4a55-bf12-41f0cae37058",
      accountStatus: "ACTIVE",
    }).success,
    false,
  );
});