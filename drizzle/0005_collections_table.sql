CREATE TYPE "public"."bill_status" AS ENUM ('UNPAID', 'PAID');

CREATE TABLE "tariffs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tariff_name" text NOT NULL,
  "price_per_kwh" numeric(12, 2) NOT NULL,
  "fixed_fee" numeric(12, 2) NOT NULL,
  "effective_from" date NOT NULL,
  "effective_to" date,
  "description" text,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "created_by" uuid
);

CREATE TABLE "subscriptions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "tariff_id" uuid NOT NULL,
  "meter_id" uuid NOT NULL,
  "subscription_status" text NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date
);

CREATE TABLE "bills" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "subscription_id" uuid NOT NULL,
  "current_reading_id" uuid NOT NULL,
  "previous_reading_id" uuid,
  "billing_period" date NOT NULL,
  "consumption_kwh" numeric(12, 2) NOT NULL,
  "amount" numeric(12, 2) NOT NULL,
  "issue_date" date NOT NULL,
  "due_date" date NOT NULL,
  "price_per_kwh_snapshot" numeric(12, 2) NOT NULL,
  "fixed_fee_snapshot" numeric(12, 2) NOT NULL,
  "bill_status" "public"."bill_status" DEFAULT 'UNPAID' NOT NULL
);

CREATE TABLE "payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bill_id" uuid NOT NULL,
  "amount_paid" numeric(12, 2) NOT NULL,
  "payment_date" timestamp DEFAULT now() NOT NULL,
  "payment_method" text DEFAULT 'CASH' NOT NULL,
  "recorded_by" uuid NOT NULL,
  "voided_at" timestamp,
  "voided_by" uuid,
  "void_reason" text,
  CONSTRAINT "payments_amount_positive_check" CHECK ("amount_paid" > 0),
  CONSTRAINT "payments_cash_only_check" CHECK ("payment_method" = 'CASH')
);

ALTER TABLE "tariffs"
  ADD CONSTRAINT "tariffs_created_by_users_id_fk"
  FOREIGN KEY ("created_by") REFERENCES "public"."users"("id")
  ON DELETE SET NULL;

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_tariff_id_tariffs_id_fk"
  FOREIGN KEY ("tariff_id") REFERENCES "public"."tariffs"("id")
  ON DELETE RESTRICT;

ALTER TABLE "subscriptions"
  ADD CONSTRAINT "subscriptions_meter_id_meters_id_fk"
  FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id")
  ON DELETE RESTRICT;

ALTER TABLE "bills"
  ADD CONSTRAINT "bills_subscription_id_subscriptions_id_fk"
  FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id")
  ON DELETE RESTRICT;

ALTER TABLE "bills"
  ADD CONSTRAINT "bills_current_reading_id_meter_readings_id_fk"
  FOREIGN KEY ("current_reading_id") REFERENCES "public"."meter_readings"("id")
  ON DELETE RESTRICT;

ALTER TABLE "bills"
  ADD CONSTRAINT "bills_previous_reading_id_meter_readings_id_fk"
  FOREIGN KEY ("previous_reading_id") REFERENCES "public"."meter_readings"("id")
  ON DELETE RESTRICT;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_bill_id_bills_id_fk"
  FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id")
  ON DELETE RESTRICT;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_recorded_by_users_id_fk"
  FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id")
  ON DELETE RESTRICT;

ALTER TABLE "payments"
  ADD CONSTRAINT "payments_voided_by_users_id_fk"
  FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id")
  ON DELETE SET NULL;

CREATE UNIQUE INDEX "bills_subscription_period_unique"
  ON "bills" ("subscription_id", "billing_period");

CREATE INDEX "bills_status_idx" ON "bills" ("bill_status");

CREATE INDEX "payments_bill_id_idx" ON "payments" ("bill_id");

CREATE UNIQUE INDEX "payments_one_active_per_bill_unique"
  ON "payments" ("bill_id")
  WHERE "voided_at" IS NULL;