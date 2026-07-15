CREATE TYPE "public"."award_cycle_status" AS ENUM('nominations_open', 'voting_open', 'judging', 'completed');--> statement-breakpoint
CREATE TYPE "public"."award_program_status" AS ENUM('draft', 'active', 'paused', 'archived');--> statement-breakpoint
CREATE TYPE "public"."award_recurrence" AS ENUM('one_time', 'monthly', 'quarterly', 'annual');--> statement-breakpoint
CREATE TYPE "public"."award_selection_mode" AS ENUM('judge_panel', 'open_vote');--> statement-breakpoint
CREATE TYPE "public"."challenge_participant_status" AS ENUM('active', 'completed', 'withdrawn');--> statement-breakpoint
CREATE TYPE "public"."challenge_status" AS ENUM('draft', 'active', 'completed', 'archived');--> statement-breakpoint
CREATE TYPE "public"."challenge_tracking_mode" AS ENUM('self_report', 'admin_verify', 'automatic');--> statement-breakpoint
CREATE TYPE "public"."challenge_type" AS ENUM('individual', 'team', 'habit');--> statement-breakpoint
CREATE TYPE "public"."nomination_status" AS ENUM('pending', 'shortlisted', 'winner', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."scheduled_event_status" AS ENUM('pending', 'processing', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."team_member_role" AS ENUM('lead', 'member');--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'nominations_open';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'nomination_received';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'voting_open';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'vote_reminder';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'award_winner';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'award_winner_announced';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'judge_assigned';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_available';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_starting_soon';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_progress_milestone';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_ending_soon';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_completed';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_team_standings';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_progress_approved';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_progress_rejected';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'challenge_team_won';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'award_winner';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'award_nominee';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'challenge_participation';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'challenge_completion';--> statement-breakpoint
ALTER TYPE "public"."points_tx_type" ADD VALUE 'challenge_team_win';--> statement-breakpoint
ALTER TYPE "public"."workspace_role" ADD VALUE 'team_lead' BEFORE 'member';--> statement-breakpoint
CREATE TABLE "award_nomination_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nomination_id" uuid NOT NULL,
	"voter_member_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_vote_nomination_voter" UNIQUE("nomination_id","voter_member_id")
);
--> statement-breakpoint
CREATE TABLE "award_nominations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cycle_id" uuid NOT NULL,
	"nominator_member_id" uuid NOT NULL,
	"nominee_member_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" "nomination_status" DEFAULT 'pending',
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_nomination_per_nominator_nominee" UNIQUE("cycle_id","nominator_member_id","nominee_member_id")
);
--> statement-breakpoint
CREATE TABLE "award_program_cycles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"cycle_number" integer NOT NULL,
	"status" "award_cycle_status" DEFAULT 'nominations_open',
	"nomination_start_date" timestamp NOT NULL,
	"nomination_end_date" timestamp NOT NULL,
	"voting_start_date" timestamp,
	"voting_end_date" timestamp,
	"winner_id" uuid,
	"winner_announced_at" timestamp,
	"feed_post_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_program_cycle" UNIQUE("program_id","cycle_number")
);
--> statement-breakpoint
CREATE TABLE "award_program_judges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cycle_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"added_by_member_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_judge_cycle_member" UNIQUE("cycle_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "award_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"emoji" varchar(10),
	"icon_url" varchar(500),
	"status" "award_program_status" DEFAULT 'draft',
	"selection_mode" "award_selection_mode" NOT NULL,
	"recurrence" "award_recurrence" NOT NULL,
	"max_nominations_per_member" integer DEFAULT 1,
	"self_nomination_allowed" boolean DEFAULT false,
	"eligibility_rule" jsonb,
	"points_for_winner" integer DEFAULT 0,
	"points_for_nominees" integer DEFAULT 0,
	"badge_definition_id" uuid,
	"badge_per_cycle" boolean DEFAULT false,
	"current_cycle_id" uuid,
	"created_by_member_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "challenge_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"challenge_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"joined_at" timestamp DEFAULT now(),
	"current_progress" integer DEFAULT 0 NOT NULL,
	"completed_at" timestamp,
	"status" "challenge_participant_status" DEFAULT 'active' NOT NULL,
	"feed_post_id" uuid,
	CONSTRAINT "uq_challenge_participant" UNIQUE("challenge_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_progress_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"participant_id" uuid NOT NULL,
	"progress_value" integer DEFAULT 1 NOT NULL,
	"note" text,
	"evidence_url" varchar(500),
	"logged_at" timestamp DEFAULT now(),
	"approved_at" timestamp,
	"approved_by_member_id" uuid,
	"rejected_at" timestamp,
	"rejected_by_member_id" uuid
);
--> statement-breakpoint
CREATE TABLE "challenge_team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"challenge_team_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	CONSTRAINT "uq_challenge_team_member" UNIQUE("challenge_team_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "challenge_teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"challenge_id" uuid NOT NULL,
	"team_name" varchar(255) NOT NULL,
	"department" varchar(255),
	"total_progress" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "uq_challenge_team_name" UNIQUE("challenge_id","team_name")
);
--> statement-breakpoint
CREATE TABLE "challenges" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"image_url" varchar(500),
	"challenge_type" "challenge_type" DEFAULT 'individual' NOT NULL,
	"status" "challenge_status" DEFAULT 'draft' NOT NULL,
	"start_date" timestamp NOT NULL,
	"end_date" timestamp,
	"is_ongoing" boolean DEFAULT false,
	"goal_description" text,
	"goal_metric" varchar(100),
	"goal_target" integer NOT NULL,
	"tracking_mode" "challenge_tracking_mode" DEFAULT 'self_report' NOT NULL,
	"approval_required" boolean DEFAULT false,
	"points_reward" integer DEFAULT 0 NOT NULL,
	"participation_points" integer DEFAULT 0,
	"team_winner_bonus_points" integer DEFAULT 0,
	"badge_definition_id" uuid,
	"max_participants" integer,
	"department_filter" text[],
	"created_by_member_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "scheduled_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"type" varchar(100) NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb,
	"run_at" timestamp NOT NULL,
	"status" "scheduled_event_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"last_error" text,
	"created_at" timestamp DEFAULT now(),
	"completed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"head_member_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_department_name" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
CREATE TABLE "org_team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"role" "team_member_role" DEFAULT 'member',
	"added_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_org_team_member" UNIQUE("team_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "org_teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"created_by_member_id" uuid,
	"is_archived" boolean DEFAULT false,
	"visibility" varchar(20) DEFAULT 'workspace',
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_org_team_name" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "department_id" uuid;--> statement-breakpoint
ALTER TABLE "award_nomination_votes" ADD CONSTRAINT "award_nomination_votes_nomination_id_award_nominations_id_fk" FOREIGN KEY ("nomination_id") REFERENCES "public"."award_nominations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nomination_votes" ADD CONSTRAINT "award_nomination_votes_voter_member_id_workspace_members_id_fk" FOREIGN KEY ("voter_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD CONSTRAINT "award_nominations_cycle_id_award_program_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."award_program_cycles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD CONSTRAINT "award_nominations_nominator_member_id_workspace_members_id_fk" FOREIGN KEY ("nominator_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_nominations" ADD CONSTRAINT "award_nominations_nominee_member_id_workspace_members_id_fk" FOREIGN KEY ("nominee_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_program_cycles" ADD CONSTRAINT "award_program_cycles_program_id_award_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."award_programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_program_cycles" ADD CONSTRAINT "award_program_cycles_winner_id_workspace_members_id_fk" FOREIGN KEY ("winner_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_program_cycles" ADD CONSTRAINT "award_program_cycles_feed_post_id_nods_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_program_judges" ADD CONSTRAINT "award_program_judges_cycle_id_award_program_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "public"."award_program_cycles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_program_judges" ADD CONSTRAINT "award_program_judges_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_program_judges" ADD CONSTRAINT "award_program_judges_added_by_member_id_workspace_members_id_fk" FOREIGN KEY ("added_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_programs" ADD CONSTRAINT "award_programs_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_programs" ADD CONSTRAINT "award_programs_created_by_member_id_workspace_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_feed_post_id_nods_id_fk" FOREIGN KEY ("feed_post_id") REFERENCES "public"."nods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_progress_logs" ADD CONSTRAINT "challenge_progress_logs_participant_id_challenge_participants_id_fk" FOREIGN KEY ("participant_id") REFERENCES "public"."challenge_participants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_progress_logs" ADD CONSTRAINT "challenge_progress_logs_approved_by_member_id_workspace_members_id_fk" FOREIGN KEY ("approved_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_progress_logs" ADD CONSTRAINT "challenge_progress_logs_rejected_by_member_id_workspace_members_id_fk" FOREIGN KEY ("rejected_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_team_members" ADD CONSTRAINT "challenge_team_members_challenge_team_id_challenge_teams_id_fk" FOREIGN KEY ("challenge_team_id") REFERENCES "public"."challenge_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_team_members" ADD CONSTRAINT "challenge_team_members_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenge_teams" ADD CONSTRAINT "challenge_teams_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "challenges" ADD CONSTRAINT "challenges_created_by_member_id_workspace_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_head_member_id_workspace_members_id_fk" FOREIGN KEY ("head_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_team_members" ADD CONSTRAINT "org_team_members_team_id_org_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."org_teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_team_members" ADD CONSTRAINT "org_team_members_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_teams" ADD CONSTRAINT "org_teams_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_teams" ADD CONSTRAINT "org_teams_created_by_member_id_workspace_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_nomination_votes_nomination" ON "award_nomination_votes" USING btree ("nomination_id");--> statement-breakpoint
CREATE INDEX "idx_nomination_votes_voter" ON "award_nomination_votes" USING btree ("voter_member_id");--> statement-breakpoint
CREATE INDEX "idx_nominations_cycle" ON "award_nominations" USING btree ("cycle_id");--> statement-breakpoint
CREATE INDEX "idx_nominations_nominee" ON "award_nominations" USING btree ("nominee_member_id");--> statement-breakpoint
CREATE INDEX "idx_nominations_nominator" ON "award_nominations" USING btree ("nominator_member_id");--> statement-breakpoint
CREATE INDEX "idx_nominations_status" ON "award_nominations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_award_cycles_program" ON "award_program_cycles" USING btree ("program_id");--> statement-breakpoint
CREATE INDEX "idx_award_cycles_status" ON "award_program_cycles" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_award_judges_cycle" ON "award_program_judges" USING btree ("cycle_id");--> statement-breakpoint
CREATE INDEX "idx_award_programs_workspace" ON "award_programs" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_award_programs_status" ON "award_programs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_challenge_participants_challenge" ON "challenge_participants" USING btree ("challenge_id");--> statement-breakpoint
CREATE INDEX "idx_challenge_participants_member" ON "challenge_participants" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_progress_logs_participant" ON "challenge_progress_logs" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "idx_progress_logs_logged_at" ON "challenge_progress_logs" USING btree ("logged_at");--> statement-breakpoint
CREATE INDEX "idx_challenge_team_members_team" ON "challenge_team_members" USING btree ("challenge_team_id");--> statement-breakpoint
CREATE INDEX "idx_challenge_teams_challenge" ON "challenge_teams" USING btree ("challenge_id");--> statement-breakpoint
CREATE INDEX "idx_challenges_workspace_id" ON "challenges" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_challenges_status" ON "challenges" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_challenges_workspace_status" ON "challenges" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "idx_scheduled_events_poll" ON "scheduled_events" USING btree ("status","run_at");--> statement-breakpoint
CREATE INDEX "idx_scheduled_events_type" ON "scheduled_events" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_departments_workspace" ON "departments" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_departments_head" ON "departments" USING btree ("head_member_id");--> statement-breakpoint
CREATE INDEX "idx_org_team_members_team" ON "org_team_members" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "idx_org_team_members_member" ON "org_team_members" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_org_teams_workspace" ON "org_teams" USING btree ("workspace_id");