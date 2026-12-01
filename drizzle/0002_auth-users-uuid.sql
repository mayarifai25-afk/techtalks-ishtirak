-- Review-only migration. Run once inside BEGIN/COMMIT. It changes only
-- account, session, and users. It preserves all account/session rows and
-- aborts if their IDs cannot safely reference users(id).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "account" AS a
    WHERE a."user_id"::text !~*
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR NOT EXISTS (
        SELECT 1
        FROM "users" AS u
        WHERE lower(u."id"::text) = lower(a."user_id"::text)
      )
  ) OR EXISTS (
    SELECT 1
    FROM "session" AS s
    WHERE s."user_id"::text !~*
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR NOT EXISTS (
        SELECT 1
        FROM "users" AS u
        WHERE lower(u."id"::text) = lower(s."user_id"::text)
      )
  ) THEN
    RAISE EXCEPTION 'Auth IDs cannot be preserved; resolve account/session references before migration.';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "account"
  DROP CONSTRAINT IF EXISTS "account_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "session"
  DROP CONSTRAINT IF EXISTS "session_user_id_user_id_fk";
--> statement-breakpoint
ALTER TABLE "account"
  DROP CONSTRAINT IF EXISTS "account_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "session"
  DROP CONSTRAINT IF EXISTS "session_user_id_users_id_fk";
--> statement-breakpoint
ALTER TABLE "account"
  ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid;
--> statement-breakpoint
ALTER TABLE "session"
  ALTER COLUMN "user_id" TYPE uuid USING "user_id"::uuid;
--> statement-breakpoint
ALTER TABLE "account"
  ADD CONSTRAINT "account_user_id_users_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "session"
  ADD CONSTRAINT "session_user_id_users_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "email_verified" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "phone_verified" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "updated_at" timestamp DEFAULT now() NOT NULL;
