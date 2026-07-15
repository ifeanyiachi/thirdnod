CREATE TYPE "public"."points_requirement" AS ENUM('required', 'optional', 'disabled');--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "peer_recognition_points_requirement" "points_requirement" DEFAULT 'optional';--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "media_width" integer;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "media_height" integer;