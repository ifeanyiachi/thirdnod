-- Group card redo Phase 5: scheduled sends (decision 4) and a free-text gift
-- promise for "everyone brings their own" cards (decision 2).
-- scheduled_publish_at is an exact instant (the organizer picks 9:00 in their
-- own timezone), so it is timestamptz. The cron publishes drafts whose time has
-- come; the partial index keeps that lookup to the few scheduled drafts.

ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "scheduled_publish_at" timestamptz;
ALTER TABLE "group_nod_contributors" ADD COLUMN IF NOT EXISTS "own_gift_note" varchar(280);
CREATE INDEX IF NOT EXISTS "idx_group_nods_scheduled_publish" ON "group_nods" USING btree ("scheduled_publish_at") WHERE "status" = 'draft' AND "scheduled_publish_at" IS NOT NULL;
