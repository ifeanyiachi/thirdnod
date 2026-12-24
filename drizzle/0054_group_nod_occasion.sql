-- group_nods.occasion was added to the old database directly and never had a migration, so
-- databases built from this folder lack it and every group card page fails without it.
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "occasion" varchar(32);
