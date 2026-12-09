CREATE TYPE "public"."bill_status" AS ENUM('UNPAID', 'PAID');--> statement-breakpoint
CREATE TYPE "public"."meter_reading_status" AS ENUM('ACCEPTED', 'FLAGGED', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."meter_status" AS ENUM('AWAITING_INSTALLATION', 'INSTALLED', 'INACTIVE');--> statement-breakpoint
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
	"bill_status" "bill_status" DEFAULT 'UNPAID' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"address" text NOT NULL,
	CONSTRAINT "customers_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "meter_readings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"meter_id" uuid NOT NULL,
	"reading_value" numeric(12, 2) NOT NULL,
	"reading_date" date NOT NULL,
	"photo_data" "bytea" NOT NULL,
	"photo_mime" text NOT NULL,
	"status" "meter_reading_status" DEFAULT 'ACCEPTED' NOT NULL,
	"submitted_by" uuid NOT NULL,
	"reviewed_by" uuid,
	"reviewed_at" timestamp,
	"review_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "meter_readings_reading_value_non_negative_check" CHECK ("meter_readings"."reading_value" >= 0),
	CONSTRAINT "meter_readings_photo_size_check" CHECK (octet_length("meter_readings"."photo_data") <= 5242880),
	CONSTRAINT "meter_readings_photo_mime_check" CHECK ("meter_readings"."photo_mime" IN ('image/jpeg', 'image/png'))
);
--> statement-breakpoint
CREATE TABLE "meters" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"meter_number" text,
	"meter_type" text,
	"meter_status" "meter_status" DEFAULT 'AWAITING_INSTALLATION' NOT NULL,
	"installation_date" date,
	"baseline_reading" numeric(12, 2),
	"installed_by" uuid
);
--> statement-breakpoint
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
	CONSTRAINT "payments_amount_positive_check" CHECK ("payments"."amount_paid" > 0),
	CONSTRAINT "payments_cash_only_check" CHECK ("payments"."payment_method" = 'CASH')
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tariff_id" uuid NOT NULL,
	"meter_id" uuid NOT NULL,
	"subscription_status" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date
);
--> statement-breakpoint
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
--> statement-breakpoint
CREATE TABLE "workers" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"hire_date" date,
	"job_title" text
);
--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_current_reading_id_meter_readings_id_fk" FOREIGN KEY ("current_reading_id") REFERENCES "public"."meter_readings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_previous_reading_id_meter_readings_id_fk" FOREIGN KEY ("previous_reading_id") REFERENCES "public"."meter_readings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_submitted_by_users_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meter_readings" ADD CONSTRAINT "meter_readings_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meters" ADD CONSTRAINT "meters_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meters" ADD CONSTRAINT "meters_installed_by_users_id_fk" FOREIGN KEY ("installed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_voided_by_users_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_tariff_id_tariffs_id_fk" FOREIGN KEY ("tariff_id") REFERENCES "public"."tariffs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_meter_id_meters_id_fk" FOREIGN KEY ("meter_id") REFERENCES "public"."meters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tariffs" ADD CONSTRAINT "tariffs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workers" ADD CONSTRAINT "workers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bills_subscription_period_unique" ON "bills" USING btree ("subscription_id","billing_period");--> statement-breakpoint
CREATE INDEX "bills_status_idx" ON "bills" USING btree ("bill_status");--> statement-breakpoint
CREATE INDEX "meter_readings_meter_id_idx" ON "meter_readings" USING btree ("meter_id");--> statement-breakpoint
CREATE INDEX "meter_readings_submitted_by_idx" ON "meter_readings" USING btree ("submitted_by");--> statement-breakpoint
CREATE INDEX "meter_readings_status_idx" ON "meter_readings" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "meters_meter_number_unique" ON "meters" USING btree ("meter_number");--> statement-breakpoint
CREATE INDEX "meters_customer_id_idx" ON "meters" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "meters_installed_by_idx" ON "meters" USING btree ("installed_by");--> statement-breakpoint
CREATE INDEX "payments_bill_id_idx" ON "payments" USING btree ("bill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payments_one_active_per_bill_unique" ON "payments" USING btree ("bill_id") WHERE "payments"."voided_at" IS NULL;