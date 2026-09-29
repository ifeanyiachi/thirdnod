-- Phase 3: shared rate limits and read-path indexes.

CREATE TABLE IF NOT EXISTS "rate_limit_buckets" (
  "name" varchar(120) NOT NULL,
  "key" varchar(255) NOT NULL,
  "window_started_at" timestamp NOT NULL,
  "count" integer NOT NULL DEFAULT 0,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "uq_rate_limit_buckets_name_key" UNIQUE ("name", "key")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_rate_limit_buckets_updated_at"
  ON "rate_limit_buckets" ("updated_at");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_nods_search_vector"
  ON "nods" USING gin ("search_vector");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_nods_published_feed"
  ON "nods" ("workspace_id", "published_at" DESC, "id" DESC)
  WHERE "status" = 'published'
    AND "deleted_at" IS NULL
    AND "hidden_from_wall" = false;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_notifications_user_unread_created"
  ON "notifications" ("user_id", "created_at" DESC)
  WHERE "is_read" = false;
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_points_member_created"
  ON "points_transactions" ("member_id", "created_at" DESC);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_nod_recipients_claimed_nod"
  ON "nod_recipients" ("claimed_by_user_id", "nod_id");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_scheduled_events_due"
  ON "scheduled_events" ("run_at", "id")
  WHERE "status" = 'pending';
