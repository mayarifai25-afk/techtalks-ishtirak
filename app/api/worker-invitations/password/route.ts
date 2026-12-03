import { isAPIError } from "better-auth/api";
import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, verification } from "@/db/schema";
import { auth } from "@/lib/auth";
import { workerPasswordSetupSchema } from "@/lib/validation";
import {
  allowsPasswordAuthentication,
  mapUserRole,
} from "@/lib/roles";
import { hashStaffInvitationToken } from "@/lib/staff-password-token";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Invalid request body." }, { status: 400 });
  }

  const validation = workerPasswordSetupSchema.safeParse(body);
  if (!validation.success) {
    return Response.json(
      {
        message:
          validation.error.issues[0]?.message ?? "Invalid invitation details.",
      },
      { status: 400 },
    );
  }

  const { token, newPassword } = validation.data;
  const tokenHash = hashStaffInvitationToken(token);
  const [invitation] = await db
    .select({
      userId: verification.value,
      expiresAt: verification.expiresAt,
    })
    .from(verification)
    .where(eq(verification.identifier, `reset-password:${tokenHash}`))
    .limit(1);

  if (!invitation || invitation.expiresAt <= new Date()) {
    return Response.json(
      { message: "This invitation is invalid or has expired." },
      { status: 400 },
    );
  }

  const [invitedWorker] = await db
    .select({ role: users.role, accountStatus: users.accountStatus })
    .from(users)
    .where(sql`${users.id}::text = ${invitation.userId}`)
    .limit(1);
  if (
    !invitedWorker ||
    invitedWorker.accountStatus !== "ACTIVE" ||
    !allowsPasswordAuthentication(mapUserRole(invitedWorker.role))
  ) {
    return Response.json(
      { message: "This invitation is invalid or has expired." },
      { status: 400 },
    );
  }

  try {
    await auth.api.resetPassword({
      body: { token: tokenHash, newPassword },
      headers: request.headers,
    });
    return Response.json({ message: "Staff password set." });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "INVALID_TOKEN") {
      return Response.json(
        { message: "This invitation is invalid or has expired." },
        { status: 400 },
      );
    }

    console.error("Could not set a staff invitation password.");
    return Response.json(
      { message: "The staff password could not be set." },
      { status: 500 },
    );
  }
}
