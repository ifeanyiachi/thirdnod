-- Rename the "spotlight" feature's database objects to "highlight" so the migration
-- history matches the renamed schema (src/lib/db/schema). The rename was previously
-- applied to code and to already-provisioned databases out of band; this migration
-- captures it for fresh databases.
--
-- Every rename is guarded so it runs only when the old spotlight-named object still
-- exists. That makes this migration a safe no-op on databases already carrying the
-- highlight names, and a rename on databases still built with the spotlight names.

-- Table + its spotlight-named columns, constraints, and index. They are all created
-- together (migration 0007), so a single guard on the table covers the whole set.
DO $$
BEGIN
  IF to_regclass('public.workspace_spotlight_settings') IS NOT NULL THEN
    ALTER TABLE "workspace_spotlight_settings" RENAME COLUMN "max_points_per_spotlight" TO "max_points_per_highlight";
    ALTER TABLE "workspace_spotlight_settings" RENAME COLUMN "monthly_spotlight_budget" TO "monthly_highlight_budget";
    ALTER TABLE "workspace_spotlight_settings" RENAME COLUMN "monthly_spotlight_budget_used" TO "monthly_highlight_budget_used";
    ALTER TABLE "workspace_spotlight_settings" RENAME CONSTRAINT "workspace_spotlight_settings_pkey" TO "workspace_highlight_settings_pkey";
    ALTER TABLE "workspace_spotlight_settings" RENAME CONSTRAINT "workspace_spotlight_settings_workspace_id_unique" TO "workspace_highlight_settings_workspace_id_unique";
    ALTER TABLE "workspace_spotlight_settings" RENAME CONSTRAINT "workspace_spotlight_settings_workspace_id_workspaces_id_fk" TO "workspace_highlight_settings_workspace_id_workspaces_id_fk";
    ALTER INDEX "idx_spotlight_settings_workspace" RENAME TO "idx_highlight_settings_workspace";
    ALTER TABLE "workspace_spotlight_settings" RENAME TO "workspace_highlight_settings";
  END IF;
END $$;--> statement-breakpoint
-- nods.spotlight_badge_id -> nods.highlight_badge_id
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'nods' AND column_name = 'spotlight_badge_id'
  ) THEN
    ALTER TABLE "nods" RENAME COLUMN "spotlight_badge_id" TO "highlight_badge_id";
  END IF;
END $$;--> statement-breakpoint
-- post_type enum: 'spotlight' -> 'highlight'
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'post_type' AND e.enumlabel = 'spotlight'
  ) THEN
    ALTER TYPE "public"."post_type" RENAME VALUE 'spotlight' TO 'highlight';
  END IF;
END $$;--> statement-breakpoint
-- notification_type enum: spotlight_* -> highlight_*
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'notification_type' AND e.enumlabel = 'spotlight_received') THEN
    ALTER TYPE "public"."notification_type" RENAME VALUE 'spotlight_received' TO 'highlight_received';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'notification_type' AND e.enumlabel = 'spotlight_pending') THEN
    ALTER TYPE "public"."notification_type" RENAME VALUE 'spotlight_pending' TO 'highlight_pending';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'notification_type' AND e.enumlabel = 'spotlight_approved') THEN
    ALTER TYPE "public"."notification_type" RENAME VALUE 'spotlight_approved' TO 'highlight_approved';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'notification_type' AND e.enumlabel = 'spotlight_rejected') THEN
    ALTER TYPE "public"."notification_type" RENAME VALUE 'spotlight_rejected' TO 'highlight_rejected';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'notification_type' AND e.enumlabel = 'spotlight_published') THEN
    ALTER TYPE "public"."notification_type" RENAME VALUE 'spotlight_published' TO 'highlight_published';
  END IF;
END $$;--> statement-breakpoint
-- points_tx_type enum: spotlight_* -> highlight_*
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'points_tx_type' AND e.enumlabel = 'spotlight_given') THEN
    ALTER TYPE "public"."points_tx_type" RENAME VALUE 'spotlight_given' TO 'highlight_given';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'points_tx_type' AND e.enumlabel = 'spotlight_received') THEN
    ALTER TYPE "public"."points_tx_type" RENAME VALUE 'spotlight_received' TO 'highlight_received';
  END IF;
END $$;
