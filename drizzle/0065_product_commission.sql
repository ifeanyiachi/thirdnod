-- What a vendor charges for a product, and the commission added to make its shop price.
-- "base_price" stays the price customers pay. These two are for the admin only.

ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "cost_price" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "commission_percent" numeric(5, 2) DEFAULT '0' NOT NULL;--> statement-breakpoint
-- Products so far have no commission, so their price is their cost. No price changes.
UPDATE "products" SET "cost_price" = "base_price"
WHERE "cost_price" IS NULL AND "product_type" IS DISTINCT FROM 'store_credit';
