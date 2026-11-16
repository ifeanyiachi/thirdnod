-- Nod creator redesign: shared enum and column schema.
-- Data backfill is in 0049 because PostgreSQL requires newly-added enum values
-- to be committed before they can be used in DML.

ALTER TYPE "public"."asset_type" ADD VALUE IF NOT EXISTS 'background';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type
    WHERE typnamespace = 'public'::regnamespace
      AND typname = 'paper_type'
  ) THEN
    CREATE TYPE "public"."paper_type" AS ENUM ('solid_color', 'texture');
  END IF;
END $$;

ALTER TABLE "public"."nod_swatches"
  ADD COLUMN IF NOT EXISTS "paper_type" "public"."paper_type";

ALTER TABLE "public"."nod_swatches"
  ADD COLUMN IF NOT EXISTS "color_hex" varchar(7);

CREATE INDEX IF NOT EXISTS "idx_nod_swatches_paper_type"
  ON "public"."nod_swatches" USING btree ("paper_type");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace
      AND conrelid = 'public.nod_swatches'::regclass
      AND conname = 'nod_swatches_color_hex_check'
  ) THEN
    ALTER TABLE "public"."nod_swatches"
      ADD CONSTRAINT "nod_swatches_color_hex_check"
      CHECK ("color_hex" IS NULL OR "color_hex" ~ '^#[0-9A-Fa-f]{6}$');
  END IF;
END $$;
