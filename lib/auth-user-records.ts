import { randomUUID } from "node:crypto";
import { mapUserRole, type UserRole } from "./roles.ts";

type CustomerAccountInput = {
  userId: string;
  fullName: string;
  address: string;
  phone: string | null;
  email: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
};

type StaffRole = Extract<UserRole, "admin" | "worker">;

type StaffAccountInput = {
  userId: string;
  workerId: string | null;
  role: StaffRole;
  fullName: string;
  email: string;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export function buildCustomerAccountRows(input: CustomerAccountInput) {
  const customerId = randomUUID();
  // Email-only customers need a unique placeholder; phone-only customers keep email NULL.
  const phone = input.phone ?? `no-phone:${input.userId}`;
  const email = input.phone
    ? null
    : input.email?.trim().toLowerCase() ?? null;

  return {
    customerId,
    customer: {
      id: customerId,
      fullName: input.fullName,
      phone,
      address: input.address,
    },
    user: {
      id: input.userId,
      fullName: input.fullName,
      phone,
      email,
      // Real passwords are stored in Better Auth's account table.
      passwordHash: "!otp-only",
      role: mapUserRole("customer"),
      accountStatus: "ACTIVE" as const,
      customerId,
      createdAt: input.createdAt,
      emailVerified: email ? input.emailVerified : false,
      phoneVerified: input.phone ? input.phoneVerified : false,
      updatedAt: input.updatedAt,
    },
  };
}

export function buildStaffAccountRows(input: StaffAccountInput) {
  return {
    user: {
      id: input.userId,
      fullName: input.fullName,
      phone: `no-phone:${input.userId}`,
      email: input.email.trim().toLowerCase(),
      passwordHash: "!otp-only",
      role: mapUserRole(input.role),
      accountStatus: "ACTIVE" as const,
      customerId: null,
      createdAt: input.createdAt,
      emailVerified: input.emailVerified,
      phoneVerified: false,
      updatedAt: input.updatedAt,
    },
    worker:
      input.role === "worker"
        ? {
            id: input.workerId ?? randomUUID(),
            userId: input.userId,
          }
        : null,
  };
}

export function getServerAssignedStaffFields(role: StaffRole) {
  return {
    role,
    customerId: null,
    accountStatus: "ACTIVE" as const,
    passwordHash: "!otp-only",
  };
}

export function executeOrderedInsertBatch<TFirst, TSecond, TResult>(
  execute: (statements: [TFirst, TSecond]) => Promise<TResult>,
  first: TFirst,
  second: TSecond,
): Promise<TResult> {
  return execute([first, second]);
}

export async function runStaffCleanupInOrder(
  cleanup: {
    deleteWorker: () => Promise<unknown>;
    deleteUser: () => Promise<unknown>;
    deleteAuthRecords: () => Promise<unknown>;
  },
): Promise<void> {
  const errors: unknown[] = [];

  for (const operation of [
    cleanup.deleteWorker,
    cleanup.deleteUser,
    cleanup.deleteAuthRecords,
  ]) {
    try {
      await operation();
    } catch (error) {
      errors.push(error);
    }
  }

  if (errors.length > 0) {
    throw new AggregateError(errors, "Staff account cleanup was incomplete.");
  }
}
