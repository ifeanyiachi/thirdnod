CREATE TYPE "public"."badge_category" AS ENUM('automatic', 'manual');--> statement-breakpoint
CREATE TYPE "public"."leaderboard_metric" AS ENUM('recognition_given', 'recognition_received', 'points_given', 'points_received', 'badges_earned', 'longest_streak');--> statement-breakpoint
CREATE TYPE "public"."leaderboard_reset_period" AS ENUM('weekly', 'monthly', 'quarterly', 'annual', 'never');--> statement-breakpoint
CREATE TYPE "public"."leaderboard_visibility" AS ENUM('all', 'managers', 'admins', 'off');--> statement-breakpoint
CREATE TYPE "public"."streak_type" AS ENUM('weekly_recognition', 'daily_recognition');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'badge_earned';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'level_up';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'streak_reminder';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'leaderboard_position';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'milestone_awarded';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'badge_bonus';--> statement-breakpoint
CREATE TABLE "badge_definitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"emoji" varchar(10),
	"icon_url" varchar(500),
	"category" "badge_category" NOT NULL,
	"trigger_rule" jsonb,
	"bonus_points" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"is_default" boolean DEFAULT false,
	"display_order" integer DEFAULT 0,
	"retired_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_badge_def_name" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
CREATE TABLE "leaderboard_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"metric_type" "leaderboard_metric" NOT NULL,
	"visibility" "leaderboard_visibility" DEFAULT 'all',
	"reset_period" "leaderboard_reset_period" DEFAULT 'monthly',
	"last_reset_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_leaderboard_config" UNIQUE("workspace_id","metric_type")
);
--> statement-breakpoint
CREATE TABLE "level_definitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"level" integer NOT NULL,
	"name" varchar(50) NOT NULL,
	"min_points" integer NOT NULL,
	"emoji" varchar(10),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_level_def_workspace_level" UNIQUE("workspace_id","level")
);
--> statement-breakpoint
CREATE TABLE "member_badges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"badge_definition_id" uuid NOT NULL,
	"earned_at" timestamp DEFAULT now(),
	"awarded_by_member_id" uuid,
	"feed_post_id" uuid,
	"note" text,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_member_badge" UNIQUE("member_id","badge_definition_id")
);
--> statement-breakpoint
CREATE TABLE "member_levels" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"level" integer DEFAULT 1,
	"level_name" varchar(50) DEFAULT 'Newcomer',
	"total_points_earned" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "member_levels_member_id_unique" UNIQUE("member_id")
);
--> statement-breakpoint
CREATE TABLE "streak_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"streak_type" "streak_type" NOT NULL,
	"current_streak" integer DEFAULT 0,
	"longest_streak" integer DEFAULT 0,
	"last_activity_date" date,
	"streak_start_date" date,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_streak_member_type" UNIQUE("member_id","streak_type")
);
--> statement-breakpoint
ALTER TABLE "badge_definitions" ADD CONSTRAINT "badge_definitions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_configs" ADD CONSTRAINT "leaderboard_configs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "level_definitions" ADD CONSTRAINT "level_definitions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_badges" ADD CONSTRAINT "member_badges_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_badges" ADD CONSTRAINT "member_badges_badge_definition_id_badge_definitions_id_fk" FOREIGN KEY ("badge_definition_id") REFERENCES "public"."badge_definitions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_badges" ADD CONSTRAINT "member_badges_awarded_by_member_id_workspace_members_id_fk" FOREIGN KEY ("awarded_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_badges" ADD CONSTRAINT "member_badges_feed_post_id_nods_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."nods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_levels" ADD CONSTRAINT "member_levels_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "streak_records" ADD CONSTRAINT "streak_records_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_badge_defs_workspace" ON "badge_definitions" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_badge_defs_category" ON "badge_definitions" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_leaderboard_configs_workspace" ON "leaderboard_configs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_level_defs_workspace" ON "level_definitions" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_member_badges_member" ON "member_badges" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_member_badges_definition" ON "member_badges" USING btree ("badge_definition_id");--> statement-breakpoint
CREATE INDEX "idx_member_badges_earned" ON "member_badges" USING btree ("earned_at");--> statement-breakpoint
CREATE INDEX "idx_member_levels_level" ON "member_levels" USING btree ("level");--> statement-breakpoint
CREATE INDEX "idx_streak_records_member" ON "streak_records" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_streak_records_current" ON "streak_records" USING btree ("current_streak");