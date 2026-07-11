CREATE TYPE "public"."gift_link_status" AS ENUM('pending', 'claimed', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."product_type" AS ENUM('physical', 'digital', 'store_credit');--> statement-breakpoint
CREATE TYPE "public"."store_credit_tx_type" AS ENUM('purchase_self', 'gift_claimed', 'checkout_spend', 'refund', 'admin_adjustment', 'expired');--> statement-breakpoint
ALTER TYPE "public"."cart_item_type" ADD VALUE 'store_credit';--> statement-breakpoint
ALTER TYPE "public"."payment_provider" ADD VALUE 'store_credit';--> statement-breakpoint
CREATE TABLE "store_credit_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"wallet_id" uuid NOT NULL,
	"type" "store_credit_tx_type" NOT NULL,
	"amount" numeric(12, 2) NOT NULL,
	"balance_after" numeric(12, 2) NOT NULL,
	"reference_type" varchar(50),
	"reference_id" uuid,
	"description" varchar(500),
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "store_credit_wallets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"balance" numeric(12, 2) DEFAULT '0' NOT NULL,
	"currency_code" varchar(3) DEFAULT 'NGN' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_wallet_user" UNIQUE("user_id"),
	CONSTRAINT "chk_wallet_balance_non_negative" CHECK ("store_credit_wallets"."balance" >= 0)
);
--> statement-breakpoint
CREATE TABLE "gift_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" varchar(64) NOT NULL,
	"order_id" uuid NOT NULL,
	"status" "gift_link_status" DEFAULT 'pending' NOT NULL,
	"claim_password_hash" varchar(255),
	"created_by_user_id" uuid NOT NULL,
	"claimed_by_user_id" uuid,
	"claimed_at" timestamp,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "gift_links_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "ai_agent_settings" (
	"id" varchar(50) PRIMARY KEY DEFAULT 'default' NOT NULL,
	"openrouter_api_key" text,
	"model_slot_a" varchar(200),
	"model_slot_b" varchar(200),
	"active_model_slot" varchar(1) DEFAULT 'a' NOT NULL,
	"system_instructions" text,
	"greeting_message" text,
	"temperature" real DEFAULT 0.7,
	"max_tokens" integer DEFAULT 1024,
	"allow_add_gifts_from_chat" boolean DEFAULT true,
	"chat_icon_url" varchar(500),
	"visibility" jsonb DEFAULT '{}'::jsonb,
	"session_message_limit" integer,
	"user_message_limit" integer,
	"user_limit_period" varchar(20),
	"user_limit_expires_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "ai_agent_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"message_count" integer DEFAULT 0 NOT NULL,
	"period_start" timestamp DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "products" ALTER COLUMN "vendor_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "theme_locked" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "locked_background_id" uuid;--> statement-breakpoint
ALTER TABLE "group_nods" ADD COLUMN "locked_swatch_id" uuid;--> statement-breakpoint
ALTER TABLE "product_categories" ADD COLUMN "is_system_category" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "product_type" "product_type" DEFAULT 'physical';--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "is_custom_amount" boolean DEFAULT false;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "custom_amount_max" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "cart_items" ADD COLUMN "store_credit_amount" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "store_credit_amount" numeric(10, 2);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "store_credit_applied" numeric(12, 2) DEFAULT '0';--> statement-breakpoint
ALTER TABLE "store_credit_transactions" ADD CONSTRAINT "store_credit_transactions_wallet_id_store_credit_wallets_id_fk" FOREIGN KEY ("wallet_id") REFERENCES "public"."store_credit_wallets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_credit_wallets" ADD CONSTRAINT "store_credit_wallets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_links" ADD CONSTRAINT "gift_links_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_links" ADD CONSTRAINT "gift_links_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_links" ADD CONSTRAINT "gift_links_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_agent_usage" ADD CONSTRAINT "ai_agent_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_credit_tx_wallet" ON "store_credit_transactions" USING btree ("wallet_id");--> statement-breakpoint
CREATE INDEX "idx_credit_tx_type" ON "store_credit_transactions" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_credit_tx_reference" ON "store_credit_transactions" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "idx_credit_tx_expires" ON "store_credit_transactions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_credit_tx_created" ON "store_credit_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_wallets_user" ON "store_credit_wallets" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_gift_links_token" ON "gift_links" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_gift_links_order" ON "gift_links" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_gift_links_status" ON "gift_links" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_gift_links_created_by" ON "gift_links" USING btree ("created_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_gift_links_claimed_by" ON "gift_links" USING btree ("claimed_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_gift_links_expires" ON "gift_links" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_agent_usage_user_idx" ON "ai_agent_usage" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "group_nods" ADD CONSTRAINT "group_nods_locked_background_id_design_assets_id_fk" FOREIGN KEY ("locked_background_id") REFERENCES "public"."design_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nods" ADD CONSTRAINT "group_nods_locked_swatch_id_nod_swatches_id_fk" FOREIGN KEY ("locked_swatch_id") REFERENCES "public"."nod_swatches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "uq_category_name" UNIQUE("name");--> statement-breakpoint
ALTER TABLE "design_assets" ADD CONSTRAINT "uq_design_asset_name" UNIQUE("name");--> statement-breakpoint
ALTER TABLE "fonts" ADD CONSTRAINT "uq_font_name" UNIQUE("name");--> statement-breakpoint
ALTER TABLE "nod_swatches" ADD CONSTRAINT "uq_nod_swatch_name" UNIQUE("name");