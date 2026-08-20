ALTER TABLE "milestone_events" ADD COLUMN "scheduled_publish_at" timestamp;--> statement-breakpoint
ALTER TABLE "workspace_milestone_configs" ADD COLUMN "scheduled_publish_time" varchar(5);