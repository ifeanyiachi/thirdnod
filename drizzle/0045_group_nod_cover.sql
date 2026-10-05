-- Group card redo Phase 2: a customizable cover so cards don't all look the same.
-- All four columns are nullable: a group with none set keeps its occasion palette.
-- Starter covers are CSS patterns stored as design_assets rows tagged
-- metadata.groupCover (kept out of the individual-card background picker);
-- metadata.pattern names the CSS pattern, metadata.accent its default colour and
-- metadata.occasions the occasions it's offered for by default. An image cover
-- can be added later as a groupCover row with a file_url, with no code change.

ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "cover_design_id" uuid;
--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "cover_accent" varchar(7);
--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "cover_font_id" uuid;
--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN IF NOT EXISTS "cover_photo_url" varchar(500);
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'group_nods_cover_design_id_design_assets_id_fk'
  ) THEN
    ALTER TABLE "group_nods"
      ADD CONSTRAINT "group_nods_cover_design_id_design_assets_id_fk"
      FOREIGN KEY ("cover_design_id") REFERENCES "design_assets" ("id") ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'group_nods_cover_font_id_fonts_id_fk'
  ) THEN
    ALTER TABLE "group_nods"
      ADD CONSTRAINT "group_nods_cover_font_id_fonts_id_fk"
      FOREIGN KEY ("cover_font_id") REFERENCES "fonts" ("id") ON DELETE SET NULL;
  END IF;
END $$;
--> statement-breakpoint

INSERT INTO "design_assets" ("name", "type", "metadata", "is_active", "display_order") VALUES
  ('Cover: Confetti', 'abstract', '{"groupCover": true, "pattern": "confetti", "accent": "#c2553a", "occasions": ["birthday", "congratulations", "work_anniversary"]}', true, 1001),
  ('Cover: Sunburst', 'abstract', '{"groupCover": true, "pattern": "sunburst", "accent": "#c98a2b", "occasions": ["congratulations", "work_anniversary", "birthday"]}', true, 1002),
  ('Cover: Polka', 'abstract', '{"groupCover": true, "pattern": "polka", "accent": "#d0607e", "occasions": ["birthday", "just_because"]}', true, 1003),
  ('Cover: Waves', 'abstract', '{"groupCover": true, "pattern": "waves", "accent": "#2f7f86", "occasions": ["farewell", "thank_you"]}', true, 1004),
  ('Cover: Stripes', 'abstract', '{"groupCover": true, "pattern": "stripes", "accent": "#3d6b4f", "occasions": ["thank_you", "congratulations", "custom"]}', true, 1005),
  ('Cover: Petals', 'abstract', '{"groupCover": true, "pattern": "petals", "accent": "#b5577d", "occasions": ["just_because", "thank_you", "farewell"]}', true, 1006),
  ('Cover: Arches', 'abstract', '{"groupCover": true, "pattern": "arches", "accent": "#d27a3a", "occasions": ["farewell", "custom", "just_because"]}', true, 1007),
  ('Cover: Grid', 'abstract', '{"groupCover": true, "pattern": "grid", "accent": "#5a4fa0", "occasions": ["work_anniversary", "custom"]}', true, 1008)
ON CONFLICT ("name") DO NOTHING;
