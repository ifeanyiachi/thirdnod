-- Phase 4: daily analytics read models.

CREATE TABLE IF NOT EXISTS "workspace_daily_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "metric_date" date NOT NULL,
  "nods_published" integer NOT NULL DEFAULT 0,
  "unique_givers" integer NOT NULL DEFAULT 0,
  "unique_receivers" integer NOT NULL DEFAULT 0,
  "reactions" integer NOT NULL DEFAULT 0,
  "comments" integer NOT NULL DEFAULT 0,
  "votes" integer NOT NULL DEFAULT 0,
  "points_given" integer NOT NULL DEFAULT 0,
  "points_received" integer NOT NULL DEFAULT 0,
  "active_members" integer NOT NULL DEFAULT 0,
  "engaged_members" integer NOT NULL DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "uq_workspace_daily_metrics" UNIQUE ("workspace_id", "metric_date")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_workspace_daily_metrics_date"
  ON "workspace_daily_metrics" ("workspace_id", "metric_date");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "member_daily_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "member_id" uuid NOT NULL REFERENCES "workspace_members"("id") ON DELETE cascade,
  "metric_date" date NOT NULL,
  "nods_sent" integer NOT NULL DEFAULT 0,
  "nods_received" integer NOT NULL DEFAULT 0,
  "reactions_given" integer NOT NULL DEFAULT 0,
  "comments_given" integer NOT NULL DEFAULT 0,
  "points_given" integer NOT NULL DEFAULT 0,
  "points_received" integer NOT NULL DEFAULT 0,
  "votes_given" integer NOT NULL DEFAULT 0,
  "milestone_contributions" integer NOT NULL DEFAULT 0,
  "badges_earned" integer NOT NULL DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "uq_member_daily_metrics" UNIQUE ("member_id", "metric_date")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_member_daily_metrics_workspace_date"
  ON "member_daily_metrics" ("workspace_id", "metric_date");
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_member_daily_metrics_member_date"
  ON "member_daily_metrics" ("member_id", "metric_date");
