ALTER TABLE "milestone_events" ADD COLUMN "card_generated_at" timestamp;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD COLUMN "card_url" varchar(500);--> statement-breakpoint
ALTER TABLE "milestone_events" ADD COLUMN "card_access_token" varchar(64);