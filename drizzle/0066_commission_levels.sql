-- Commission can be set on a vendor, a category or a product. Empty means none is set there.
-- "base_price" stays the price customers pay, with whichever commission applies already added.

ALTER TABLE "vendors" ADD COLUMN IF NOT EXISTS "commission_percent" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "product_categories" ADD COLUMN IF NOT EXISTS "commission_percent" numeric(5, 2);--> statement-breakpoint
-- 0065 gave every product 0. From here 0 means "no commission, whatever the vendor's is", so clear those once.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'products' AND column_name = 'commission_percent' AND is_nullable = 'NO'
  ) THEN
    ALTER TABLE "products" ALTER COLUMN "commission_percent" DROP NOT NULL, ALTER COLUMN "commission_percent" DROP DEFAULT;
    UPDATE "products" SET "commission_percent" = NULL WHERE "commission_percent" = 0;
  END IF;
END $$;
