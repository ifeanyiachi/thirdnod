CREATE TYPE "public"."cron_provider" AS ENUM('cloudflare', 'upstash', 'manual');--> statement-breakpoint
CREATE TYPE "public"."cron_run_status" AS ENUM('success', 'failure', 'running');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'nomination_feedback_shared';--> statement-breakpoint
CREATE TABLE "milestone_message_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"emoji" varchar(10) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_milestone_msg_reaction" UNIQUE("message_id","member_id","emoji")
);
--> statement-breakpoint
CREATE TABLE "cron_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"slug" varchar(100) NOT NULL,
	"description" text,
	"endpoint" varchar(255) NOT NULL,
	"schedule" varchar(100) NOT NULL,
	"timezone" varchar(50) DEFAULT 'UTC' NOT NULL,
	"provider" "cron_provider" DEFAULT 'manual' NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"last_run_at" timestamp,
	"last_run_status" "cron_run_status",
	"last_run_duration_ms" integer,
	"last_run_error" text,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "cron_jobs_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "whatsapp_number" text;--> statement-breakpoint
ALTER TABLE "nod_recipients" ADD COLUMN "recipient_user_id" uuid;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD COLUMN "feedback_shared" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD COLUMN "feedback_shared_at" timestamp;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD COLUMN "feedback_shared_by" uuid;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD COLUMN "feedback_attribution_mode" varchar(20);--> statement-breakpoint
ALTER TABLE "award_programs" ADD COLUMN "feedback_share_mode" varchar(20) DEFAULT 'manual';--> statement-breakpoint
ALTER TABLE "award_programs" ADD COLUMN "feedback_default_attribution" varchar(20) DEFAULT 'attributed';--> statement-breakpoint
ALTER TABLE "milestone_message_reactions" ADD CONSTRAINT "milestone_message_reactions_message_id_milestone_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."milestone_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestone_message_reactions" ADD CONSTRAINT "milestone_message_reactions_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_milestone_msg_reactions_msg" ON "milestone_message_reactions" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "idx_cron_jobs_slug" ON "cron_jobs" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_cron_jobs_provider" ON "cron_jobs" USING btree ("provider");--> statement-breakpoint
CREATE INDEX "idx_cron_jobs_enabled" ON "cron_jobs" USING btree ("is_enabled");--> statement-breakpoint
ALTER TABLE "nod_recipients" ADD CONSTRAINT "nod_recipients_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD CONSTRAINT "award_nominations_feedback_shared_by_workspace_members_id_fk" FOREIGN KEY ("feedback_shared_by") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;