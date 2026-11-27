-- Nod creator redesign: data backfill after 0048 enum values are committed.
-- This migration is intentionally idempotent.

-- Existing preview-image swatches are paper textures. Legacy CSS overlays and
-- the old None row remain nullable legacy rows and are not new paper choices.
UPDATE "public"."nod_swatches"
SET "paper_type" = 'texture'::"public"."paper_type"
WHERE "paper_type" IS NULL
  AND "preview_url" IS NOT NULL;

-- Uploaded, non-group-cover image assets become the new background role. Legacy
-- enum values are retained for old rows and group-cover rows.
UPDATE "public"."design_assets"
SET "type" = 'background'::"public"."asset_type"
WHERE "file_url" IS NOT NULL
  AND NOT COALESCE("metadata" @> '{"groupCover": true}'::jsonb, false)
  AND "type" <> 'solid_color'::"public"."asset_type";

-- A solid colour background is copied into a paper colour, preserving the
-- existing content metadata that creators have already selected.
INSERT INTO "public"."nod_swatches" (
  "name",
  "paper_type",
  "color_hex",
  "customization",
  "is_active",
  "display_order"
)
SELECT
  "name",
  'solid_color'::"public"."paper_type",
  "color_hex",
  '{}'::jsonb,
  "is_active",
  "display_order"
FROM "public"."design_assets"
WHERE "type" = 'solid_color'::"public"."asset_type"
  AND "color_hex" ~ '^#[0-9A-Fa-f]{6}$'
  AND NOT COALESCE("metadata" @> '{"groupCover": true}'::jsonb, false)
ON CONFLICT ("name") DO UPDATE
SET
  "paper_type" = EXCLUDED."paper_type",
  "color_hex" = EXCLUDED."color_hex",
  "preview_url" = NULL,
  "is_active" = EXCLUDED."is_active",
  "display_order" = EXCLUDED."display_order";

-- Preserve an explicitly selected texture paper. Otherwise resolve the old
-- solid background to its copied paper colour and remove only backgroundId.
UPDATE "public"."nods" AS n
SET "customization" = jsonb_set(
  n."customization" - 'backgroundId',
  '{swatchId}',
  to_jsonb(s.id::text),
  true
)
FROM "public"."design_assets" AS a
JOIN "public"."nod_swatches" AS s
  ON s."name" = a."name"
 AND s."paper_type" = 'solid_color'::"public"."paper_type"
WHERE a.id = CASE
    WHEN n."customization"->>'backgroundId' ~ '^[0-9a-fA-F-]{36}$'
      THEN (n."customization"->>'backgroundId')::uuid
    ELSE NULL
  END
  AND a."type" = 'solid_color'::"public"."asset_type"
  AND NOT COALESCE(a."metadata" @> '{"groupCover": true}'::jsonb, false)
  AND NOT EXISTS (
    SELECT 1
    FROM "public"."nod_swatches" AS existing_swatch
    WHERE existing_swatch.id = CASE
      WHEN n."customization"->>'swatchId' ~ '^[0-9a-fA-F-]{36}$'
        THEN (n."customization"->>'swatchId')::uuid
      ELSE NULL
    END
      AND existing_swatch."paper_type" = 'texture'::"public"."paper_type"
  );

-- Group locked themes use the same paper colour mapping when no paper was
-- already locked. Group-cover assets are never included in this conversion.
UPDATE "public"."group_nods" AS g
SET "locked_swatch_id" = s.id
FROM "public"."design_assets" AS a
JOIN "public"."nod_swatches" AS s
  ON s."name" = a."name"
 AND s."paper_type" = 'solid_color'::"public"."paper_type"
WHERE g."locked_background_id" = a.id
  AND g."locked_swatch_id" IS NULL
  AND a."type" = 'solid_color'::"public"."asset_type"
  AND NOT COALESCE(a."metadata" @> '{"groupCover": true}'::jsonb, false);

UPDATE "public"."group_nods" AS g
SET "locked_background_id" = NULL
FROM "public"."design_assets" AS a
WHERE g."locked_background_id" = a.id
  AND a."type" = 'solid_color'::"public"."asset_type"
  AND NOT COALESCE(a."metadata" @> '{"groupCover": true}'::jsonb, false);

-- Solid-colour background rows are legacy source rows after their references
-- have been migrated and must not appear as new background choices.
UPDATE "public"."design_assets"
SET "is_active" = false
WHERE "type" = 'solid_color'::"public"."asset_type"
  AND NOT COALESCE("metadata" @> '{"groupCover": true}'::jsonb, false)
  AND "is_active" IS DISTINCT FROM false;
