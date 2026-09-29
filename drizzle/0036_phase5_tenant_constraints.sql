-- Phase 5: enforce workspace/member consistency at the database boundary.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_nods_workspace_sender'
  ) THEN
    ALTER TABLE "nods"
      ADD CONSTRAINT "fk_nods_workspace_sender"
      FOREIGN KEY ("workspace_id", "sender_id")
      REFERENCES "workspace_members" ("workspace_id", "user_id");
  END IF;
END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "uq_workspace_members_workspace_id_id"
  ON "workspace_members" ("workspace_id", "id");
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_points_transactions_workspace_member'
  ) THEN
    ALTER TABLE "points_transactions"
      ADD CONSTRAINT "fk_points_transactions_workspace_member"
      FOREIGN KEY ("workspace_id", "member_id")
      REFERENCES "workspace_members" ("workspace_id", "id");
  END IF;
END $$;
