import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import { isAPIError } from "better-auth/api";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { account, session, users, verification } from "@/db/schema";
import { workers } from "@/db/worker-table";
import {
  auth,
  internalStaffRoleHeader,
  internalStaffUserIdHeader,
  internalWorkerIdHeader,
} from "@/lib/auth";
import { runStaffCleanupInOrder } from "@/lib/auth-user-records";
import {
  allowsPasswordAuthentication,
  isDatabaseUserRole,
  mapUserRole,
} from "@/lib/roles";
import {
  isPasswordEmailConfigured,
  sendPasswordEmail,
} from "@/lib/email";
import {
  createStaffPasswordSetupLink,
  revokeStaffPasswordSetupLink,
} from "@/lib/staff-password-invitation";
import type { UserRole } from "@/lib/roles";
import type {
  StaffCreationInput,
  WorkerCreationInput,
} from "@/lib/validation";

type StaffRole = Extract<UserRole, "admin" | "worker">;

export class DuplicateAccountError extends Error {
  constructor() {
    super("An account with this email already exists.");
    this.name = "DuplicateAccountError";
  }
}

export class InvitationEmailNotConfiguredError extends Error {
  constructor() {
    super("Staff invitations require configured email delivery and BETTER_AUTH_URL.");
    this.name = "InvitationEmailNotConfiguredError";
  }
}

export class InvitationDeliveryError extends Error {
  constructor() {
    super("The staff invitation could not be delivered.");
    this.name = "InvitationDeliveryError";
  }
}

export class StaffInvitationNotAvailableError extends Error {
  constructor() {
    super("This staff account cannot receive a password invitation.");
    this.name = "StaffInvitationNotAvailableError";
  }
}

export class CredentialAccountAlreadyExistsError extends Error {
  constructor() {
    super("This staff account already has password credentials.");
    this.name = "CredentialAccountAlreadyExistsError";
  }
}

export async function provisionStaffAccount(
  input: StaffCreationInput,
  role: StaffRole,
) {
  const { name, email, password } = input;
  const [existingUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);

  if (existingUser) throw new DuplicateAccountError();

  const userId = randomUUID();
  const workerId = role === "worker" ? randomUUID() : null;
  try {
    await auth.api.signUpEmail({
      body: { name, email, password },
      headers: new Headers({
        [internalStaffRoleHeader]: role,
        [internalStaffUserIdHeader]: userId,
        ...(workerId ? { [internalWorkerIdHeader]: workerId } : {}),
      }),
    });
  } catch (error) {
    try {
      await cleanupStaffAccount(userId);
    } catch {
      console.error("Staff signup cleanup was incomplete.");
    }

    if (
      isAPIError(error) &&
      error.body?.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"
    ) {
      throw new DuplicateAccountError();
    }

    throw new Error("The staff account could not be created.");
  }

  try {
    const [staffUser] = await db
      .select({
        id: users.id,
        name: users.fullName,
        email: users.email,
        role: users.role,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!staffUser) throw new Error("Missing staff user row.");
    return { ...staffUser, role: mapUserRole(staffUser.role) };
  } catch {
    try {
      await cleanupStaffAccount(userId);
    } catch {
      console.error("Staff signup cleanup was incomplete.");
    }
    throw new Error("The staff account could not be created.");
  }
}

export async function provisionWorkerAccount(
  input: WorkerCreationInput,
) {
  if (!isPasswordEmailConfigured() || !process.env.BETTER_AUTH_URL) {
    throw new InvitationEmailNotConfiguredError();
  }

  const worker = await provisionStaffAccount(
    {
      ...input,
      password: randomBytes(32).toString("base64url"),
    },
    "worker",
  );

  let setupUrl: string;
  try {
    const invitation = await createStaffPasswordSetupLink(worker.id);
    setupUrl = invitation.url;
    if (!worker.email) {
      throw new Error("The new worker account has no email address.");
    }
    await sendPasswordEmail(worker.email, setupUrl, true);
  } catch {
    try {
      await cleanupStaffAccount(worker.id);
    } catch {
      console.error("Worker invitation cleanup was incomplete.");
    }

    throw new InvitationDeliveryError();
  }

  return worker;
}

export async function inviteExistingStaffMemberToSetPassword(userId: string) {
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!isPasswordEmailConfigured() || !baseURL) {
    throw new InvitationEmailNotConfiguredError();
  }

  const [staff] = await db
    .select({
      id: users.id,
      email: users.email,
      role: users.role,
      accountStatus: users.accountStatus,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (
    !staff ||
    !staff.email ||
    staff.accountStatus !== "ACTIVE" ||
    !isDatabaseUserRole(staff.role) ||
    !allowsPasswordAuthentication(mapUserRole(staff.role))
  ) {
    throw new StaffInvitationNotAvailableError();
  }

  const [credentialAccount] = await db
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, staff.id),
        eq(account.providerId, "credential"),
      ),
    )
    .limit(1);

  if (credentialAccount) throw new CredentialAccountAlreadyExistsError();

  let tokenId: string | null = null;
  try {
    const invitation = await createStaffPasswordSetupLink(staff.id);
    tokenId = invitation.tokenId;
    await sendPasswordEmail(
      staff.email.trim().toLowerCase(),
      invitation.url,
      true,
    );
  } catch {
    try {
      if (tokenId) await revokeStaffPasswordSetupLink(tokenId);
    } catch {
      console.error("Staff invitation token cleanup was incomplete.");
    }

    throw new InvitationDeliveryError();
  }

  return {
    id: staff.id,
    email: staff.email,
    role: mapUserRole(staff.role),
  };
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
