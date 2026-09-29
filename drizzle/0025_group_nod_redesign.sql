ALTER TABLE "group_nods" ADD COLUMN "description" varchar(100);--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "contributor_phone" text;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "is_anonymous" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "invite_channel" varchar(16);--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "opened_at" timestamp;
