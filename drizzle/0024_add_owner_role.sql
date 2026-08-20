-- Add 'owner' value to the workspace_role enum
ALTER TYPE "workspace_role" ADD VALUE 'owner' BEFORE 'workspace_admin';

-- Migrate existing workspace owners to the 'owner' role
UPDATE "workspace_members" wm
SET "role" = 'owner'
FROM "workspaces" w
WHERE wm."workspace_id" = w."id" AND wm."user_id" = w."owner_id";
