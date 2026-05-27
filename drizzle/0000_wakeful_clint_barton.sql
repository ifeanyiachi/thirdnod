CREATE TYPE "public"."admin_role" AS ENUM('super_admin', 'admin', 'support_agent');--> statement-breakpoint
CREATE TYPE "public"."asset_type" AS ENUM('solid_color', 'pattern', 'illustration', 'texture');--> statement-breakpoint
CREATE TYPE "public"."cart_item_type" AS ENUM('gift_card', 'shop_product', 'physical_note');--> statement-breakpoint
CREATE TYPE "public"."claim_method" AS ENUM('email_match', 'signup_claim', 'claim_code');--> statement-breakpoint
CREATE TYPE "public"."delivery_channel" AS ENUM('email', 'whatsapp', 'sms', 'social_media');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('pending', 'sent', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed_amount');--> statement-breakpoint
CREATE TYPE "public"."flag_reason" AS ENUM('inappropriate', 'harassment', 'spam', 'other');--> statement-breakpoint
CREATE TYPE "public"."flag_status" AS ENUM('pending', 'dismissed', 'action_taken');--> statement-breakpoint
CREATE TYPE "public"."gift_card_tx_status" AS ENUM('pending', 'completed', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."moderation_action" AS ENUM('dismiss', 'hide', 'delete', 'warn_sender', 'suspend_sender');--> statement-breakpoint
CREATE TYPE "public"."note_status" AS ENUM('draft', 'scheduled', 'pending_checkout', 'published', 'hidden', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."note_type" AS ENUM('individual', 'group');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('note_received', 'reaction', 'response', 'group_invite', 'group_published', 'schedule_sent', 'delivery_update', 'gift_delivered', 'win_reaction');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."payment_provider" AS ENUM('paystack', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'completed', 'failed', 'refunded', 'partially_refunded');--> statement-breakpoint
CREATE TYPE "public"."physical_delivery_status" AS ENUM('ordered', 'in_production', 'shipped', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."physical_delivery_type" AS ENUM('printed', 'handwritten');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('draft', 'active', 'out_of_stock', 'archived');--> statement-breakpoint
CREATE TYPE "public"."stock_change_reason" AS ENUM('new_shipment', 'sale', 'damaged', 'correction', 'return');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'suspended', 'banned');--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "public"."win_visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "public"."workspace_invite_status" AS ENUM('pending', 'accepted', 'declined', 'expired');--> statement-breakpoint
CREATE TYPE "public"."workspace_role" AS ENUM('workspace_admin', 'manager', 'member');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" varchar(50) NOT NULL,
	"provider_account_id" varchar(255) NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "email_verification_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "email_verification_tokens_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "password_reset_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "password_reset_tokens_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" varchar(500) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"ip_address" varchar(45),
	"user_agent" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255),
	"full_name" varchar(255) NOT NULL,
	"display_name" varchar(100) NOT NULL,
	"bio" text,
	"profile_photo_url" varchar(500),
	"username" varchar(50) NOT NULL,
	"status" "user_status" DEFAULT 'active',
	"admin_role" "admin_role",
	"email_verified" boolean DEFAULT false,
	"email_verified_at" timestamp,
	"last_active_at" timestamp,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "workspace_budget_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"month" integer NOT NULL,
	"year" integer NOT NULL,
	"amount_used" numeric(10, 2) DEFAULT '0' NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_budget_usage" UNIQUE("workspace_id","user_id","month","year")
);
--> statement-breakpoint
CREATE TABLE "workspace_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"invited_by_user_id" uuid NOT NULL,
	"email" varchar(255) NOT NULL,
	"role" "workspace_role" DEFAULT 'member',
	"status" "workspace_invite_status" DEFAULT 'pending',
	"token" varchar(255) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "workspace_invitations_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "workspace_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "workspace_role" DEFAULT 'member',
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_workspace_member" UNIQUE("workspace_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"owner_id" uuid NOT NULL,
	"logo_url" varchar(500),
	"description" text,
	"monthly_budget" numeric(10, 2),
	"currency_code" varchar(3) DEFAULT 'NGN',
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "workspaces_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "note_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid,
	"group_note_id" uuid,
	"channel" "delivery_channel" NOT NULL,
	"status" "delivery_status" DEFAULT 'pending',
	"delivered_at" timestamp,
	"error_message" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "delivery_note_or_group_required" CHECK ("note_deliveries"."note_id" IS NOT NULL OR "note_deliveries"."group_note_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "note_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"user_id" uuid,
	"emoji" varchar(10) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_note_reactions" UNIQUE("note_id","user_id","emoji")
);
--> statement-breakpoint
CREATE TABLE "note_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid,
	"group_note_id" uuid,
	"recipient_name" varchar(255) NOT NULL,
	"email" varchar(255),
	"phone_number" varchar(50),
	"instagram_handle" varchar(100),
	"twitter_handle" varchar(100),
	"facebook_profile" varchar(255),
	"delivery_address" jsonb,
	"send_physical_copy" boolean DEFAULT false,
	"physical_type" "physical_delivery_type",
	"claimed_by_user_id" uuid,
	"claim_code" varchar(20),
	"claimed_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "note_recipients_claim_code_unique" UNIQUE("claim_code"),
	CONSTRAINT "note_or_group_note_required" CHECK ("note_recipients"."note_id" IS NOT NULL OR "note_recipients"."group_note_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "note_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"user_id" uuid,
	"response_body" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "note_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid,
	"group_note_id" uuid,
	"tag" varchar(50) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "tag_note_or_group_required" CHECK ("note_tags"."note_id" IS NOT NULL OR "note_tags"."group_note_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sender_id" uuid NOT NULL,
	"group_note_id" uuid,
	"workspace_id" uuid,
	"status" "note_status" DEFAULT 'draft',
	"note_type" "note_type" DEFAULT 'individual',
	"message_body" text NOT NULL,
	"summary" varchar(150),
	"audio_url" varchar(500),
	"audio_duration_secs" integer,
	"customization" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_cover_card" boolean DEFAULT false,
	"scheduled_at" timestamp,
	"published_at" timestamp,
	"hidden_from_wall" boolean DEFAULT false,
	"featured_on_wall" boolean DEFAULT false,
	"search_vector" "tsvector",
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "pinned_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"note_id" uuid NOT NULL,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_pinned_notes" UNIQUE("user_id","note_id")
);
--> statement-breakpoint
CREATE TABLE "group_note_contributors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_note_id" uuid NOT NULL,
	"user_id" uuid,
	"contributor_name" varchar(255) NOT NULL,
	"contributor_email" varchar(255),
	"note_id" uuid,
	"photo_url" varchar(500),
	"is_approved" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "group_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"workspace_id" uuid,
	"title" varchar(255),
	"status" "note_status" DEFAULT 'draft',
	"is_open" boolean DEFAULT true,
	"invite_code" varchar(20) NOT NULL,
	"submission_deadline" timestamp,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "group_notes_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "user_profile_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"profile_visibility" "visibility" DEFAULT 'public',
	"received_notes_visibility" "visibility" DEFAULT 'public',
	"sent_notes_visibility" "visibility" DEFAULT 'public',
	"wins_visibility" "visibility" DEFAULT 'public',
	"send_me_note_enabled" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "user_profile_settings_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "win_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"win_id" uuid NOT NULL,
	"user_id" uuid,
	"emoji" varchar(10) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_win_reactions" UNIQUE("win_id","user_id","emoji")
);
--> statement-breakpoint
CREATE TABLE "win_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"win_id" uuid NOT NULL,
	"tag" varchar(50) NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "wins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"image_url" varchar(500),
	"visibility" "win_visibility" DEFAULT 'public',
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "gift_card_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"external_product_id" varchar(255) NOT NULL,
	"name" varchar(255) NOT NULL,
	"display_name" varchar(255),
	"description" text,
	"display_description" text,
	"image_url" varchar(500),
	"category" varchar(100),
	"country_code" varchar(3) NOT NULL,
	"currency_code" varchar(3) NOT NULL,
	"min_value" numeric(10, 2),
	"max_value" numeric(10, 2),
	"fixed_values" jsonb,
	"is_visible" boolean DEFAULT true,
	"is_featured" boolean DEFAULT false,
	"display_order" integer DEFAULT 0,
	"last_synced_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_provider_product" UNIQUE("provider_id","external_product_id")
);
--> statement-breakpoint
CREATE TABLE "gift_card_provider_countries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider_id" uuid NOT NULL,
	"country_code" varchar(3) NOT NULL,
	"currency_code" varchar(3) NOT NULL,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_provider_country" UNIQUE("provider_id","country_code")
);
--> statement-breakpoint
CREATE TABLE "gift_card_providers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"api_base_url" varchar(500),
	"api_key_encrypted" text,
	"status" varchar(20) DEFAULT 'active',
	"last_health_check" timestamp,
	"total_transactions" integer DEFAULT 0,
	"notes" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "gift_card_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"buyer_id" uuid NOT NULL,
	"recipient_email" varchar(255),
	"note_id" uuid,
	"group_note_id" uuid,
	"order_id" uuid,
	"gift_card_product_id" uuid NOT NULL,
	"provider_id" uuid NOT NULL,
	"external_tx_id" varchar(255),
	"value" numeric(10, 2) NOT NULL,
	"currency_code" varchar(3) NOT NULL,
	"commission_amount" numeric(10, 2),
	"commission_rate" numeric(5, 4),
	"status" "gift_card_tx_status" DEFAULT 'pending',
	"error_message" text,
	"delivered_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "inventory_stock_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"variant_id" uuid,
	"quantity_change" integer NOT NULL,
	"quantity_after" integer NOT NULL,
	"reason" "stock_change_reason" NOT NULL,
	"reference_id" varchar(255),
	"admin_id" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "product_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"description" text,
	"image_url" varchar(500),
	"parent_id" uuid,
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "product_category_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_product_category" UNIQUE("product_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"image_url" varchar(500) NOT NULL,
	"alt_text" varchar(255),
	"is_primary" boolean DEFAULT false,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "product_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"sku" varchar(100),
	"price_adjustment" numeric(10, 2) DEFAULT '0',
	"stock_quantity" integer DEFAULT 0,
	"weight_grams" integer,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "product_variants_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"slug" varchar(255) NOT NULL,
	"sku" varchar(100),
	"vendor_id" uuid,
	"base_price" numeric(10, 2) NOT NULL,
	"sale_price" numeric(10, 2),
	"currency_code" varchar(3) DEFAULT 'NGN' NOT NULL,
	"weight_grams" integer,
	"width_cm" numeric(6, 2),
	"height_cm" numeric(6, 2),
	"depth_cm" numeric(6, 2),
	"status" "product_status" DEFAULT 'draft',
	"stock_quantity" integer DEFAULT 0,
	"low_stock_threshold" integer DEFAULT 10,
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"country_availability" jsonb DEFAULT '[]'::jsonb,
	"is_featured" boolean DEFAULT false,
	"display_order" integer DEFAULT 0,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "products_slug_unique" UNIQUE("slug"),
	CONSTRAINT "products_sku_unique" UNIQUE("sku")
);
--> statement-breakpoint
CREATE TABLE "vendors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"contact_name" varchar(255),
	"contact_email" varchar(255),
	"contact_phone" varchar(50),
	"address" jsonb,
	"notes" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "cart_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cart_id" uuid NOT NULL,
	"item_type" "cart_item_type" NOT NULL,
	"product_id" uuid,
	"variant_id" uuid,
	"gift_card_product_id" uuid,
	"gift_card_value" numeric(10, 2),
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "carts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"note_id" uuid,
	"group_note_id" uuid,
	"discount_code_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"item_type" "cart_item_type" NOT NULL,
	"product_id" uuid,
	"variant_id" uuid,
	"gift_card_product_id" uuid,
	"gift_card_value" numeric(10, 2),
	"quantity" integer NOT NULL,
	"unit_price" numeric(10, 2) NOT NULL,
	"total_price" numeric(10, 2) NOT NULL,
	"fulfillment_status" "order_status" DEFAULT 'pending',
	"tracking_number" varchar(255),
	"carrier" varchar(100),
	"shipped_at" timestamp,
	"delivered_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"note_id" uuid,
	"group_note_id" uuid,
	"workspace_id" uuid,
	"order_number" varchar(20) NOT NULL,
	"subtotal" numeric(10, 2) NOT NULL,
	"shipping_cost" numeric(10, 2) DEFAULT '0',
	"discount_amount" numeric(10, 2) DEFAULT '0',
	"total" numeric(10, 2) NOT NULL,
	"currency_code" varchar(3) NOT NULL,
	"discount_code_id" uuid,
	"shipping_address" jsonb,
	"status" "order_status" DEFAULT 'pending',
	"payment_status" "payment_status" DEFAULT 'pending',
	"notes_internal" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "orders_order_number_unique" UNIQUE("order_number")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" "payment_provider" NOT NULL,
	"external_payment_id" varchar(255),
	"amount" numeric(10, 2) NOT NULL,
	"currency_code" varchar(3) NOT NULL,
	"status" "payment_status" DEFAULT 'pending',
	"provider_response" jsonb,
	"refund_amount" numeric(10, 2),
	"refund_reason" text,
	"paid_at" timestamp,
	"refunded_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "shipping_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"zone_id" uuid NOT NULL,
	"name" varchar(100) NOT NULL,
	"min_weight_grams" integer DEFAULT 0,
	"max_weight_grams" integer,
	"price" numeric(10, 2) NOT NULL,
	"currency_code" varchar(3) DEFAULT 'NGN' NOT NULL,
	"estimated_days_min" integer,
	"estimated_days_max" integer,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "shipping_zone_countries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"zone_id" uuid NOT NULL,
	"country_code" varchar(3) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_zone_country" UNIQUE("zone_id","country_code")
);
--> statement-breakpoint
CREATE TABLE "shipping_zones" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "discount_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(50) NOT NULL,
	"description" varchar(255),
	"discount_type" "discount_type" NOT NULL,
	"discount_value" numeric(10, 2) NOT NULL,
	"min_order_amount" numeric(10, 2),
	"max_discount_amount" numeric(10, 2),
	"usage_limit_total" integer,
	"usage_limit_per_user" integer DEFAULT 1,
	"usage_count" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"starts_at" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "discount_codes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "discount_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"discount_code_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"order_id" uuid,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_discount_usage_order" UNIQUE("discount_code_id","order_id")
);
--> statement-breakpoint
CREATE TABLE "delivery_partners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"contact_email" varchar(255),
	"contact_phone" varchar(50),
	"api_base_url" varchar(500),
	"api_key_encrypted" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "delivery_status_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"physical_delivery_order_id" uuid NOT NULL,
	"status" "physical_delivery_status" NOT NULL,
	"note" text,
	"changed_by_user_id" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "physical_delivery_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"note_id" uuid,
	"group_note_id" uuid,
	"delivery_partner_id" uuid,
	"status" "physical_delivery_status" DEFAULT 'ordered',
	"recipient_name" varchar(255) NOT NULL,
	"delivery_address" jsonb NOT NULL,
	"tracking_number" varchar(255),
	"estimated_delivery_date" timestamp,
	"actual_delivery_date" timestamp,
	"admin_notes" text,
	"assigned_to_user_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "design_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" "asset_type" NOT NULL,
	"file_url" varchar(500) NOT NULL,
	"thumbnail_url" varchar(500),
	"color_hex" varchar(7),
	"metadata" jsonb DEFAULT '{}'::jsonb,
	"is_active" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "fonts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(100) NOT NULL,
	"family_name" varchar(100) NOT NULL,
	"file_url" varchar(500) NOT NULL,
	"preview_url" varchar(500),
	"category" varchar(50),
	"is_active" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "note_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"occasion" varchar(100),
	"thumbnail_url" varchar(500),
	"customization" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"message_starter" text,
	"is_active" boolean DEFAULT true,
	"is_featured" boolean DEFAULT false,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "notification_preferences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"event_type" "notification_type" NOT NULL,
	"in_app_enabled" boolean DEFAULT true,
	"email_enabled" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "notification_type" NOT NULL,
	"title" varchar(255) NOT NULL,
	"body" text,
	"data" jsonb DEFAULT '{}'::jsonb,
	"is_read" boolean DEFAULT false,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "content_filter_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"filter_type" varchar(50) NOT NULL,
	"flagged" varchar(20) NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "flag_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_id" uuid NOT NULL,
	"reported_by_user_id" uuid,
	"reason" "flag_reason" NOT NULL,
	"description" text,
	"status" "flag_status" DEFAULT 'pending',
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp,
	"action_taken" "moderation_action",
	"action_note" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "admin_action_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"action" varchar(100) NOT NULL,
	"target_type" varchar(50) NOT NULL,
	"target_id" uuid,
	"details" jsonb DEFAULT '{}'::jsonb,
	"ip_address" varchar(45),
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "admin_internal_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" uuid NOT NULL,
	"target_type" varchar(50) NOT NULL,
	"target_id" uuid NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "email_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(100) NOT NULL,
	"name" varchar(255) NOT NULL,
	"subject" varchar(255) NOT NULL,
	"html_body" text NOT NULL,
	"text_body" text,
	"variables" jsonb DEFAULT '[]'::jsonb,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "email_templates_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "feature_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(100) NOT NULL,
	"enabled" boolean DEFAULT false,
	"description" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "feature_flags_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "platform_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" varchar(100) NOT NULL,
	"value" jsonb NOT NULL,
	"description" varchar(500),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "platform_settings_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "social_media_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"platform" varchar(50) NOT NULL,
	"platform_user_id" varchar(255),
	"access_token_encrypted" text,
	"refresh_token_encrypted" text,
	"token_expires_at" timestamp,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "analytics_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"event_type" varchar(100) NOT NULL,
	"event_data" jsonb DEFAULT '{}'::jsonb,
	"ip_address" varchar(45),
	"user_agent" text,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "search_query_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"query" text NOT NULL,
	"result_count" integer,
	"ip_address" varchar(45),
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_budget_usage" ADD CONSTRAINT "workspace_budget_usage_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_budget_usage" ADD CONSTRAINT "workspace_budget_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_deliveries" ADD CONSTRAINT "note_deliveries_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_deliveries" ADD CONSTRAINT "note_deliveries_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_reactions" ADD CONSTRAINT "note_reactions_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_reactions" ADD CONSTRAINT "note_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_recipients" ADD CONSTRAINT "note_recipients_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_recipients" ADD CONSTRAINT "note_recipients_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_recipients" ADD CONSTRAINT "note_recipients_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_responses" ADD CONSTRAINT "note_responses_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_responses" ADD CONSTRAINT "note_responses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_tags" ADD CONSTRAINT "note_tags_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "note_tags" ADD CONSTRAINT "note_tags_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_notes" ADD CONSTRAINT "pinned_notes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_notes" ADD CONSTRAINT "pinned_notes_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_note_contributors" ADD CONSTRAINT "group_note_contributors_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_note_contributors" ADD CONSTRAINT "group_note_contributors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_notes" ADD CONSTRAINT "group_notes_organizer_id_users_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_notes" ADD CONSTRAINT "group_notes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile_settings" ADD CONSTRAINT "user_profile_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "win_reactions" ADD CONSTRAINT "win_reactions_win_id_wins_id_fk" FOREIGN KEY ("win_id") REFERENCES "public"."wins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "win_reactions" ADD CONSTRAINT "win_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "win_tags" ADD CONSTRAINT "win_tags_win_id_wins_id_fk" FOREIGN KEY ("win_id") REFERENCES "public"."wins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wins" ADD CONSTRAINT "wins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_products" ADD CONSTRAINT "gift_card_products_provider_id_gift_card_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gift_card_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_provider_countries" ADD CONSTRAINT "gift_card_provider_countries_provider_id_gift_card_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gift_card_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_gift_card_product_id_gift_card_products_id_fk" FOREIGN KEY ("gift_card_product_id") REFERENCES "public"."gift_card_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_provider_id_gift_card_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gift_card_providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_history" ADD CONSTRAINT "inventory_stock_history_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_history" ADD CONSTRAINT "inventory_stock_history_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_history" ADD CONSTRAINT "inventory_stock_history_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_category_assignments" ADD CONSTRAINT "product_category_assignments_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_category_assignments" ADD CONSTRAINT "product_category_assignments_category_id_product_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."product_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_gift_card_product_id_gift_card_products_id_fk" FOREIGN KEY ("gift_card_product_id") REFERENCES "public"."gift_card_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_gift_card_product_id_gift_card_products_id_fk" FOREIGN KEY ("gift_card_product_id") REFERENCES "public"."gift_card_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_rates" ADD CONSTRAINT "shipping_rates_zone_id_shipping_zones_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."shipping_zones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_zone_countries" ADD CONSTRAINT "shipping_zone_countries_zone_id_shipping_zones_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."shipping_zones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_usage" ADD CONSTRAINT "discount_usage_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_usage" ADD CONSTRAINT "discount_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_status_history" ADD CONSTRAINT "delivery_status_history_physical_delivery_order_id_physical_delivery_orders_id_fk" FOREIGN KEY ("physical_delivery_order_id") REFERENCES "public"."physical_delivery_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_status_history" ADD CONSTRAINT "delivery_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_group_note_id_group_notes_id_fk" FOREIGN KEY ("group_note_id") REFERENCES "public"."group_notes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_delivery_partner_id_delivery_partners_id_fk" FOREIGN KEY ("delivery_partner_id") REFERENCES "public"."delivery_partners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_assigned_to_user_id_users_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_filter_results" ADD CONSTRAINT "content_filter_results_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_reports" ADD CONSTRAINT "flag_reports_note_id_notes_id_fk" FOREIGN KEY ("note_id") REFERENCES "public"."notes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_reports" ADD CONSTRAINT "flag_reports_reported_by_user_id_users_id_fk" FOREIGN KEY ("reported_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_reports" ADD CONSTRAINT "flag_reports_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_action_logs" ADD CONSTRAINT "admin_action_logs_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_internal_notes" ADD CONSTRAINT "admin_internal_notes_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_media_connections" ADD CONSTRAINT "social_media_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_query_logs" ADD CONSTRAINT "search_query_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_accounts_user_id" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_accounts_provider" ON "accounts" USING btree ("provider","provider_account_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_token" ON "sessions" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires_at" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_users_username" ON "users" USING btree ("username");--> statement-breakpoint
CREATE INDEX "idx_users_status" ON "users" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_users_admin_role" ON "users" USING btree ("admin_role");--> statement-breakpoint
CREATE INDEX "idx_users_created_at" ON "users" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_budget_usage_workspace" ON "workspace_budget_usage" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_budget_usage_user" ON "workspace_budget_usage" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_workspace" ON "workspace_invitations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_email" ON "workspace_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_token" ON "workspace_invitations" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_status" ON "workspace_invitations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_workspace" ON "workspace_members" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_user" ON "workspace_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_workspaces_owner" ON "workspaces" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "idx_workspaces_slug" ON "workspaces" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_note_deliveries_note_id" ON "note_deliveries" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_note_deliveries_group_note_id" ON "note_deliveries" USING btree ("group_note_id");--> statement-breakpoint
CREATE INDEX "idx_note_deliveries_channel" ON "note_deliveries" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "idx_note_deliveries_status" ON "note_deliveries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_note_reactions_note_id" ON "note_reactions" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_note_reactions_user_id" ON "note_reactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_note_recipients_note_id" ON "note_recipients" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_note_recipients_group_note_id" ON "note_recipients" USING btree ("group_note_id");--> statement-breakpoint
CREATE INDEX "idx_note_recipients_email" ON "note_recipients" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_note_recipients_claimed_by" ON "note_recipients" USING btree ("claimed_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_note_recipients_claim_code" ON "note_recipients" USING btree ("claim_code");--> statement-breakpoint
CREATE INDEX "idx_note_responses_note_id" ON "note_responses" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_note_responses_user_id" ON "note_responses" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_note_tags_note_id" ON "note_tags" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_note_tags_group_note_id" ON "note_tags" USING btree ("group_note_id");--> statement-breakpoint
CREATE INDEX "idx_note_tags_tag" ON "note_tags" USING btree ("tag");--> statement-breakpoint
CREATE INDEX "idx_notes_sender_id" ON "notes" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "idx_notes_group_note_id" ON "notes" USING btree ("group_note_id");--> statement-breakpoint
CREATE INDEX "idx_notes_workspace_id" ON "notes" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_notes_status" ON "notes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_notes_note_type" ON "notes" USING btree ("note_type");--> statement-breakpoint
CREATE INDEX "idx_notes_published_at" ON "notes" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "idx_notes_featured_on_wall" ON "notes" USING btree ("featured_on_wall");--> statement-breakpoint
CREATE INDEX "idx_notes_hidden_from_wall" ON "notes" USING btree ("hidden_from_wall");--> statement-breakpoint
CREATE INDEX "idx_group_contributors_group_id" ON "group_note_contributors" USING btree ("group_note_id");--> statement-breakpoint
CREATE INDEX "idx_group_contributors_user_id" ON "group_note_contributors" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_group_contributors_note_id" ON "group_note_contributors" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_group_notes_organizer_id" ON "group_notes" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "idx_group_notes_workspace_id" ON "group_notes" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_group_notes_invite_code" ON "group_notes" USING btree ("invite_code");--> statement-breakpoint
CREATE INDEX "idx_group_notes_status" ON "group_notes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_win_tags_win_id" ON "win_tags" USING btree ("win_id");--> statement-breakpoint
CREATE INDEX "idx_wins_user_id" ON "wins" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_wins_visibility" ON "wins" USING btree ("visibility");--> statement-breakpoint
CREATE INDEX "idx_wins_created_at" ON "wins" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_gift_products_provider" ON "gift_card_products" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_gift_products_country" ON "gift_card_products" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "idx_gift_products_category" ON "gift_card_products" USING btree ("category");--> statement-breakpoint
CREATE INDEX "idx_gift_products_visible" ON "gift_card_products" USING btree ("is_visible");--> statement-breakpoint
CREATE INDEX "idx_gift_products_featured" ON "gift_card_products" USING btree ("is_featured");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_buyer" ON "gift_card_transactions" USING btree ("buyer_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_note" ON "gift_card_transactions" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_order" ON "gift_card_transactions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_provider" ON "gift_card_transactions" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_status" ON "gift_card_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_created" ON "gift_card_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_stock_history_product" ON "inventory_stock_history" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_stock_history_variant" ON "inventory_stock_history" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_stock_history_created" ON "inventory_stock_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_categories_parent" ON "product_categories" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_categories_active" ON "product_categories" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_product_images_product" ON "product_images" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_variants_product" ON "product_variants" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_variants_sku" ON "product_variants" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "idx_products_slug" ON "products" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_products_sku" ON "products" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "idx_products_vendor" ON "products" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_products_status" ON "products" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_products_featured" ON "products" USING btree ("is_featured");--> statement-breakpoint
CREATE INDEX "idx_products_created" ON "products" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_cart_items_cart" ON "cart_items" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "idx_cart_items_type" ON "cart_items" USING btree ("item_type");--> statement-breakpoint
CREATE INDEX "idx_carts_user" ON "carts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_carts_note" ON "carts" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_order_items_order" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_order_items_type" ON "order_items" USING btree ("item_type");--> statement-breakpoint
CREATE INDEX "idx_order_items_fulfillment" ON "order_items" USING btree ("fulfillment_status");--> statement-breakpoint
CREATE INDEX "idx_orders_user" ON "orders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_orders_note" ON "orders" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_orders_number" ON "orders" USING btree ("order_number");--> statement-breakpoint
CREATE INDEX "idx_orders_status" ON "orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_orders_payment_status" ON "orders" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "idx_orders_created" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_payments_order" ON "payments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_payments_user" ON "payments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_payments_external_id" ON "payments" USING btree ("external_payment_id");--> statement-breakpoint
CREATE INDEX "idx_payments_status" ON "payments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_payments_created" ON "payments" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_shipping_rates_zone" ON "shipping_rates" USING btree ("zone_id");--> statement-breakpoint
CREATE INDEX "idx_shipping_rates_active" ON "shipping_rates" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_zone_countries_zone" ON "shipping_zone_countries" USING btree ("zone_id");--> statement-breakpoint
CREATE INDEX "idx_zone_countries_country" ON "shipping_zone_countries" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "idx_discount_codes_code" ON "discount_codes" USING btree ("code");--> statement-breakpoint
CREATE INDEX "idx_discount_codes_active" ON "discount_codes" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_discount_codes_expires" ON "discount_codes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_discount_usage_code" ON "discount_usage" USING btree ("discount_code_id");--> statement-breakpoint
CREATE INDEX "idx_discount_usage_user" ON "discount_usage" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_delivery_status_history_order" ON "delivery_status_history" USING btree ("physical_delivery_order_id");--> statement-breakpoint
CREATE INDEX "idx_delivery_status_history_created" ON "delivery_status_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_order" ON "physical_delivery_orders" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_note" ON "physical_delivery_orders" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_status" ON "physical_delivery_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_partner" ON "physical_delivery_orders" USING btree ("delivery_partner_id");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_assigned" ON "physical_delivery_orders" USING btree ("assigned_to_user_id");--> statement-breakpoint
CREATE INDEX "idx_design_assets_type" ON "design_assets" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_design_assets_active" ON "design_assets" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_note_templates_occasion" ON "note_templates" USING btree ("occasion");--> statement-breakpoint
CREATE INDEX "idx_note_templates_active" ON "note_templates" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_note_templates_featured" ON "note_templates" USING btree ("is_featured");--> statement-breakpoint
CREATE INDEX "idx_notification_prefs_user" ON "notification_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_type" ON "notifications" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_notifications_read" ON "notifications" USING btree ("is_read");--> statement-breakpoint
CREATE INDEX "idx_notifications_created" ON "notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_content_filter_note" ON "content_filter_results" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_content_filter_type" ON "content_filter_results" USING btree ("filter_type");--> statement-breakpoint
CREATE INDEX "idx_content_filter_flagged" ON "content_filter_results" USING btree ("flagged");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_note" ON "flag_reports" USING btree ("note_id");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_reporter" ON "flag_reports" USING btree ("reported_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_status" ON "flag_reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_created" ON "flag_reports" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_admin_logs_admin" ON "admin_action_logs" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "idx_admin_logs_action" ON "admin_action_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_admin_logs_target" ON "admin_action_logs" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_admin_logs_created" ON "admin_action_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_admin_notes_admin" ON "admin_internal_notes" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "idx_admin_notes_target" ON "admin_internal_notes" USING btree ("target_type","target_id");--> statement-breakpoint
CREATE INDEX "idx_email_templates_slug" ON "email_templates" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_feature_flags_key" ON "feature_flags" USING btree ("key");--> statement-breakpoint
CREATE INDEX "idx_social_connections_user" ON "social_media_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_social_connections_platform" ON "social_media_connections" USING btree ("platform");--> statement-breakpoint
CREATE INDEX "idx_analytics_user" ON "analytics_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_analytics_event_type" ON "analytics_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "idx_analytics_created" ON "analytics_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_search_logs_user" ON "search_query_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_search_logs_created" ON "search_query_logs" USING btree ("created_at");--> statement-breakpoint

-- GIN index for full-text search on notes
CREATE INDEX "idx_notes_search_vector" ON "notes" USING GIN("search_vector");--> statement-breakpoint

-- Auto-update trigger for search_vector on notes
CREATE OR REPLACE FUNCTION notes_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW.search_vector :=
    setweight(to_tsvector('english', COALESCE(NEW.summary, '')), 'A') ||
    setweight(to_tsvector('english', COALESCE(NEW.message_body, '')), 'B');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;--> statement-breakpoint

CREATE TRIGGER notes_search_vector_trigger
  BEFORE INSERT OR UPDATE OF message_body, summary
  ON notes FOR EACH ROW
  EXECUTE FUNCTION notes_search_vector_update();--> statement-breakpoint

-- Sequence for atomic order number generation
CREATE SEQUENCE order_number_seq START 1;