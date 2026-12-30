-- A sender can have us send a gift's password to its recipient. That message is a nod_deliveries row
-- of its own, told apart from the nod's own messages by the gift it is for.

ALTER TABLE "nod_deliveries" ADD COLUMN IF NOT EXISTS "gift_link_id" uuid REFERENCES "gift_links"("id") ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS "idx_nod_deliveries_gift_link" ON "nod_deliveries" ("gift_link_id") WHERE "gift_link_id" IS NOT NULL;
