-- Nod creator Phase 7: admins choose which gifts the composer's Send row
-- suggests, by keywords in the message, occasion, or a seasonal date window.

CREATE TABLE IF NOT EXISTS "gift_suggestion_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(120) NOT NULL,
  "occasion" varchar(32),
  "keywords" text[] DEFAULT '{}'::text[] NOT NULL,
  "starts_on" date,
  "ends_on" date,
  "priority" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp DEFAULT now(),
  "updated_at" timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "gift_suggestion_rule_products" (
  "rule_id" uuid NOT NULL REFERENCES "gift_suggestion_rules"("id") ON DELETE CASCADE,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "position" integer DEFAULT 0 NOT NULL,
  CONSTRAINT "gift_suggestion_rule_products_pk" PRIMARY KEY ("rule_id", "product_id")
);

CREATE INDEX IF NOT EXISTS "idx_gift_suggestion_rule_products_product" ON "gift_suggestion_rule_products" ("product_id");
CREATE INDEX IF NOT EXISTS "idx_gift_suggestion_rules_active" ON "gift_suggestion_rules" ("is_active");
