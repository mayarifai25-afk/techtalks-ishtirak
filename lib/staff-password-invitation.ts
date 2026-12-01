import { randomUUID } from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { db } from "@/db";
import { verification } from "@/db/schema";
import { createStaffInvitationToken } from "@/lib/staff-password-token";

export async function createStaffPasswordSetupLink(userId: string) {
  const baseURL = process.env.BETTER_AUTH_URL;
  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL is not configured.");
  }

  let url: URL;
  try {
    url = new URL("/worker/set-password", baseURL);
  } catch {
    throw new Error("BETTER_AUTH_URL is invalid.");
  }

  const { token, tokenHash, expiresAt } = createStaffInvitationToken();
  const tokenId = randomUUID();

  await db.batch([
    db
      .delete(verification)
      .where(
        and(
          like(verification.identifier, "reset-password:%"),
          eq(verification.value, userId),
        ),
      ),
    db.insert(verification).values({
      id: tokenId,
      identifier: `reset-password:${tokenHash}`,
      value: userId,
      expiresAt,
    }),
  ]);

  url.searchParams.set("token", token);
  return { tokenId, url: url.toString() };
}

export async function revokeStaffPasswordSetupLink(tokenId: string) {
  await db.delete(verification).where(eq(verification.id, tokenId));
}
