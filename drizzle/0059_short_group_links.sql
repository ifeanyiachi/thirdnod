-- Short links for group nods, and a delivery address that locks once it's saved.
-- public_code and recipient_code are made when a card is sent; invite_code when someone is invited.
-- Rows from before this have none and keep their long links.

ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "public_code" varchar(16);
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "recipient_code" varchar(16);
ALTER TABLE "group_nod_contributors" ADD COLUMN IF NOT EXISTS "invite_code" varchar(16);
ALTER TABLE "nod_recipients" ADD COLUMN IF NOT EXISTS "address_change_allowed" boolean DEFAULT false NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS "uq_group_nods_public_code" ON "group_nods" USING btree ("public_code");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_group_nods_recipient_code" ON "group_nods" USING btree ("recipient_code");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_group_contributors_invite_code" ON "group_nod_contributors" USING btree ("invite_code");
