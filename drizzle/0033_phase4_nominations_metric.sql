-- Phase 4: include award nominations in member daily metrics.

ALTER TABLE "member_daily_metrics"
  ADD COLUMN IF NOT EXISTS "nominations_submitted" integer NOT NULL DEFAULT 0;
