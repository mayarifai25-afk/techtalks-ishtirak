import assert from "node:assert/strict";
import test from "node:test";
import { allowsPasswordAuthentication } from "../../lib/roles.ts";
import {
  createStaffInvitationToken,
  hashStaffInvitationToken,
  STAFF_INVITATION_LIFETIME_MS,
} from "../../lib/staff-password-token.ts";

test("password recovery is not available to customers", () => {
  assert.equal(allowsPasswordAuthentication("customer"), false);
  assert.equal(allowsPasswordAuthentication("worker"), true);
  assert.equal(allowsPasswordAuthentication("admin"), true);
});

test("staff invitation tokens are stored as a one-way digest", () => {
  const token = "random-one-time-token";
  const digest = hashStaffInvitationToken(token);

  assert.notEqual(digest, token);
  assert.equal(digest, hashStaffInvitationToken(token));
  assert.match(digest, /^[0-9a-f]{64}$/);
});

test("staff invitation tokens are random and expire after one hour", () => {
  const now = 1_800_000_000_000;
  const first = createStaffInvitationToken(now);
  const second = createStaffInvitationToken(now);

  assert.notEqual(first.token, second.token);
  assert.equal(first.expiresAt.getTime(), now + STAFF_INVITATION_LIFETIME_MS);
  assert.equal(first.tokenHash, hashStaffInvitationToken(first.token));
});