import { createHash, randomBytes } from "node:crypto";

export const STAFF_INVITATION_LIFETIME_MS = 60 * 60 * 1000;

export function hashStaffInvitationToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function createStaffInvitationToken(now = Date.now()) {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    tokenHash: hashStaffInvitationToken(token),
    expiresAt: new Date(now + STAFF_INVITATION_LIFETIME_MS),
  };
}
