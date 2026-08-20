ALTER TABLE "award_programs" DROP COLUMN IF EXISTS "emoji";--> statement-breakpoint
ALTER TABLE "award_programs" DROP COLUMN IF EXISTS "icon_url";--> statement-breakpoint
ALTER TABLE "award_programs" ADD COLUMN "image_url" varchar(500);--> statement-breakpoint
ALTER TABLE "award_programs" ADD COLUMN "theme_color" varchar(7);--> statement-breakpoint
ALTER TABLE "award_programs" ADD COLUMN "value_id" uuid;--> statement-breakpoint
ALTER TABLE "award_programs" ADD CONSTRAINT "award_programs_value_id_workspace_values_id_fk" FOREIGN KEY ("value_id") REFERENCES "public"."workspace_values"("id") ON DELETE set null ON UPDATE no action;
