ALTER TYPE "public"."notification_type" ADD VALUE 'milestone_pile_on_reminder';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'milestone_manager_nudge';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'milestone_team_nudge';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spotlight_received';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spotlight_pending';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spotlight_approved';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spotlight_rejected';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spotlight_published';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'spotlight_given';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'spotlight_received';--> statement-breakpoint
CREATE TABLE "custom_milestone_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"icon" varchar(10),
	"color" varchar(7),
	"trigger_type" varchar(30) NOT NULL,
	"trigger_days" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_custom_milestone_name" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
CREATE TABLE "milestone_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"milestone_event_id" uuid NOT NULL,
	"author_member_id" uuid NOT NULL,
	"message_body" text NOT NULL,
	"gif_url" varchar(500),
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_milestone_message_author" UNIQUE("milestone_event_id","author_member_id")
);
--> statement-breakpoint
CREATE TABLE "workspace_milestone_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"milestone_type" "milestone_type",
	"custom_milestone_type_id" uuid,
	"enabled" boolean DEFAULT true NOT NULL,
	"celebration_mode" varchar(20) DEFAULT 'auto_post' NOT NULL,
	"advance_notice_days" integer DEFAULT 3 NOT NULL,
	"pile_on_enabled" boolean DEFAULT true NOT NULL,
	"pile_on_deadline_days" integer DEFAULT 1 NOT NULL,
	"auto_post_template" text,
	"points_to_award" integer DEFAULT 0 NOT NULL,
	"points_tiers" jsonb,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_milestone_config_builtin" UNIQUE("workspace_id","milestone_type"),
	CONSTRAINT "uq_milestone_config_custom" UNIQUE("workspace_id","custom_milestone_type_id")
);
--> statement-breakpoint
CREATE TABLE "workspace_spotlight_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"managers_can_create" boolean DEFAULT true,
	"require_approval" boolean DEFAULT false,
	"default_pin_duration_hours" integer DEFAULT 72,
	"max_points_per_spotlight" integer DEFAULT 1000,
	"monthly_spotlight_budget" integer,
	"monthly_spotlight_budget_used" integer DEFAULT 0,
	"budget_period_start" timestamp,
	"default_distribution_mode" varchar(20) DEFAULT 'each',
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "workspace_spotlight_settings_workspace_id_unique" UNIQUE("workspace_id")
);
--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "birthday_opt_out" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "approval_note" text;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "approval_decided_at" timestamp;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "spotlight_badge_id" uuid;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "points_per_recipient" integer;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "points_distribution_mode" varchar(20);--> statement-breakpoint
ALTER TABLE "milestone_events" ADD COLUMN "custom_milestone_type_id" uuid;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD COLUMN "pile_on_opens_at" timestamp;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD COLUMN "pile_on_closes_at" timestamp;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD COLUMN "points_awarded" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "custom_milestone_types" ADD CONSTRAINT "custom_milestone_types_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestone_messages" ADD CONSTRAINT "milestone_messages_milestone_event_id_milestone_events_id_fk" FOREIGN KEY ("milestone_event_id") REFERENCES "public"."milestone_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestone_messages" ADD CONSTRAINT "milestone_messages_author_member_id_workspace_members_id_fk" FOREIGN KEY ("author_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_milestone_configs" ADD CONSTRAINT "workspace_milestone_configs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_milestone_configs" ADD CONSTRAINT "workspace_milestone_configs_custom_milestone_type_id_custom_milestone_types_id_fk" FOREIGN KEY ("custom_milestone_type_id") REFERENCES "public"."custom_milestone_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_spotlight_settings" ADD CONSTRAINT "workspace_spotlight_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_custom_milestone_workspace" ON "custom_milestone_types" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_milestone_messages_event" ON "milestone_messages" USING btree ("milestone_event_id");--> statement-breakpoint
CREATE INDEX "idx_milestone_configs_workspace" ON "workspace_milestone_configs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_spotlight_settings_workspace" ON "workspace_spotlight_settings" USING btree ("workspace_id");--> statement-breakpoint
ALTER TABLE "milestone_events" ADD CONSTRAINT "milestone_events_custom_milestone_type_id_custom_milestone_types_id_fk" FOREIGN KEY ("custom_milestone_type_id") REFERENCES "public"."custom_milestone_types"("id") ON DELETE set null ON UPDATE no action;