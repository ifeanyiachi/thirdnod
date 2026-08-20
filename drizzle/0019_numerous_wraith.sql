CREATE TYPE "public"."departure_type" AS ENUM('resigned', 'removed', 'terminated', 'contract_ended', 'transferred');--> statement-breakpoint
CREATE TYPE "public"."engagement_tier" AS ENUM('thriving', 'healthy', 'cooling', 'at_risk', 'disengaged');--> statement-breakpoint
CREATE TABLE "member_activity_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"week_start" date NOT NULL,
	"nods_sent" integer DEFAULT 0,
	"nods_received" integer DEFAULT 0,
	"reactions_given" integer DEFAULT 0,
	"comments_given" integer DEFAULT 0,
	"points_given" integer DEFAULT 0,
	"points_received" integer DEFAULT 0,
	"votes_given" integer DEFAULT 0,
	"milestone_contributions" integer DEFAULT 0,
	"badges_earned" integer DEFAULT 0,
	"current_streak" integer DEFAULT 0,
	"engagement_score" numeric(5, 2),
	"engagement_tier" "engagement_tier",
	"decline_flag" varchar(30),
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_member_activity_snapshot" UNIQUE("member_id","week_start")
);
--> statement-breakpoint
CREATE TABLE "member_departures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"user_id" uuid,
	"departure_type" "departure_type" NOT NULL,
	"departure_date" date NOT NULL,
	"reason" text,
	"department_id" uuid,
	"department_name" varchar(255),
	"job_title" varchar(255),
	"manager_member_id" uuid,
	"employment_start_date" date,
	"tenure_months" integer,
	"points_earned_lifetime" integer,
	"last_engagement_tier" "engagement_tier",
	"recorded_by" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "last_engagement_score" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "last_engagement_tier" "engagement_tier";--> statement-breakpoint
ALTER TABLE "workspace_members" ADD COLUMN "last_activity_at" timestamp;--> statement-breakpoint
ALTER TABLE "member_activity_snapshots" ADD CONSTRAINT "member_activity_snapshots_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_departures" ADD CONSTRAINT "member_departures_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_departures" ADD CONSTRAINT "member_departures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_departures" ADD CONSTRAINT "member_departures_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_activity_snapshots_workspace_week" ON "member_activity_snapshots" USING btree ("workspace_id","week_start");--> statement-breakpoint
CREATE INDEX "idx_activity_snapshots_member_week" ON "member_activity_snapshots" USING btree ("member_id","week_start");--> statement-breakpoint
CREATE INDEX "idx_member_departures_workspace_date" ON "member_departures" USING btree ("workspace_id","departure_date");--> statement-breakpoint
CREATE INDEX "idx_member_departures_workspace_type" ON "member_departures" USING btree ("workspace_id","departure_type");--> statement-breakpoint
CREATE INDEX "idx_member_departures_workspace_dept" ON "member_departures" USING btree ("workspace_id","department_id");