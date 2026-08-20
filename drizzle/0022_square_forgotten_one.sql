CREATE TYPE "public"."celebration_format" AS ENUM('pile_on', 'card_signing');--> statement-breakpoint
CREATE TYPE "public"."project_member_role" AS ENUM('owner', 'editor', 'viewer');--> statement-breakpoint
CREATE TYPE "public"."project_priority" AS ENUM('low', 'medium', 'high', 'urgent');--> statement-breakpoint
CREATE TYPE "public"."project_status" AS ENUM('active', 'completed', 'archived', 'on_hold');--> statement-breakpoint
CREATE TYPE "public"."task_status" AS ENUM('todo', 'in_progress', 'in_review', 'done', 'blocked');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'team_engagement_weekly';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'recognition_gap_nudge';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'team_milestone';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'manager_effectiveness_monthly';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'project_task_overdue';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'project_task_assigned';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spot_bonus_awarded';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'spot_bonus_budget_low';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'spot_bonus_given';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'spot_bonus_received';--> statement-breakpoint
ALTER TYPE "public"."post_type" ADD VALUE 'spot_bonus';--> statement-breakpoint
CREATE TABLE "project_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"role" "project_member_role" DEFAULT 'editor' NOT NULL,
	"added_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "project_task_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "project_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"title" varchar(500) NOT NULL,
	"description" text,
	"status" "task_status" DEFAULT 'todo' NOT NULL,
	"priority" "project_priority" DEFAULT 'medium' NOT NULL,
	"assignee_id" uuid,
	"reporter_id" uuid,
	"due_date" date,
	"completed_at" timestamp,
	"sort_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"status" "project_status" DEFAULT 'active' NOT NULL,
	"priority" "project_priority" DEFAULT 'medium' NOT NULL,
	"owner_id" uuid NOT NULL,
	"department_id" uuid,
	"team_id" uuid,
	"start_date" date,
	"due_date" date,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "manager_spot_bonus_budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"budget_allocated" integer DEFAULT 0 NOT NULL,
	"budget_used" integer DEFAULT 0 NOT NULL,
	"period_start" timestamp NOT NULL,
	"period_end" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_manager_spot_budget_period" UNIQUE("workspace_id","member_id","period_start")
);
--> statement-breakpoint
CREATE TABLE "spot_bonuses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"nod_id" uuid,
	"sender_member_id" uuid NOT NULL,
	"recipient_member_id" uuid NOT NULL,
	"points" integer NOT NULL,
	"reason" text,
	"approval_status" varchar(20) DEFAULT 'approved' NOT NULL,
	"approved_by_member_id" uuid,
	"approval_decided_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "workspace_spot_bonus_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"default_manager_budget" integer DEFAULT 500 NOT NULL,
	"budget_period" "gift_budget_period" DEFAULT 'monthly' NOT NULL,
	"max_per_bonus" integer DEFAULT 200 NOT NULL,
	"min_per_bonus" integer DEFAULT 10 NOT NULL,
	"require_reason" boolean DEFAULT true NOT NULL,
	"auto_approve_threshold" integer,
	"show_amount_in_feed" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_spot_bonus_settings_workspace" UNIQUE("workspace_id")
);
--> statement-breakpoint
ALTER TABLE "milestone_messages" ADD COLUMN "emoji_stamp" varchar(10);--> statement-breakpoint
ALTER TABLE "workspace_milestone_configs" ADD COLUMN "celebration_format" varchar(20) DEFAULT 'pile_on' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspace_milestone_configs" ADD COLUMN "card_theme" varchar(30) DEFAULT 'classic';--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_task_comments" ADD CONSTRAINT "project_task_comments_task_id_project_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."project_tasks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_task_comments" ADD CONSTRAINT "project_task_comments_author_id_workspace_members_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_tasks" ADD CONSTRAINT "project_tasks_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_tasks" ADD CONSTRAINT "project_tasks_assignee_id_workspace_members_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_tasks" ADD CONSTRAINT "project_tasks_reporter_id_workspace_members_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_workspace_members_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_team_id_org_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."org_teams"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manager_spot_bonus_budgets" ADD CONSTRAINT "manager_spot_bonus_budgets_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "manager_spot_bonus_budgets" ADD CONSTRAINT "manager_spot_bonus_budgets_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spot_bonuses" ADD CONSTRAINT "spot_bonuses_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spot_bonuses" ADD CONSTRAINT "spot_bonuses_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spot_bonuses" ADD CONSTRAINT "spot_bonuses_sender_member_id_workspace_members_id_fk" FOREIGN KEY ("sender_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spot_bonuses" ADD CONSTRAINT "spot_bonuses_recipient_member_id_workspace_members_id_fk" FOREIGN KEY ("recipient_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spot_bonuses" ADD CONSTRAINT "spot_bonuses_approved_by_member_id_workspace_members_id_fk" FOREIGN KEY ("approved_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_spot_bonus_settings" ADD CONSTRAINT "workspace_spot_bonus_settings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_project_members_project" ON "project_members" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_project_members_member" ON "project_members" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_project_task_comments_task" ON "project_task_comments" USING btree ("task_id");--> statement-breakpoint
CREATE INDEX "idx_project_tasks_project" ON "project_tasks" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "idx_project_tasks_assignee" ON "project_tasks" USING btree ("assignee_id");--> statement-breakpoint
CREATE INDEX "idx_project_tasks_status" ON "project_tasks" USING btree ("project_id","status");--> statement-breakpoint
CREATE INDEX "idx_projects_workspace" ON "projects" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_projects_owner" ON "projects" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "idx_projects_status" ON "projects" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "idx_manager_spot_budget_workspace" ON "manager_spot_bonus_budgets" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_manager_spot_budget_member" ON "manager_spot_bonus_budgets" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_spot_bonuses_workspace" ON "spot_bonuses" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_spot_bonuses_sender" ON "spot_bonuses" USING btree ("sender_member_id");--> statement-breakpoint
CREATE INDEX "idx_spot_bonuses_recipient" ON "spot_bonuses" USING btree ("recipient_member_id");--> statement-breakpoint
CREATE INDEX "idx_spot_bonuses_approval" ON "spot_bonuses" USING btree ("approval_status");