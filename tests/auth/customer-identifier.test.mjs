import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import {
  isLebanesePhoneNumber,
  normalizeCustomerIdentifier,
  normalizeCustomerOtpIdentifier,
} from "../../lib/customer-identifier.ts";

function createTestAuth() {
  const codes = { email: "", phone: "" };
  const normalizeBody = (kind, body) => {
    if (normalizeCustomerOtpIdentifier(body, kind)) return;
    throw APIError.fromStatus("BAD_REQUEST", {
      message: "Invalid identifier.",
    });
  };
  const auth = betterAuth({
    secret: "unit-test-secret-0123456789-abcdefghij",
    baseURL: "http://localhost:3000/api/auth",
    hooks: {
      before: createAuthMiddleware(({ path, body }) => {
        if (
          path === "/email-otp/send-verification-otp" ||
          path === "/sign-in/email-otp"
        ) {
          normalizeBody("email", body);
        }
        if (
          path === "/phone-number/send-otp" ||
          path === "/phone-number/verify"
        ) {
          normalizeBody("phone", body);
        }
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            const phone = typeof user.phoneNumber === "string";
            const id = user.id ?? randomUUID();
            return {
              data: {
                ...user,
                id,
                email: phone ? undefined : user.email.trim().toLowerCase(),
                phoneNumber: phone
                  ? user.phoneNumber
                  : `no-phone:${id}`,
                emailVerified: !phone,
                phoneNumberVerified: phone,
                role: "customer",
              },
            };
          },
        },
      },
    },
    user: {
      additionalFields: {
        role: { type: "string", defaultValue: "customer", input: false },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 600,
        sendVerificationOTP: ({ otp }) => {
          codes.email = otp;
        },
      }),
      phoneNumber({
        otpLength: 6,
        expiresIn: 600,
        phoneNumberValidator: isLebanesePhoneNumber,
        sendOTP: ({ code }) => {
          codes.phone = code;
        },
        signUpOnVerification: {
          getTempEmail: (value) =>
            `phone-${value.replace(/\D/g, "")}@test.invalid`,
          getTempName: () => "Test Customer",
        },
      }),
    ],
  });

  return { auth, codes };
}

async function signInByEmail(auth, codes, email) {
  await auth.api.sendVerificationOTP({
    body: { email, type: "sign-in" },
  });
  return auth.api.signInEmailOTP({
    body: { email, otp: codes.email },
  });
}

async function signInByPhone(auth, codes, phoneNumber) {
  await auth.api.sendPhoneNumberOTP({ body: { phoneNumber } });
  return auth.api.verifyPhoneNumber({
    body: { phoneNumber, code: codes.phone },
  });
}

test("email-only signup creates a customer account", async () => {
  const { auth, codes } = createTestAuth();
  const result = await signInByEmail(auth, codes, "Customer@Example.com");

  assert.equal(result.user.email, "customer@example.com");
  assert.equal(result.user.role, "customer");
  assert.match(result.user.phoneNumber, /^no-phone:/);
  assert.equal(result.user.emailVerified, true);
  assert.equal(result.user.phoneNumberVerified, false);
});

test("phone-only signup creates a customer account with a canonical number", async () => {
  const { auth, codes } = createTestAuth();
  const result = await signInByPhone(auth, codes, "076 123 456");

  assert.equal(result.user.phoneNumber, "+96176123456");
  assert.equal(result.user.role, "customer");
  assert.equal(result.user.email ?? null, null);
  assert.equal(result.user.emailVerified, false);
  assert.equal(result.user.phoneNumberVerified, true);
});

test("signup with no identifier is rejected", async () => {
  const { auth } = createTestAuth();

  assert.equal(normalizeCustomerIdentifier(undefined), null);
  await assert.rejects(
    auth.api.sendVerificationOTP({ body: { type: "sign-in" } }),
    /Invalid identifier/,
  );
});

test("signup with an invalid identifier is rejected with a generic error", async () => {
  const { auth } = createTestAuth();

  await assert.rejects(
    auth.api.sendVerificationOTP({
      body: { email: "not-an-email-or-phone", type: "sign-in" },
    }),
    /Invalid identifier/,
  );
});

test("a repeat email signup verifies into the existing account", async () => {
  const { auth, codes } = createTestAuth();
  const first = await signInByEmail(auth, codes, "Repeat@Example.com");
  const second = await signInByEmail(auth, codes, "repeat@example.com");

  assert.equal(second.user.id, first.user.id);
});

test("a repeat phone signup verifies into the existing account", async () => {
  const { auth, codes } = createTestAuth();
  const first = await signInByPhone(auth, codes, "076 123 456");
  const second = await signInByPhone(auth, codes, "+961 76 123 456");

  assert.equal(second.user.id, first.user.id);
});

test("email-only customers receive distinct unique phone placeholders", async () => {
  const { auth, codes } = createTestAuth();
  const first = await signInByEmail(auth, codes, "one@example.com");
  const second = await signInByEmail(auth, codes, "two@example.com");

  assert.notEqual(first.user.phoneNumber, second.user.phoneNumber);
  assert.match(first.user.phoneNumber, new RegExp(`^no-phone:${first.user.id}$`));
  assert.match(second.user.phoneNumber, new RegExp(`^no-phone:${second.user.id}$`));
});
