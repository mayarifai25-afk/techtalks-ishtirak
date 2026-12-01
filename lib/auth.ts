import { randomUUID } from "node:crypto";
import { betterAuth, type BetterAuthOptions, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { customers } from "@/db/customer-table";
import * as schema from "@/db/schema";
import { account, session, users, verification } from "@/db/schema";
import { sendPasswordEmail, sendVerificationOtpEmail } from "@/lib/email";
import { sendPhoneVerificationOtp } from "@/lib/phone";
import {
  enforceAuthRateLimit,
  getRequestIp,
} from "@/lib/auth-rate-limit";
import { authRateLimitPolicy } from "@/lib/auth-rate-limit-policy";
import {
  allowsAuthentication,
  isDatabaseUserRole,
  isUserRole,
  mapUserRole,
  type UserRole,
} from "@/lib/roles";
import {
  buildStaffAccountRows,
  buildCustomerAccountRows,
  executeOrderedInsertBatch,
  getServerAssignedStaffFields,
  runStaffCleanupInOrder,
} from "@/lib/auth-user-records";
import { workers } from "@/db/worker-table";
import {
  isLebanesePhoneNumber,
  normalizeCustomerOtpIdentifier,
  normalizeLebanesePhoneNumber,
} from "@/lib/customer-identifier";
import { customerSignupSchema } from "@/lib/validation";

export const internalStaffRoleHeader = "x-ishtirak-staff-role";
export const internalStaffUserIdHeader = "x-ishtirak-staff-user-id";
export const internalWorkerIdHeader = "x-ishtirak-worker-id";
const customerNameHeader = "x-ishtirak-customer-name";
const customerAddressHeader = "x-ishtirak-customer-address";
export const authIntentHeader = "x-ishtirak-intent";

const hideUnusedImageField = {
  id: "hide-unused-user-image",
  schema: {
    user: {
      fields: {
        image: {
          type: "string",
          required: false,
          fieldName: "customerId",
          input: false,
          returned: false,
        },
      },
    },
  },
} satisfies BetterAuthPlugin;

const database = (options: BetterAuthOptions) => {
  const adapter = drizzleAdapter(db, {
    provider: "pg",
    schema,
  })(options);
  const create = adapter.create;
  const update = adapter.update;
  const findOne = adapter.findOne;

  return {
    ...adapter,
    create: async (params: Parameters<typeof create>[0]) => {
      if (!isAuthUserModel(params.model)) return create(params);

      const role = getApplicationRole(params.data.role);
      if (role === "worker") {
        const id =
          typeof params.data.id === "string" ? params.data.id : randomUUID();
        const workerId =
          typeof params.data.workerId === "string"
            ? params.data.workerId
            : null;
        const fullName = params.data.fullName ?? params.data.name;
        const email = params.data.email;
        if (
          !workerId ||
          typeof fullName !== "string" ||
          typeof email !== "string"
        ) {
          throw invalidCredentials();
        }

        const createdAt =
          params.data.createdAt instanceof Date
            ? params.data.createdAt
            : new Date();
        const rows = buildStaffAccountRows({
          userId: id,
          workerId,
          role,
          fullName,
          email,
          emailVerified: params.data.emailVerified === true,
          createdAt,
          updatedAt:
            params.data.updatedAt instanceof Date
              ? params.data.updatedAt
              : createdAt,
        });
        if (!rows.worker) throw invalidCredentials();

        try {
          const [createdUsers] = await executeOrderedInsertBatch(
            (statements) => db.batch(statements),
            db.insert(users).values(rows.user).returning(),
            db.insert(workers).values(rows.worker),
          );
          const createdUser = createdUsers[0];
          if (!createdUser) throw new Error("Worker user insert returned no row.");
          return toAuthUser(createdUser);
        } catch {
          try {
            await cleanupStaffAccount(id);
          } catch {
            console.error("Worker signup cleanup was incomplete.");
          }
          console.error("Could not create the worker account.");
          throw APIError.fromStatus("INTERNAL_SERVER_ERROR", {
            message: "Unable to complete account creation.",
          });
        }
      }

      if (role !== "customer") {
        return create(params);
      }

      const id =
        typeof params.data.id === "string" ? params.data.id : randomUUID();
      const inputPhone = params.data.phone ?? params.data.phoneNumber;
      const phone =
        typeof inputPhone === "string" &&
        !inputPhone.startsWith("no-phone:")
          ? normalizeLebanesePhoneNumber(inputPhone)
          : null;
      if (
        typeof inputPhone === "string" &&
        !phone &&
        inputPhone !== `no-phone:${id}`
      ) {
        throw invalidIdentifier();
      }

      const profile = customerSignupSchema.safeParse({
        name: params.data.fullName ?? params.data.name,
        address: params.data.customerAddress,
      });
      if (!profile.success) {
        throw APIError.fromStatus("BAD_REQUEST", {
          message: "Invalid account details.",
        });
      }

      const email =
        typeof params.data.email === "string"
          ? params.data.email.trim().toLowerCase()
          : null;
      if (!phone && !email) throw invalidIdentifier();
      const createdAt =
        params.data.createdAt instanceof Date
          ? params.data.createdAt
          : new Date();
      const updatedAt =
        params.data.updatedAt instanceof Date
          ? params.data.updatedAt
          : createdAt;
      const rows = buildCustomerAccountRows({
        userId: id,
        fullName: profile.data.name,
        address: profile.data.address,
        phone,
        email,
        emailVerified: params.data.emailVerified === true,
        phoneVerified:
          params.data.phoneVerified === true ||
          params.data.phoneNumberVerified === true,
        createdAt,
        updatedAt,
      });

      try {
        const [, createdUsers] = await executeOrderedInsertBatch(
          (statements) => db.batch(statements),
          db.insert(customers).values(rows.customer),
          db.insert(users).values(rows.user).returning(),
        );
        const createdUser = createdUsers[0];
        if (!createdUser) throw new Error("Customer insert returned no user.");
        return toAuthUser(createdUser);
      } catch (error) {
        try {
          await db.batch([
            db.delete(users).where(eq(users.id, id)),
            db.delete(customers).where(eq(customers.id, rows.customerId)),
          ]);
        } catch (cleanupError) {
          console.error("Could not clean up a failed customer signup.", cleanupError);
        }
        console.error("Could not create a customer account.", error);
        throw APIError.fromStatus("INTERNAL_SERVER_ERROR", {
          message: "Unable to complete sign-up.",
        });
      }
    },
    update: async (params: Parameters<typeof update>[0]) => {
      const inputPhone = params.update.phone ?? params.update.phoneNumber;
      if (
        !isAuthUserModel(params.model) ||
        typeof inputPhone !== "string"
      ) {
        return update(params);
      }

      const userId = params.where.find((condition) => condition.field === "id")
        ?.value;
      const phone = normalizeLebanesePhoneNumber(inputPhone);
      if (typeof userId !== "string" || !phone) throw invalidIdentifier();

      const [currentUser] = await db
        .select({
          id: users.id,
          role: users.role,
          accountStatus: users.accountStatus,
          customerId: users.customerId,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (
        !currentUser ||
        mapUserRole(currentUser.role) !== "customer" ||
        currentUser.accountStatus !== "ACTIVE" ||
        !currentUser.customerId
      ) {
        throw invalidCredentials();
      }

      const [existingPhone] = await db
        .select({ id: users.id })
        .from(users)
        .where(normalizedPhoneCondition(phone))
        .limit(1);
      if (existingPhone && existingPhone.id !== userId) {
        throw invalidCredentials();
      }

      const [existingCustomer] = await db
        .select({ id: customers.id })
        .from(customers)
        .where(normalizedCustomerPhoneCondition(phone))
        .limit(1);
      if (existingCustomer && existingCustomer.id !== currentUser.customerId) {
        throw invalidCredentials();
      }

      try {
        const [updatedUsers, updatedCustomers] = await db.batch([
          db.update(users)
            .set({
              phone,
              phoneVerified: true,
              updatedAt: new Date(),
            })
            .where(eq(users.id, userId))
            .returning(),
          db.update(customers)
            .set({ phone })
            .where(eq(customers.id, currentUser.customerId))
            .returning({ id: customers.id }),
        ]);
        const updatedUser = updatedUsers[0];
        if (!updatedUser || !updatedCustomers[0]) {
          throw new Error("Phone update returned no rows.");
        }
        return toAuthUser(updatedUser);
      } catch (error) {
        console.error("Could not save a verified customer phone.", error);
        throw invalidCredentials();
      }
    },
    findOne: async (params: Parameters<typeof findOne>[0]) => {
      if (
        isAuthUserModel(params.model) &&
        params.where?.length === 1
      ) {
        const condition = params.where[0];
        if (
          condition.field === "email" &&
          (!condition.operator || condition.operator === "eq") &&
          typeof condition.value === "string"
        ) {
          const [user] = await db
            .select()
            .from(users)
            .where(sql`lower(${users.email}) = ${condition.value.toLowerCase()}`)
            .limit(1);
          if (!user) return null;

          const authUser = toAuthUser(user);

          // better-auth asks for the user together with its accounts
          // (join: { account: true }) during email/password sign-in.
          const join = (params as { join?: Record<string, unknown> }).join;
          if (join && "account" in join) {
            const accounts = await db
              .select()
              .from(account)
              .where(eq(account.userId, user.id));
            return { ...authUser, account: accounts } as never;
          }

          return authUser;
        }

        if (
          (condition.field === "phoneNumber" || condition.field === "phone") &&
          (!condition.operator || condition.operator === "eq") &&
          typeof condition.value === "string"
        ) {
          const [user] = await db
            .select()
            .from(users)
            .where(normalizedPhoneCondition(condition.value))
            .limit(1);
          return user ? toAuthUser(user) : null;
        }
      }

      return findOne(params);
    },
  };
};

export const auth = betterAuth({
  database,

  hooks: {
    before: createAuthMiddleware(async (context) => {
      const body =
        context.body && typeof context.body === "object"
          ? (context.body as Record<string, unknown>)
          : {};

      if (context.path === "/sign-up/email" && context.request) {
        throw APIError.fromStatus("FORBIDDEN", {
          message: "Public password sign-up is unavailable.",
        });
      }

      if (context.path === "/sign-in/email") {
        const email =
          typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        body.email = email;
        const passwordLimit = authRateLimitPolicy.passwordLogin;
        await enforceAuthRateLimit(
          `ip:password:${getRequestIp(context.request)}`,
          passwordLimit.maximum,
          passwordLimit.windowSeconds,
        );
        if (email) {
          await enforceAuthRateLimit(
            `password-email:${email}`,
            passwordLimit.maximum,
            passwordLimit.windowSeconds,
          );
          const [existingUser] = await db
            .select({
              role: users.role,
              accountStatus: users.accountStatus,
            })
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`)
            .limit(1);
          if (
            existingUser?.accountStatus === "DEACTIVATED" ||
            (existingUser &&
              !allowsAuthentication(
                mapUserRole(existingUser.role),
                existingUser.accountStatus,
                "password",
              ))
          ) {
            throw invalidCredentials();
          }
        }
      }

      if (
        context.path === "/email-otp/send-verification-otp" ||
        context.path === "/sign-in/email-otp"
      ) {
        const email = normalizeCustomerOtpIdentifier(body, "email");
        if (!email) throw invalidIdentifier();

        if (context.path === "/email-otp/send-verification-otp") {
          if (body.type !== "sign-in") {
            throw APIError.fromStatus("BAD_REQUEST", {
              message: "Invalid verification request.",
            });
          }
          const sendLimit = authRateLimitPolicy.emailOtpSend;
          await enforceAuthRateLimit(
            `ip:email-otp:${getRequestIp(context.request)}`,
            sendLimit.maximum,
            sendLimit.windowSeconds,
          );
          await enforceAuthRateLimit(
            `otp-email:${email}`,
            sendLimit.maximum,
            sendLimit.windowSeconds,
          );
        } else {
          const verificationLimit = authRateLimitPolicy.otpVerify;
          await enforceAuthRateLimit(
            `otp-email-verify:${email}`,
            verificationLimit.maximum,
            verificationLimit.windowSeconds,
          );
        }

        const [existingUser] = await db
          .select({
            role: users.role,
            accountStatus: users.accountStatus,
          })
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .limit(1);
        if (
          existingUser?.accountStatus === "DEACTIVATED" ||
          (existingUser &&
            !allowsAuthentication(
              mapUserRole(existingUser.role),
              existingUser.accountStatus,
              "otp",
            ))
        ) {
          throw invalidCredentials();
        }

        // Only when SENDING the code: make sure register/login intent
        // matches whether the account already exists.
        if (context.path === "/email-otp/send-verification-otp") {
          assertIntentMatches(getIntent(context), Boolean(existingUser));
        }
      }

      if (
        context.path === "/phone-number/send-otp" ||
        context.path === "/phone-number/verify"
      ) {
        const phone = normalizeCustomerOtpIdentifier(body, "phone");
        if (!phone) throw invalidIdentifier();

        const sendingOtp = context.path === "/phone-number/send-otp";
        const phoneLimit = sendingOtp
          ? authRateLimitPolicy.phoneOtpSend
          : authRateLimitPolicy.otpVerify;
        await enforceAuthRateLimit(
          `ip:phone-otp:${getRequestIp(context.request)}`,
          phoneLimit.maximum,
          phoneLimit.windowSeconds,
        );
        await enforceAuthRateLimit(
          `otp-phone:${phone}`,
          phoneLimit.maximum,
          phoneLimit.windowSeconds,
        );
        const [existingUser] = await db
          .select({
            role: users.role,
            accountStatus: users.accountStatus,
          })
          .from(users)
          .where(normalizedPhoneCondition(phone))
          .limit(1);
        if (
          existingUser?.accountStatus === "DEACTIVATED" ||
          (existingUser &&
            !allowsAuthentication(
              mapUserRole(existingUser.role),
              existingUser.accountStatus,
              "otp",
            ))
        ) {
          throw invalidCredentials();
        }

        if (sendingOtp) {
          assertIntentMatches(getIntent(context), Boolean(existingUser));
        }
      }

      if (context.path === "/sign-in/phone-number") {
        throw invalidCredentials();
      }

      if (
        context.path === "/phone-number/request-password-reset" ||
        context.path === "/phone-number/reset-password"
      ) {
        throw invalidCredentials();
      }

      if (context.path === "/request-password-reset") {
        const email =
          typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
        if (email) {
          const [existingUser] = await db
            .select({
              role: users.role,
              accountStatus: users.accountStatus,
            })
            .from(users)
            .where(sql`lower(${users.email}) = ${email}`)
            .limit(1);
          if (
            existingUser?.accountStatus === "DEACTIVATED" ||
            (existingUser &&
              !allowsAuthentication(
                mapUserRole(existingUser.role),
                existingUser.accountStatus,
                "password",
              ))
          ) {
            throw invalidCredentials();
          }
        }
      }

      if (context.path === "/reset-password") {
        const token =
          typeof body.token === "string"
            ? body.token
            : typeof context.query?.token === "string"
              ? context.query.token
              : "";
        if (token) {
          const [resetToken] = await db
            .select({ userId: verification.value })
            .from(verification)
            .where(eq(verification.identifier, `reset-password:${token}`))
            .limit(1);
          if (resetToken) {
            const [existingUser] = await db
              .select({
                role: users.role,
                accountStatus: users.accountStatus,
              })
              .from(users)
              .where(sql`${users.id}::text = ${resetToken.userId}`)
              .limit(1);
            if (
              existingUser?.accountStatus === "DEACTIVATED" ||
              (existingUser &&
                !allowsAuthentication(
                  mapUserRole(existingUser.role),
                  existingUser.accountStatus,
                  "password",
                ))
            ) {
              throw invalidCredentials();
            }
          }
        }
      }
    }),
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          const staffRole = getContextHeader(context, internalStaffRoleHeader);
          const requestedStaffRole =
            !context?.request &&
            context?.path === "/sign-up/email" &&
            isUserRole(staffRole)
              ? staffRole
              : null;

          if (
            requestedStaffRole === "worker" ||
            requestedStaffRole === "admin"
          ) {
            const requestedUserId = getContextHeader(
              context,
              internalStaffUserIdHeader,
            );
            const userId =
              requestedUserId && isUuid(requestedUserId)
                ? requestedUserId
                : typeof user.id === "string" && isUuid(user.id)
                  ? user.id
                  : randomUUID();
            const requestedWorkerId = getContextHeader(
              context,
              internalWorkerIdHeader,
            );
            if (
              requestedStaffRole === "worker" &&
              (!requestedWorkerId || !isUuid(requestedWorkerId))
            ) {
              throw invalidCredentials();
            }

            return {
              data: {
                ...user,
                id: userId,
                email: user.email.trim().toLowerCase(),
                phoneNumber:
                  typeof user.phoneNumber === "string"
                    ? user.phoneNumber
                    : `no-phone:${userId}`,
                ...(requestedStaffRole === "worker"
                  ? { workerId: requestedWorkerId }
                  : {}),
                ...getServerAssignedStaffFields(requestedStaffRole),
              },
            };
          }

          const userId =
            typeof user.id === "string" && isUuid(user.id)
              ? user.id
              : randomUUID();
          const phone =
            typeof user.phoneNumber === "string"
              ? normalizeLebanesePhoneNumber(user.phoneNumber)
              : null;
          if (user.phoneNumber && !phone) throw invalidIdentifier();

          const profile = getCustomerProfile(
            (name) => getContextHeader(context, name),
          );
          return {
            data: {
              ...user,
              id: userId,
              name: profile.name,
              email: phone ? undefined : user.email.trim().toLowerCase(),
              emailVerified: phone ? false : user.emailVerified,
              phoneNumber: phone ?? `no-phone:${userId}`,
              phoneNumberVerified: phone ? true : false,
              role: "customer",
              customerId: null,
              accountStatus: "ACTIVE",
              passwordHash: "!otp-only",
              customerAddress: profile.address,
            },
          };
        },
      },
      update: {
        before: async (data, context) => {
          if (
            context?.path === "/sign-in/email-otp" &&
            data.emailVerified === true &&
            Object.keys(data).every((key) => key === "emailVerified")
          ) {
            return;
          }

          if (context?.path === "/phone-number/verify") {
            if (
              data.phoneNumberVerified === true &&
              !("phoneNumber" in data)
            ) {
              return;
            }

            const sessionUserId = context.context.session?.user.id;
            if (
              typeof data.phoneNumber === "string" &&
              data.phoneNumberVerified === true &&
              typeof sessionUserId === "string"
            ) {
              const phone = normalizeLebanesePhoneNumber(data.phoneNumber);
              if (!phone) throw invalidIdentifier();
              const [currentUser] = await db
                .select({
                  role: users.role,
                  accountStatus: users.accountStatus,
                })
                .from(users)
                .where(eq(users.id, sessionUserId))
                .limit(1);
              if (
                !currentUser ||
                mapUserRole(currentUser.role) !== "customer" ||
                currentUser.accountStatus !== "ACTIVE"
              ) {
                return false;
              }
              return;
            }
          }

          if (
            "role" in data ||
            "email" in data ||
            "emailVerified" in data ||
            "phoneNumberVerified" in data ||
            "phoneNumber" in data ||
            "image" in data ||
            "accountStatus" in data ||
            "customerId" in data ||
            "passwordHash" in data
          ) {
            return false;
          }
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const [existingUser] = await db
            .select({ accountStatus: users.accountStatus })
            .from(users)
            .where(sql`${users.id}::text = ${session.userId}`)
            .limit(1);
          if (existingUser?.accountStatus !== "ACTIVE") return false;
        },
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      const [databaseUser] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1);

      await sendPasswordEmail(
        user.email,
        url,
        databaseUser && mapUserRole(databaseUser.role) === "worker",
      );
    },
  },

  user: {
    modelName: "users",
    fields: {
      name: "fullName",
      email: "email",
      emailVerified: "emailVerified",
      createdAt: "createdAt",
      updatedAt: "updatedAt",
    },
    additionalFields: {
      role: {
        type: "string",
        defaultValue: "customer",
        input: false,
        transform: {
          input: (value) => {
            if (!isUserRole(value)) throw invalidCredentials();
            return mapUserRole(value);
          },
          output: (value) => {
            if (isUserRole(value)) return value;
            if (!isDatabaseUserRole(value)) throw invalidCredentials();
            return mapUserRole(value);
          },
        },
      },
      phoneNumber: {
        type: "string",
        required: false,
        unique: true,
        fieldName: "phone",
        transform: {
          output: (value) =>
            typeof value === "string" && value.startsWith("no-phone:")
              ? null
              : value,
        },
      },
      phoneNumberVerified: {
        type: "boolean",
        required: false,
        input: false,
        fieldName: "phoneVerified",
      },
      passwordHash: {
        type: "string",
        required: false,
        defaultValue: "!otp-only",
        input: false,
        returned: false,
        fieldName: "passwordHash",
      },
      accountStatus: {
        type: "string",
        required: false,
        defaultValue: "ACTIVE",
        input: false,
        returned: false,
        fieldName: "accountStatus",
      },
      customerId: {
        type: "string",
        required: false,
        defaultValue: null,
        input: false,
        returned: false,
        fieldName: "customerId",
      },
      customerAddress: {
        type: "string",
        required: false,
        input: false,
        returned: false,
        fieldName: "customerAddress",
      },
      workerId: {
        type: "string",
        required: false,
        input: false,
        returned: false,
        fieldName: "workerId",
      },
    },
  },

  rateLimit: {
    enabled: true,
    window: 60,
    max: 10,
    customRules: {
      "/email-otp/send-verification-otp": {
        window: authRateLimitPolicy.emailOtpSend.windowSeconds,
        max: authRateLimitPolicy.emailOtpSend.maximum,
      },
      "/phone-number/send-otp": {
        window: authRateLimitPolicy.phoneOtpSend.windowSeconds,
        max: authRateLimitPolicy.phoneOtpSend.maximum,
      },
      "/sign-in/email": {
        window: authRateLimitPolicy.passwordLogin.windowSeconds,
        max: authRateLimitPolicy.passwordLogin.maximum,
      },
      "/sign-in/email-otp": {
        window: authRateLimitPolicy.otpVerify.windowSeconds,
        max: authRateLimitPolicy.otpVerify.maximum,
      },
      "/phone-number/verify": {
        window: authRateLimitPolicy.otpVerify.windowSeconds,
        max: authRateLimitPolicy.otpVerify.maximum,
      },
    },
  },

  disabledPaths: [
    "/email-otp/request-password-reset",
    "/email-otp/reset-password",
    "/phone-number/request-password-reset",
    "/phone-number/reset-password",
  ],

  advanced: {
    database: {
      generateId: () => randomUUID(),
    },
  },

  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      rateLimit: { window: 60, max: 3 },
      sendVerificationOnSignUp: false,
      overrideDefaultEmailVerification: true,
      sendVerificationOTP: ({ email, otp, type }) => {
        void sendVerificationOtpEmail(email, otp, type).catch((error: unknown) => {
          console.error("Email OTP delivery failed.", error);
        });
        return Promise.resolve();
      },
    }),
    phoneNumber({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      phoneNumberValidator: isLebanesePhoneNumber,
      sendOTP: ({ phoneNumber, code }) => {
        void sendPhoneVerificationOtp(phoneNumber, code).catch(
          (error: unknown) => {
            console.error("WhatsApp OTP delivery failed.", error);
          },
        );
      },
      signUpOnVerification: {
        getTempEmail: (number) =>
          `phone-${number.replace(/\D/g, "")}@users.ishtirak.invalid`,
        getTempName: (number) => number,
      },
    }),
    hideUnusedImageField,
  ],

  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
});

type AuthIntent = "register" | "login";

// Reads the register/login intent the client sends with the OTP request.
function getIntent(context: {
  headers?: Headers | null;
  request?: Request;
}): AuthIntent | null {
  const value =
    context.headers?.get(authIntentHeader) ??
    context.request?.headers.get(authIntentHeader) ??
    null;
  return value === "register" || value === "login" ? value : null;
}

// Blocks "register" for existing accounts and "login" for missing ones.
function assertIntentMatches(intent: AuthIntent | null, exists: boolean) {
  if (intent === "register" && exists) {
    throw APIError.fromStatus("CONFLICT", {
      message: "Account already exists.",
      code: "ACCOUNT_EXISTS",
    });
  }
  if (intent === "login" && !exists) {
    throw APIError.fromStatus("NOT_FOUND", {
      message: "Account not found.",
      code: "ACCOUNT_NOT_FOUND",
    });
  }
}

function getContextHeader(
  context: { getHeader: (name: string) => string | null } | null,
  name: string,
): string | null {
  return context?.getHeader(name) ?? null;
}

function isAuthUserModel(model: string): boolean {
  return model === "user" || model === "users";
}

function getApplicationRole(value: unknown): UserRole | null {
  if (isUserRole(value)) return value;
  if (isDatabaseUserRole(value)) return mapUserRole(value);
  return null;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}

async function cleanupStaffAccount(userId: string): Promise<void> {
  await runStaffCleanupInOrder({
    deleteWorker: async () => {
      await db.delete(workers).where(eq(workers.userId, userId));
    },
    deleteUser: async () => {
      await db.delete(users).where(eq(users.id, userId));
    },
    deleteAuthRecords: async () => {
      await db.batch([
        db.delete(account).where(eq(account.userId, userId)),
        db.delete(session).where(eq(session.userId, userId)),
        db.delete(verification).where(eq(verification.value, userId)),
      ]);
    },
  });
}

function getCustomerProfile(
  getHeader: (name: string) => string | null,
) {
  const name = getHeader(customerNameHeader)?.trim() ?? "";
  const address = getHeader(customerAddressHeader)?.trim() ?? "";
  const result = customerSignupSchema.safeParse({
    name,
    address,
  });

  if (!result.success) {
    throw APIError.fromStatus("BAD_REQUEST", {
      message: "Invalid account details.",
    });
  }

  return result.data;
}

function toAuthUser(user: typeof users.$inferSelect) {
  return {
    id: user.id,
    name: user.fullName,
    email: user.email?.toLowerCase() ?? "",
    emailVerified: user.emailVerified,
    image: null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    phoneNumber: user.phone.startsWith("no-phone:")
      ? null
      : normalizeLebanesePhoneNumber(user.phone) ?? user.phone,
    phoneNumberVerified: user.phoneVerified,
    role: user.role,
  };
}

function normalizedPhoneCondition(phone: string) {
  const digits = sql`regexp_replace(${users.phone}, '[^0-9]', '', 'g')`;
  const nationalNumber = sql`CASE
    WHEN ${digits} LIKE '00961%' THEN substring(${digits} from 6)
    WHEN ${digits} LIKE '961%' THEN substring(${digits} from 4)
    WHEN ${digits} LIKE '0%' THEN substring(${digits} from 2)
    ELSE ${digits}
  END`;
  return sql`${users.phone} = ${phone} OR '+961' || ${nationalNumber} = ${phone}`;
}

function normalizedCustomerPhoneCondition(phone: string) {
  const digits = sql`regexp_replace(${customers.phone}, '[^0-9]', '', 'g')`;
  const nationalNumber = sql`CASE
    WHEN ${digits} LIKE '00961%' THEN substring(${digits} from 6)
    WHEN ${digits} LIKE '961%' THEN substring(${digits} from 4)
    WHEN ${digits} LIKE '0%' THEN substring(${digits} from 2)
    ELSE ${digits}
  END`;
  return sql`${customers.phone} = ${phone} OR '+961' || ${nationalNumber} = ${phone}`;
}

function invalidCredentials() {
  return APIError.fromStatus("UNAUTHORIZED", {
    message: "Invalid credentials.",
  });
}

function invalidIdentifier() {
  return APIError.fromStatus("BAD_REQUEST", {
    message: "Invalid identifier.",
  });
}