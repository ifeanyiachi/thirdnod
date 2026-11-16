-- Wishlist redo Phase 2: friends chip in toward a recipient's own ("custom") items, paid at Thirdnod checkout
-- and credited to the recipient's store credit wallet. No bank transfers.
-- wishlist_contributions: one row per checkout. payment_id is unique so a replayed payment webhook can't
-- record (or credit) the same payment twice. status: pending | completed | failed.
-- wishlist_items.amount_raised: running total of completed contributions, kept in the same transaction as the credit.
-- The UPDATE repairs positions duplicated by the old "next position" bug (it read min, not max): each wishlist's
-- items are renumbered 0..n in their current order. Re-running it is a no-op.

CREATE TABLE IF NOT EXISTS "wishlist_contributions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "wishlist_item_id" uuid NOT NULL REFERENCES "wishlist_items"("id") ON DELETE CASCADE,
  "contributor_user_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  "amount" numeric(12, 2) NOT NULL,
  "currency_code" varchar(3) DEFAULT 'NGN' NOT NULL,
  "payment_id" uuid REFERENCES "payments"("id") ON DELETE SET NULL,
  "status" varchar(20) DEFAULT 'pending' NOT NULL,
  "message" varchar(500),
  "created_at" timestamp DEFAULT now(),
  "completed_at" timestamp,
  CONSTRAINT "chk_wishlist_contributions_status" CHECK ("status" IN ('pending', 'completed', 'failed')),
  CONSTRAINT "chk_wishlist_contributions_amount" CHECK ("amount" > 0)
);
CREATE INDEX IF NOT EXISTS "idx_wishlist_contributions_item" ON "wishlist_contributions" USING btree ("wishlist_item_id");
CREATE INDEX IF NOT EXISTS "idx_wishlist_contributions_contributor" ON "wishlist_contributions" USING btree ("contributor_user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_wishlist_contributions_payment" ON "wishlist_contributions" USING btree ("payment_id");

ALTER TABLE "wishlist_items" ADD COLUMN IF NOT EXISTS "amount_raised" numeric(12, 2) DEFAULT '0' NOT NULL;

UPDATE "wishlist_items" AS wi
SET "display_order" = r.pos
FROM (
  SELECT "id", (row_number() OVER (
    PARTITION BY "wishlist_id" ORDER BY "display_order" NULLS LAST, "created_at", "id"
  ) - 1)::integer AS pos
  FROM "wishlist_items"
) AS r
WHERE wi."id" = r."id" AND wi."display_order" IS DISTINCT FROM r.pos;
