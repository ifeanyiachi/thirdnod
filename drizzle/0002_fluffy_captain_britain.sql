CREATE TYPE "public"."gift_mode" AS ENUM('none', 'individual', 'collective');--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "gift_product_id" uuid;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "chip_in_amount" integer;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "is_late" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD COLUMN "nudge_sent_at" timestamp;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "gift_mode" "gift_mode" DEFAULT 'none';--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "collective_gift_id" uuid;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "collective_gift_target" integer;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "auto_nudge_enabled" boolean DEFAULT true;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "last_manual_nudge_at" timestamp;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD CONSTRAINT "group_nod_contributors_gift_product_id_products_id_fk" FOREIGN KEY ("gift_product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nods" ADD CONSTRAINT "group_nods_collective_gift_id_products_id_fk" FOREIGN KEY ("collective_gift_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;