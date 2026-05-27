-- Rename asset_type enum values: pattern→abstract, illustration→softwash
-- Step 1: Convert column to text so we can safely remap values
ALTER TABLE "design_assets" ALTER COLUMN "type" TYPE text;--> statement-breakpoint

-- Step 2: Drop the old enum
DROP TYPE "public"."asset_type";--> statement-breakpoint

-- Step 3: Create new enum with correct values
CREATE TYPE "public"."asset_type" AS ENUM('solid_color', 'texture', 'abstract', 'softwash');--> statement-breakpoint

-- Step 4: Remap old values before casting back
UPDATE "design_assets" SET "type" = 'abstract' WHERE "type" = 'pattern';--> statement-breakpoint
UPDATE "design_assets" SET "type" = 'softwash' WHERE "type" = 'illustration';--> statement-breakpoint

-- Step 5: Convert column back to the new enum type
ALTER TABLE "design_assets" ALTER COLUMN "type" TYPE "public"."asset_type" USING "type"::"public"."asset_type";--> statement-breakpoint

-- Create note_swatches table
CREATE TABLE IF NOT EXISTS "note_swatches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"preview_url" varchar(500),
	"customization" jsonb NOT NULL DEFAULT '{}',
	"is_active" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
