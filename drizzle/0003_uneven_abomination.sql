
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" text NOT NULL,
	"title_en" text NOT NULL,
	"title_ar" text NOT NULL,
	"message_en" text NOT NULL,
	"message_ar" text NOT NULL,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "notifications_user_id_users_id_fk"
		FOREIGN KEY ("user_id")
		REFERENCES "public"."users"("id")
		ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx"
ON "notifications" USING btree ("user_id", "created_at");
