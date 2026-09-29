-- Phase 1: protect financial mutations, webhook replay handling, and tenant boundaries.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_credit_tx_reference_type'
  ) THEN
    ALTER TABLE "store_credit_transactions"
      ADD CONSTRAINT "uq_credit_tx_reference_type"
      UNIQUE ("reference_type", "reference_id", "type");
  END IF;
END $$;
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_points_tx_idempotency'
  ) THEN
    ALTER TABLE "points_transactions"
      ADD CONSTRAINT "uq_points_tx_idempotency"
      UNIQUE (
        "workspace_id",
        "member_id",
        "balance_type",
        "type",
        "ref_type",
        "ref_id"
      );
  END IF;
END $$;
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" varchar(50) NOT NULL,
  "external_event_id" varchar(255) NOT NULL,
  "event_type" varchar(100) NOT NULL,
  "payload" jsonb NOT NULL,
  "processed_at" timestamp,
  "created_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "uq_webhook_event_provider_external"
    UNIQUE("provider", "external_event_id")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_webhook_events_created"
  ON "webhook_events" ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_webhook_events_processed"
  ON "webhook_events" ("processed_at");
