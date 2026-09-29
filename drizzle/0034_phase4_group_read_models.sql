-- Phase 4: department and team analytics read models.

CREATE TABLE IF NOT EXISTS "department_daily_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "department_id" uuid NOT NULL,
  "metric_date" date NOT NULL,
  "member_count" integer NOT NULL DEFAULT 0,
  "nods_sent" integer NOT NULL DEFAULT 0,
  "nods_received" integer NOT NULL DEFAULT 0,
  "reactions" integer NOT NULL DEFAULT 0,
  "comments" integer NOT NULL DEFAULT 0,
  "votes" integer NOT NULL DEFAULT 0,
  "points_given" integer NOT NULL DEFAULT 0,
  "points_received" integer NOT NULL DEFAULT 0,
  "engaged_members" integer NOT NULL DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "uq_department_daily_metrics" UNIQUE ("department_id", "metric_date")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_department_daily_metrics_workspace_date"
  ON "department_daily_metrics" ("workspace_id", "metric_date");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "team_daily_metrics" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "team_id" uuid NOT NULL,
  "metric_date" date NOT NULL,
  "member_count" integer NOT NULL DEFAULT 0,
  "nods_sent" integer NOT NULL DEFAULT 0,
  "nods_received" integer NOT NULL DEFAULT 0,
  "reactions" integer NOT NULL DEFAULT 0,
  "comments" integer NOT NULL DEFAULT 0,
  "votes" integer NOT NULL DEFAULT 0,
  "points_given" integer NOT NULL DEFAULT 0,
  "points_received" integer NOT NULL DEFAULT 0,
  "engaged_members" integer NOT NULL DEFAULT 0,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "uq_team_daily_metrics" UNIQUE ("team_id", "metric_date")
);
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_team_daily_metrics_workspace_date"
  ON "team_daily_metrics" ("workspace_id", "metric_date");
