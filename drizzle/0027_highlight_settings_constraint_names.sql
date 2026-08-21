-- Fix constraint/index names left behind by an out-of-band rename.
--
-- On databases where workspace_spotlight_settings was renamed to
-- workspace_highlight_settings with a bare "ALTER TABLE ... RENAME TO" (applied outside
-- the migration chain), PostgreSQL did not cascade the rename to the table's dependent
-- objects, so its primary key, unique constraint, foreign key, and index kept their old
-- spotlight names. Migration 0026 renames those on databases built fresh from the chain;
-- this migration brings out-of-band-renamed databases into line.
--
-- Each rename is guarded on the old spotlight-named object still existing, so this is a
-- no-op on databases that already carry the highlight names (including fresh databases
-- where 0026 already handled them).
DO $$
BEGIN
  IF to_regclass('public.workspace_highlight_settings') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'workspace_spotlight_settings_pkey'
        AND conrelid = 'public.workspace_highlight_settings'::regclass
    ) THEN
      ALTER TABLE "workspace_highlight_settings" RENAME CONSTRAINT "workspace_spotlight_settings_pkey" TO "workspace_highlight_settings_pkey";
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'workspace_spotlight_settings_workspace_id_unique'
        AND conrelid = 'public.workspace_highlight_settings'::regclass
    ) THEN
      ALTER TABLE "workspace_highlight_settings" RENAME CONSTRAINT "workspace_spotlight_settings_workspace_id_unique" TO "workspace_highlight_settings_workspace_id_unique";
    END IF;
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'workspace_spotlight_settings_workspace_id_workspaces_id_fk'
        AND conrelid = 'public.workspace_highlight_settings'::regclass
    ) THEN
      ALTER TABLE "workspace_highlight_settings" RENAME CONSTRAINT "workspace_spotlight_settings_workspace_id_workspaces_id_fk" TO "workspace_highlight_settings_workspace_id_workspaces_id_fk";
    END IF;
    IF to_regclass('public.idx_spotlight_settings_workspace') IS NOT NULL THEN
      ALTER INDEX "idx_spotlight_settings_workspace" RENAME TO "idx_highlight_settings_workspace";
    END IF;
  END IF;
END $$;
