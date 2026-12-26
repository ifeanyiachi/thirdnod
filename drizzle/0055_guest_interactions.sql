-- Anyone can react to and comment on a public nod or group nod without an account.
-- guest_key is the sha256 of a random key the visitor's browser keeps (as in 0047), so a guest
-- can take back their own reaction or comment. guest_name is what they chose to sign with.

ALTER TABLE "nod_responses" ADD COLUMN IF NOT EXISTS "guest_key" varchar(64);
ALTER TABLE "nod_responses" ADD COLUMN IF NOT EXISTS "guest_name" varchar(80);
ALTER TABLE "group_nod_responses" ADD COLUMN IF NOT EXISTS "guest_key" varchar(64);
ALTER TABLE "group_nod_responses" ADD COLUMN IF NOT EXISTS "guest_name" varchar(80);
ALTER TABLE "group_nod_reactions" ADD COLUMN IF NOT EXISTS "guest_key" varchar(64);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_group_nod_reactions_guest" ON "group_nod_reactions" USING btree ("group_nod_id", "guest_key", "emoji") WHERE "guest_key" IS NOT NULL;
