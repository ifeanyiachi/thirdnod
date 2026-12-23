-- Delivery price by state: a zone may name the states it covers. NULL means it covers
-- the rest of its countries. Without this, two zones for one country (Lagos and Rest of
-- Nigeria) were indistinguishable and every address got whichever came first.
ALTER TABLE "shipping_zones" ADD COLUMN IF NOT EXISTS "states" text[];

UPDATE "shipping_zones" SET "states" = ARRAY['Lagos']
WHERE "name" = 'Lagos' AND "states" IS NULL
  AND EXISTS (
    SELECT 1 FROM "shipping_zone_countries" c
    WHERE c."zone_id" = "shipping_zones"."id" AND c."country_code" = 'NG'
  );
