ALTER TABLE "workspace_invitations" ADD COLUMN "department_id" uuid;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD COLUMN "team_ids" jsonb;