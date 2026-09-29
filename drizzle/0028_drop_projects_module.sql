-- Remove the projects / task-tracking module.
--
-- Drops the projects, project_tasks, project_task_comments and project_members
-- tables and their enum types (project_status, project_priority, task_status,
-- project_member_role), and removes the two now-unused notification_type values
-- (project_task_overdue, project_task_assigned).
--
-- Every step is guarded so this is a no-op on databases where the module was
-- already removed out-of-band (e.g. via raw SQL).

-- 1. Recreate notification_type without the two project values. Only runs while
--    those values still exist, so it is idempotent.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'notification_type'
      AND e.enumlabel IN ('project_task_overdue', 'project_task_assigned')
  ) THEN
    DELETE FROM "notifications"
    WHERE "type" IN ('project_task_overdue', 'project_task_assigned');
    DELETE FROM "notification_preferences"
    WHERE "event_type" IN ('project_task_overdue', 'project_task_assigned');

    ALTER TYPE "notification_type" RENAME TO "notification_type_old";

    CREATE TYPE "notification_type" AS ENUM (
      'nod_received', 'reaction', 'response', 'group_invite', 'group_published',
      'schedule_sent', 'delivery_update', 'gift_delivered', 'win_reaction',
      'recognition_received', 'recognition_value_tagged', 'budget_low',
      'milestone_upcoming', 'reward_redeemed', 'points_received', 'points_voted',
      'allowance_granted', 'redemption_status', 'milestone_pile_on_reminder',
      'milestone_manager_nudge', 'milestone_team_nudge', 'highlight_received',
      'highlight_pending', 'highlight_approved', 'highlight_rejected',
      'highlight_published', 'badge_earned', 'level_up', 'streak_reminder',
      'leaderboard_position', 'nominations_open', 'nomination_received',
      'voting_open', 'vote_reminder', 'award_winner', 'award_winner_announced',
      'judge_assigned', 'nomination_feedback_shared', 'engagement_decline_alert',
      'team_risk_alert', 'team_engagement_weekly', 'recognition_gap_nudge',
      'team_milestone', 'manager_effectiveness_monthly', 'bonus_awarded',
      'bonus_budget_low', 'bonus_budget_delegated', 'card_signing_invite',
      'card_signing_reminder', 'card_delivered', 'card_new_signature'
    );

    ALTER TABLE "notifications"
      ALTER COLUMN "type" TYPE "notification_type"
      USING "type"::text::"notification_type";
    ALTER TABLE "notification_preferences"
      ALTER COLUMN "event_type" TYPE "notification_type"
      USING "event_type"::text::"notification_type";

    DROP TYPE "notification_type_old";
  END IF;
END $$;
--> statement-breakpoint

-- 2. Drop the project tables (child tables first; CASCADE covers FKs regardless).
DROP TABLE IF EXISTS "project_task_comments" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "project_members" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "project_tasks" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "projects" CASCADE;--> statement-breakpoint

-- 3. Drop the project enum types.
DROP TYPE IF EXISTS "project_status";--> statement-breakpoint
DROP TYPE IF EXISTS "project_priority";--> statement-breakpoint
DROP TYPE IF EXISTS "task_status";--> statement-breakpoint
DROP TYPE IF EXISTS "project_member_role";
