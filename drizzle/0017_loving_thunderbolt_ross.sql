DROP TABLE "challenge_participants" CASCADE;--> statement-breakpoint
DROP TABLE "challenge_progress_logs" CASCADE;--> statement-breakpoint
DROP TABLE "challenge_team_members" CASCADE;--> statement-breakpoint
DROP TABLE "challenge_teams" CASCADE;--> statement-breakpoint
DROP TABLE "challenges" CASCADE;--> statement-breakpoint
DELETE FROM "notification_preferences" WHERE "event_type"::text IN ('challenge_available', 'challenge_starting_soon', 'challenge_progress_milestone', 'challenge_ending_soon', 'challenge_completed', 'challenge_team_standings', 'challenge_progress_approved', 'challenge_progress_rejected', 'challenge_team_won');--> statement-breakpoint
DELETE FROM "notifications" WHERE "type"::text IN ('challenge_available', 'challenge_starting_soon', 'challenge_progress_milestone', 'challenge_ending_soon', 'challenge_completed', 'challenge_team_standings', 'challenge_progress_approved', 'challenge_progress_rejected', 'challenge_team_won');--> statement-breakpoint
ALTER TABLE "notification_preferences" ALTER COLUMN "event_type" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."notification_type";--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('nod_received', 'reaction', 'response', 'group_invite', 'group_published', 'schedule_sent', 'delivery_update', 'gift_delivered', 'win_reaction', 'recognition_received', 'recognition_value_tagged', 'budget_low', 'milestone_upcoming', 'reward_redeemed', 'points_received', 'points_voted', 'allowance_granted', 'redemption_status', 'milestone_pile_on_reminder', 'milestone_manager_nudge', 'milestone_team_nudge', 'spotlight_received', 'spotlight_pending', 'spotlight_approved', 'spotlight_rejected', 'spotlight_published', 'badge_earned', 'level_up', 'streak_reminder', 'leaderboard_position', 'nominations_open', 'nomination_received', 'voting_open', 'vote_reminder', 'award_winner', 'award_winner_announced', 'judge_assigned', 'nomination_feedback_shared');--> statement-breakpoint
ALTER TABLE "notification_preferences" ALTER COLUMN "event_type" SET DATA TYPE "public"."notification_type" USING "event_type"::"public"."notification_type";--> statement-breakpoint
ALTER TABLE "notifications" ALTER COLUMN "type" SET DATA TYPE "public"."notification_type" USING "type"::"public"."notification_type";--> statement-breakpoint
DELETE FROM "points_transactions" WHERE "type"::text IN ('challenge_participation', 'challenge_completion', 'challenge_team_win');--> statement-breakpoint
ALTER TABLE "points_transactions" ALTER COLUMN "type" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."points_tx_type";--> statement-breakpoint
CREATE TYPE "public"."points_tx_type" AS ENUM('allowance_grant', 'given', 'received', 'vote_given', 'vote_received', 'redeemed', 'refund', 'adjustment', 'expired', 'spotlight_given', 'spotlight_received', 'milestone_awarded', 'badge_bonus', 'award_winner', 'award_nominee');--> statement-breakpoint
ALTER TABLE "points_transactions" ALTER COLUMN "type" SET DATA TYPE "public"."points_tx_type" USING "type"::"public"."points_tx_type";--> statement-breakpoint
DELETE FROM "nods" WHERE "post_type"::text = 'incentive_completion';--> statement-breakpoint
ALTER TABLE "nods" ALTER COLUMN "post_type" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "nods" ALTER COLUMN "post_type" SET DEFAULT 'peer_recognition'::text;--> statement-breakpoint
DROP TYPE "public"."post_type";--> statement-breakpoint
CREATE TYPE "public"."post_type" AS ENUM('peer_recognition', 'spotlight', 'milestone', 'nomination_winner', 'badge_earned', 'level_up', 'group_recognition');--> statement-breakpoint
ALTER TABLE "nods" ALTER COLUMN "post_type" SET DEFAULT 'peer_recognition'::"public"."post_type";--> statement-breakpoint
ALTER TABLE "nods" ALTER COLUMN "post_type" SET DATA TYPE "public"."post_type" USING "post_type"::"public"."post_type";--> statement-breakpoint
DROP TYPE "public"."challenge_participant_status";--> statement-breakpoint
DROP TYPE "public"."challenge_status";--> statement-breakpoint
DROP TYPE "public"."challenge_tracking_mode";--> statement-breakpoint
DROP TYPE "public"."challenge_type";
