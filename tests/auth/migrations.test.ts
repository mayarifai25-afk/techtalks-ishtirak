import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";

const migrationUrl = new URL(
  "../../drizzle/0002_auth-users-uuid.sql",
  import.meta.url,
);
const cleanupUrl = new URL(
  "../../drizzle/cleanup-drop-legacy-user.sql",
  import.meta.url,
);

test("auth UUID migration is limited to auth tables and the three user columns", async () => {
  const migration = await readFile(fileURLToPath(migrationUrl), "utf8");

  assert.match(migration, /ALTER TABLE "account"/);
  assert.match(migration, /ALTER TABLE "session"/);
  assert.match(migration, /ALTER TABLE "users"/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS "email_verified"/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS "phone_verified"/);
  assert.match(migration, /ADD COLUMN IF NOT EXISTS "updated_at"/);
  assert.match(migration, /REFERENCES "users"\("id"\)/);
  assert.match(migration, /RAISE EXCEPTION/);
  assert.doesNotMatch(migration, /^\s*DELETE\s+FROM/m);
  assert.doesNotMatch(migration, /^\s*DROP\s+TABLE/m);
  assert.doesNotMatch(migration, /ALTER TABLE "(customers|workers)"/i);
  assert.doesNotMatch(migration, /CREATE TYPE|ALTER TYPE|users_customer_role_check/i);
});

test("legacy cleanup check is read-only and the table drop stays commented", async () => {
  const cleanup = await readFile(fileURLToPath(cleanupUrl), "utf8");
  const selectIndex = cleanup.indexOf("SELECT");
  const dropIndex = cleanup.indexOf('-- DROP TABLE "user";');

  assert.notEqual(selectIndex, -1);
  assert.notEqual(dropIndex, -1);
  assert.ok(selectIndex < dropIndex);
  assert.doesNotMatch(cleanup, /^\s*DROP TABLE/m);
  assert.doesNotMatch(cleanup, /DROP TABLE\s+"(playing_with_neon|customers|workers)"/i);
});
