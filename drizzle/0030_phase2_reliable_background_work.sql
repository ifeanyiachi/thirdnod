-- Phase 2: reliable scheduled work and transactional outbox.

ALTER TYPE "scheduled_event_status" ADD VALUE IF NOT EXISTS 'dead_letter';
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'outbox_event_status') THEN
    CREATE TYPE "outbox_event_status" AS ENUM (
      'pending', 'processing', 'completed', 'failed', 'dead_letter'
    );
  END IF;
END $$;
--> statement-breakpoint

ALTER TABLE "scheduled_events"
  ADD COLUMN IF NOT EXISTS "dedupe_key" varchar(255),
  ADD COLUMN IF NOT EXISTS "lease_until" timestamp,
  ADD COLUMN IF NOT EXISTS "last_started_at" timestamp;
--> statement-breakpoint

-- Preserve the old payload-based dedupe keys while moving them into a real column.
UPDATE "scheduled_events"
SET "dedupe_key" = NULLIF("payload"->>'dedupeKey', '')
WHERE "dedupe_key" IS NULL
  AND "payload" ? 'dedupeKey';
--> statement-breakpoint

-- Existing duplicate rows remain valid jobs; only the first retains the key so
-- the new unique index can be installed without dropping work.
WITH ranked AS (
  SELECT
    "id",
    row_number() OVER (
      PARTITION BY "type", "dedupe_key"
      ORDER BY "created_at" NULLS FIRST, "id"
    ) AS position
  FROM "scheduled_events"
  WHERE "dedupe_key" IS NOT NULL
)
UPDATE "scheduled_events" AS e
SET "dedupe_key" = NULL
FROM ranked
WHERE e."id" = ranked."id"
  AND ranked.position > 1;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_scheduled_events_lease"
  ON "scheduled_events" ("status", "lease_until");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_scheduled_events_type_dedupe"
  ON "scheduled_events" ("type", "dedupe_key");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "outbox_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_type" varchar(150) NOT NULL,
  "aggregate_type" varchar(100),
  "aggregate_id" varchar(255),
  "dedupe_key" varchar(255),
  "payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" "outbox_event_status" DEFAULT 'pending' NOT NULL,
  "attempts" integer DEFAULT 0 NOT NULL,
  "max_attempts" integer DEFAULT 5 NOT NULL,
  "available_at" timestamp DEFAULT now() NOT NULL,
  "lease_until" timestamp,
  "last_started_at" timestamp,
  "last_error" text,
  "processed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_outbox_events_poll"
  ON "outbox_events" ("status", "available_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_outbox_events_lease"
  ON "outbox_events" ("status", "lease_until");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_outbox_events_type_dedupe"
  ON "outbox_events" ("event_type", "dedupe_key");
