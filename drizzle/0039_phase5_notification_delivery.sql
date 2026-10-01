-- Phase 5: notification intent + delivery boundary.

CREATE TABLE IF NOT EXISTS "notification_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid,
  "recipient_user_id" uuid NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "channel" varchar(20) DEFAULT 'in_app' NOT NULL,
  "template" varchar(100) NOT NULL,
  "title" varchar(255) NOT NULL,
  "body" text,
  "data" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "dedupe_key" varchar(255),
  "status" varchar(20) DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 5 NOT NULL,
  "available_at" timestamp DEFAULT now() NOT NULL,
  "lease_until" timestamp,
  "last_error" text,
  "provider_message_id" varchar(255),
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  "delivered_at" timestamp
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_notification_intent_dedupe"
  ON "notification_intents" ("channel", "dedupe_key");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_notification_intents_status"
  ON "notification_intents" ("status", "available_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_notification_intents_recipient"
  ON "notification_intents" ("recipient_user_id");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "notification_delivery_attempts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "intent_id" uuid NOT NULL REFERENCES "notification_intents" ("id") ON DELETE CASCADE,
  "attempt" integer NOT NULL,
  "status" varchar(20) NOT NULL,
  "provider_message_id" varchar(255),
  "error" text,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_notification_attempts_intent"
  ON "notification_delivery_attempts" ("intent_id");
