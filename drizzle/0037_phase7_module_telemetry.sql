-- Phase 7: persisted module-level telemetry for extraction decisions.

CREATE TABLE IF NOT EXISTS "operational_metric_samples" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "module" varchar(40) NOT NULL,
  "metric" varchar(100) NOT NULL,
  "value" integer NOT NULL,
  "unit" varchar(20) DEFAULT 'count' NOT NULL,
  "success" boolean DEFAULT true NOT NULL,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "recorded_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_operational_metrics_lookup"
  ON "operational_metric_samples" ("module", "metric", "recorded_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_operational_metrics_recorded"
  ON "operational_metric_samples" ("recorded_at");
