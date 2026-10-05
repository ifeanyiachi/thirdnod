-- Phase 2 follow-up: per-consumer outbox processing ledger.

CREATE TABLE IF NOT EXISTS "outbox_consumers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "outbox_event_id" uuid NOT NULL REFERENCES "outbox_events" ("id") ON DELETE CASCADE,
  "consumer" varchar(150) NOT NULL,
  "status" varchar(20) DEFAULT 'completed' NOT NULL,
  "error" text,
  "processed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_outbox_consumers_event_consumer"
  ON "outbox_consumers" ("outbox_event_id", "consumer");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_outbox_consumers_consumer"
  ON "outbox_consumers" ("consumer");
