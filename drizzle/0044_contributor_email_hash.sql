-- Group card redo Phase 0 (B6): contributor_email is AES-GCM encrypted with a
-- random IV, so it can't be compared in SQL. Store a deterministic keyed hash
-- (HMAC-SHA256 of the trimmed, lower-cased email) alongside it for lookups.
-- Backfill existing rows with scripts/backfill-contributor-email-hash.ts.

ALTER TABLE "group_nod_contributors" ADD COLUMN IF NOT EXISTS "contributor_email_hash" varchar(64);
CREATE INDEX IF NOT EXISTS "idx_group_contributors_email_hash" ON "group_nod_contributors" USING btree ("group_nod_id", "contributor_email_hash");
