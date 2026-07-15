CREATE TYPE "public"."post_type" AS ENUM('peer_recognition', 'spotlight', 'milestone', 'nomination_winner', 'incentive_completion', 'badge_earned', 'level_up', 'group_recognition');--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "post_type" "post_type" DEFAULT 'peer_recognition';--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "media_url" varchar(500);--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "media_type" varchar(20);--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "hashtags" text[];--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "metadata" jsonb DEFAULT '{}'::jsonb;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "pinned_until" timestamp;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "approval_status" varchar(20);--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "approved_by_member_id" uuid;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "reaction_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "comment_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "boost_count" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "nods" ADD COLUMN "boost_points_total" integer DEFAULT 0;--> statement-breakpoint
ALTER TABLE "nods" ADD CONSTRAINT "nods_approved_by_member_id_workspace_members_id_fk" FOREIGN KEY ("approved_by_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_nods_post_type" ON "nods" USING btree ("post_type");--> statement-breakpoint
CREATE INDEX "idx_nods_pinned_until" ON "nods" USING btree ("pinned_until");--> statement-breakpoint
CREATE INDEX "idx_nods_approval_status" ON "nods" USING btree ("approval_status");--> statement-breakpoint
CREATE INDEX "idx_nods_feed_cursor" ON "nods" USING btree ("workspace_id","published_at","id");--> statement-breakpoint
CREATE INDEX "idx_nods_hashtags" ON "nods" USING gin ("hashtags");