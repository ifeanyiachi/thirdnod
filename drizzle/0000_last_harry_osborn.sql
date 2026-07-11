CREATE TYPE "public"."admin_role" AS ENUM('super_admin', 'admin', 'support_agent');--> statement-breakpoint
CREATE TYPE "public"."asset_type" AS ENUM('solid_color', 'texture', 'abstract', 'softwash');--> statement-breakpoint
CREATE TYPE "public"."cart_item_type" AS ENUM('gift_card', 'shop_product', 'physical_nod');--> statement-breakpoint
CREATE TYPE "public"."claim_method" AS ENUM('email_match', 'signup_claim', 'claim_code');--> statement-breakpoint
CREATE TYPE "public"."delivery_channel" AS ENUM('email', 'whatsapp', 'sms', 'social_media');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('pending', 'sent', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed_amount');--> statement-breakpoint
CREATE TYPE "public"."donation_status" AS ENUM('pending', 'completed', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."flag_reason" AS ENUM('inappropriate', 'harassment', 'spam', 'other');--> statement-breakpoint
CREATE TYPE "public"."flag_status" AS ENUM('pending', 'dismissed', 'action_taken');--> statement-breakpoint
CREATE TYPE "public"."gift_budget_period" AS ENUM('monthly', 'quarterly', 'annual');--> statement-breakpoint
CREATE TYPE "public"."gift_card_tx_status" AS ENUM('pending', 'completed', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."integration_type" AS ENUM('slack', 'microsoft_teams', 'whatsapp');--> statement-breakpoint
CREATE TYPE "public"."milestone_event_status" AS ENUM('pending', 'auto_posted', 'notified', 'completed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."milestone_type" AS ENUM('birthday', 'work_anniversary');--> statement-breakpoint
CREATE TYPE "public"."moderation_action" AS ENUM('dismiss', 'hide', 'delete', 'warn_sender', 'suspend_sender');--> statement-breakpoint
CREATE TYPE "public"."nod_status" AS ENUM('draft', 'scheduled', 'pending_checkout', 'published', 'hidden', 'deleted');--> statement-breakpoint
CREATE TYPE "public"."nod_type" AS ENUM('individual', 'group');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('nod_received', 'reaction', 'response', 'group_invite', 'group_published', 'schedule_sent', 'delivery_update', 'gift_delivered', 'win_reaction', 'recognition_received', 'recognition_value_tagged', 'budget_low', 'milestone_upcoming', 'reward_redeemed', 'points_received', 'points_voted', 'allowance_granted', 'redemption_status');--> statement-breakpoint
CREATE TYPE "public"."order_status" AS ENUM('pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."payment_provider" AS ENUM('paystack', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('pending', 'completed', 'failed', 'refunded', 'partially_refunded');--> statement-breakpoint
CREATE TYPE "public"."physical_delivery_status" AS ENUM('ordered', 'in_production', 'shipped', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."physical_delivery_type" AS ENUM('printed', 'handwritten');--> statement-breakpoint
CREATE TYPE "public"."points_balance_type" AS ENUM('allowance', 'redeemable');--> statement-breakpoint
CREATE TYPE "public"."points_tx_type" AS ENUM('allowance_grant', 'given', 'received', 'vote_given', 'vote_received', 'redeemed', 'refund', 'adjustment', 'expired');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('draft', 'active', 'out_of_stock', 'archived');--> statement-breakpoint
CREATE TYPE "public"."recognition_mode" AS ENUM('cash', 'points', 'hybrid');--> statement-breakpoint
CREATE TYPE "public"."reward_type" AS ENUM('gift_card', 'donation', 'shop_product', 'store_item');--> statement-breakpoint
CREATE TYPE "public"."stock_change_reason" AS ENUM('new_shipment', 'sale', 'damaged', 'correction', 'return');--> statement-breakpoint
CREATE TYPE "public"."store_fulfillment_mode" AS ENUM('auto', 'approval');--> statement-breakpoint
CREATE TYPE "public"."store_redemption_status" AS ENUM('pending_approval', 'approved', 'fulfilled', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."subscription_plan" AS ENUM('free', 'basic', 'premium');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('active', 'inactive', 'past_due', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_status" AS ENUM('active', 'suspended', 'banned');--> statement-breakpoint
CREATE TYPE "public"."visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "public"."vote_cost_mode" AS ENUM('allowance', 'free_capped', 'free');--> statement-breakpoint
CREATE TYPE "public"."win_visibility" AS ENUM('public', 'private');--> statement-breakpoint
CREATE TYPE "public"."workspace_invite_status" AS ENUM('pending', 'accepted', 'declined', 'expired');--> statement-breakpoint
CREATE TYPE "public"."workspace_role" AS ENUM('workspace_admin', 'manager', 'member');--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" varchar(255) NOT NULL,
	"provider_id" varchar(50) NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"id_token" text,
	"password" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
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
	"name" varchar(255) NOT NULL,
	"email_verified" boolean DEFAULT false,
	"image" varchar(500),
	"display_name" varchar(100),
	"bio" text,
	"username" varchar(50),
	"status" "user_status" DEFAULT 'active',
	"admin_role" "admin_role",
	"last_active_at" timestamp,
	"country_code" varchar(2),
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" varchar(255) NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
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
	"job_title" varchar(255),
	"department" varchar(255),
	"work_phone" varchar(50),
	"delivery_address" jsonb,
	"gift_budget_used" numeric(10, 2) DEFAULT '0',
	"gift_budget_period_start" timestamp,
	"manager_member_id" uuid,
	"date_of_birth" date,
	"employment_start_date" date,
	"whatsapp_opt_in" boolean DEFAULT false,
	"status" varchar(20) DEFAULT 'active',
	"points_allowance_remaining" integer DEFAULT 0,
	"points_redeemable_balance" integer DEFAULT 0,
	"points_allowance_period_start" timestamp,
	"points_earned_lifetime" integer DEFAULT 0,
	"joined_at" timestamp DEFAULT now(),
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
	"brand_color" varchar(7),
	"subscription_plan" "subscription_plan" DEFAULT 'free',
	"subscription_status" "subscription_status" DEFAULT 'active',
	"max_seats" integer,
	"currency_code" varchar(3) DEFAULT 'NGN',
	"gift_budget_total" numeric(10, 2) DEFAULT '0',
	"gift_budget_remaining" numeric(10, 2) DEFAULT '0',
	"gift_budget_per_employee" numeric(10, 2),
	"gift_budget_period" "gift_budget_period",
	"allow_public_wall" boolean DEFAULT true,
	"show_leaderboard" boolean DEFAULT true,
	"join_link_enabled" boolean DEFAULT false,
	"join_link_token" varchar(255),
	"default_join_role" "workspace_role" DEFAULT 'member',
	"allowed_email_domains" text[],
	"auto_celebrate_birthdays" boolean DEFAULT false,
	"auto_celebrate_anniversaries" boolean DEFAULT false,
	"celebration_mode" varchar(20) DEFAULT 'notify',
	"allow_donation_rewards" boolean DEFAULT true,
	"recognition_mode" "recognition_mode" DEFAULT 'points',
	"point_value" numeric(10, 2),
	"monthly_points_allowance" integer DEFAULT 0,
	"vote_cost_mode" "vote_cost_mode" DEFAULT 'allowance',
	"max_votes_per_recognition" integer,
	"points_expire_months" integer,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "workspaces_slug_unique" UNIQUE("slug"),
	CONSTRAINT "workspaces_join_link_token_unique" UNIQUE("join_link_token")
);
--> statement-breakpoint
CREATE TABLE "nod_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid,
	"group_nod_id" uuid,
	"channel" "delivery_channel" NOT NULL,
	"status" "delivery_status" DEFAULT 'pending',
	"delivered_at" timestamp,
	"error_message" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "delivery_nod_or_group_required" CHECK ("nod_deliveries"."nod_id" IS NOT NULL OR "nod_deliveries"."group_nod_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "nod_reactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid NOT NULL,
	"user_id" uuid,
	"emoji" varchar(10) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_nod_reactions" UNIQUE("nod_id","user_id","emoji")
);
--> statement-breakpoint
CREATE TABLE "nod_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid,
	"group_nod_id" uuid,
	"recipient_name" varchar(255) NOT NULL,
	"email" varchar(255),
	"phone_number" text,
	"instagram_handle" text,
	"twitter_handle" text,
	"facebook_profile" text,
	"delivery_address" jsonb,
	"send_physical_copy" boolean DEFAULT false,
	"physical_type" "physical_delivery_type",
	"claimed_by_user_id" uuid,
	"claim_code" varchar(20),
	"claimed_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "nod_recipients_claim_code_unique" UNIQUE("claim_code"),
	CONSTRAINT "nod_or_group_nod_required" CHECK ("nod_recipients"."nod_id" IS NOT NULL OR "nod_recipients"."group_nod_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "nod_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid NOT NULL,
	"user_id" uuid,
	"response_body" text NOT NULL,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "nod_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid,
	"group_nod_id" uuid,
	"tag" varchar(50) NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "tag_nod_or_group_required" CHECK ("nod_tags"."nod_id" IS NOT NULL OR "nod_tags"."group_nod_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "nods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sender_id" uuid,
	"group_nod_id" uuid,
	"workspace_id" uuid,
	"status" "nod_status" DEFAULT 'draft',
	"nod_type" "nod_type" DEFAULT 'individual',
	"message_body" text NOT NULL,
	"summary" varchar(150),
	"slug" varchar(200),
	"audio_url" varchar(500),
	"audio_duration_secs" integer,
	"customization" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_cover_card" boolean DEFAULT false,
	"scheduled_at" timestamp,
	"published_at" timestamp,
	"hidden_from_wall" boolean DEFAULT false,
	"featured_on_wall" boolean DEFAULT false,
	"archived_at" timestamp,
	"search_vector" "tsvector",
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "nods_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "pinned_nods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"nod_id" uuid NOT NULL,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_pinned_nods" UNIQUE("user_id","nod_id")
);
--> statement-breakpoint
CREATE TABLE "group_nod_contributors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_nod_id" uuid NOT NULL,
	"user_id" uuid,
	"contributor_name" varchar(255) NOT NULL,
	"contributor_email" text,
	"nod_id" uuid,
	"photo_url" varchar(500),
	"is_approved" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "group_nods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organizer_id" uuid NOT NULL,
	"workspace_id" uuid,
	"title" varchar(255),
	"status" "nod_status" DEFAULT 'draft',
	"is_open" boolean DEFAULT true,
	"invite_code" varchar(20) NOT NULL,
	"submission_deadline" timestamp,
	"published_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "group_nods_invite_code_unique" UNIQUE("invite_code")
);
--> statement-breakpoint
CREATE TABLE "user_profile_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"profile_visibility" "visibility" DEFAULT 'public',
	"received_nods_visibility" "visibility" DEFAULT 'public',
	"sent_nods_visibility" "visibility" DEFAULT 'public',
	"wins_visibility" "visibility" DEFAULT 'public',
	"send_me_nod_enabled" boolean DEFAULT true,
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
	"recipient_email" text,
	"nod_id" uuid,
	"group_nod_id" uuid,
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
	"vendor_id" uuid NOT NULL,
	"base_price" numeric(10, 2) NOT NULL,
	"sale_price" numeric(10, 2),
	"weight_grams" integer,
	"width_cm" numeric(6, 2),
	"height_cm" numeric(6, 2),
	"depth_cm" numeric(6, 2),
	"status" "product_status" DEFAULT 'draft',
	"stock_quantity" integer DEFAULT 0,
	"low_stock_threshold" integer DEFAULT 10,
	"metadata" jsonb DEFAULT '{}'::jsonb,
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
	"country_code" varchar(2) NOT NULL,
	"currency_code" varchar(3) DEFAULT 'NGN' NOT NULL,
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
	"nod_id" uuid,
	"group_nod_id" uuid,
	"discount_code_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_cart_user_nod" UNIQUE NULLS NOT DISTINCT("user_id","nod_id")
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
	"nod_id" uuid,
	"group_nod_id" uuid,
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
	"nod_id" uuid,
	"group_nod_id" uuid,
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
	"file_url" varchar(500),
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
CREATE TABLE "nod_swatches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(255) NOT NULL,
	"preview_url" varchar(500),
	"customization" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true,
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
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_notification_prefs_user_event" UNIQUE("user_id","event_type")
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
	"nod_id" uuid NOT NULL,
	"filter_type" varchar(50) NOT NULL,
	"flagged" varchar(20) NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "flag_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid NOT NULL,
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
CREATE TABLE "contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"email" varchar(255),
	"phone_number" text,
	"street_address" text,
	"city" text,
	"state" text,
	"country" text,
	"postal_code" text,
	"instagram_handle" text,
	"twitter_handle" text,
	"tiktok_handle" text,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "charities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid,
	"name" varchar(255) NOT NULL,
	"description" text,
	"logo_url" varchar(500),
	"country_code" varchar(3),
	"payout_ref" jsonb,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "donations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"charity_id" uuid NOT NULL,
	"donor_member_id" uuid NOT NULL,
	"nod_id" uuid,
	"order_id" uuid,
	"amount" numeric(10, 2) NOT NULL,
	"currency_code" varchar(3) NOT NULL,
	"status" "donation_status" DEFAULT 'pending',
	"external_tx_id" varchar(255),
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "milestone_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"type" "milestone_type" NOT NULL,
	"event_date" date NOT NULL,
	"years_of_service" integer,
	"status" "milestone_event_status" DEFAULT 'pending',
	"nod_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_milestone_event" UNIQUE("workspace_id","member_id","type","event_date")
);
--> statement-breakpoint
CREATE TABLE "nod_value_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nod_id" uuid NOT NULL,
	"workspace_value_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_nod_value" UNIQUE("nod_id","workspace_value_id")
);
--> statement-breakpoint
CREATE TABLE "points_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"balance_type" "points_balance_type" NOT NULL,
	"type" "points_tx_type" NOT NULL,
	"points" integer NOT NULL,
	"nod_id" uuid,
	"ref_type" varchar(40),
	"ref_id" uuid,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "recognition_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"nod_id" uuid NOT NULL,
	"voter_member_id" uuid NOT NULL,
	"points_awarded" integer DEFAULT 1,
	"created_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_recognition_vote" UNIQUE("nod_id","voter_member_id")
);
--> statement-breakpoint
CREATE TABLE "workspace_integrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"type" "integration_type" NOT NULL,
	"external_team_id" varchar(255),
	"default_channel_id" varchar(255),
	"access_token_enc" text,
	"config" jsonb DEFAULT '{}'::jsonb,
	"is_active" boolean DEFAULT true,
	"connected_by_user_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_workspace_integration" UNIQUE("workspace_id","type")
);
--> statement-breakpoint
CREATE TABLE "workspace_store_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"image_url" varchar(500),
	"category" varchar(100),
	"points_price" integer NOT NULL,
	"stock_quantity" integer,
	"fulfillment_mode" "store_fulfillment_mode" DEFAULT 'approval',
	"is_active" boolean DEFAULT true,
	"display_order" integer DEFAULT 0,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE TABLE "workspace_store_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"store_product_id" uuid NOT NULL,
	"points_spent" integer NOT NULL,
	"status" "store_redemption_status" DEFAULT 'pending_approval',
	"fulfillment_note" text,
	"handled_by_user_id" uuid,
	"created_at" timestamp DEFAULT now(),
	"fulfilled_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "workspace_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" varchar(60) NOT NULL,
	"description" text,
	"emoji" varchar(10),
	"color" varchar(7),
	"display_order" integer DEFAULT 0,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now(),
	"updated_at" timestamp DEFAULT now(),
	CONSTRAINT "uq_workspace_value_name" UNIQUE("workspace_id","name")
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_budget_usage" ADD CONSTRAINT "workspace_budget_usage_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_budget_usage" ADD CONSTRAINT "workspace_budget_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_invitations" ADD CONSTRAINT "workspace_invitations_invited_by_user_id_users_id_fk" FOREIGN KEY ("invited_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_members" ADD CONSTRAINT "workspace_members_manager_member_id_workspace_members_id_fk" FOREIGN KEY ("manager_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_deliveries" ADD CONSTRAINT "nod_deliveries_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_deliveries" ADD CONSTRAINT "nod_deliveries_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_reactions" ADD CONSTRAINT "nod_reactions_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_reactions" ADD CONSTRAINT "nod_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_recipients" ADD CONSTRAINT "nod_recipients_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_recipients" ADD CONSTRAINT "nod_recipients_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_recipients" ADD CONSTRAINT "nod_recipients_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_responses" ADD CONSTRAINT "nod_responses_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_responses" ADD CONSTRAINT "nod_responses_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_tags" ADD CONSTRAINT "nod_tags_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_tags" ADD CONSTRAINT "nod_tags_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nods" ADD CONSTRAINT "nods_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nods" ADD CONSTRAINT "nods_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nods" ADD CONSTRAINT "nods_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_nods" ADD CONSTRAINT "pinned_nods_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pinned_nods" ADD CONSTRAINT "pinned_nods_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD CONSTRAINT "group_nod_contributors_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD CONSTRAINT "group_nod_contributors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nod_contributors" ADD CONSTRAINT "group_nod_contributors_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nods" ADD CONSTRAINT "group_nods_organizer_id_users_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_nods" ADD CONSTRAINT "group_nods_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profile_settings" ADD CONSTRAINT "user_profile_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "win_reactions" ADD CONSTRAINT "win_reactions_win_id_wins_id_fk" FOREIGN KEY ("win_id") REFERENCES "public"."wins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "win_reactions" ADD CONSTRAINT "win_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "win_tags" ADD CONSTRAINT "win_tags_win_id_wins_id_fk" FOREIGN KEY ("win_id") REFERENCES "public"."wins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wins" ADD CONSTRAINT "wins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_products" ADD CONSTRAINT "gift_card_products_provider_id_gift_card_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gift_card_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_provider_countries" ADD CONSTRAINT "gift_card_provider_countries_provider_id_gift_card_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gift_card_providers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_gift_card_product_id_gift_card_products_id_fk" FOREIGN KEY ("gift_card_product_id") REFERENCES "public"."gift_card_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_provider_id_gift_card_providers_id_fk" FOREIGN KEY ("provider_id") REFERENCES "public"."gift_card_providers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_history" ADD CONSTRAINT "inventory_stock_history_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_history" ADD CONSTRAINT "inventory_stock_history_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_stock_history" ADD CONSTRAINT "inventory_stock_history_admin_id_users_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_categories" ADD CONSTRAINT "product_categories_parent_id_product_categories_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."product_categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_category_assignments" ADD CONSTRAINT "product_category_assignments_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_category_assignments" ADD CONSTRAINT "product_category_assignments_category_id_product_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."product_categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_vendor_id_vendors_id_fk" FOREIGN KEY ("vendor_id") REFERENCES "public"."vendors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_gift_card_product_id_gift_card_products_id_fk" FOREIGN KEY ("gift_card_product_id") REFERENCES "public"."gift_card_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "carts" ADD CONSTRAINT "carts_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_gift_card_product_id_gift_card_products_id_fk" FOREIGN KEY ("gift_card_product_id") REFERENCES "public"."gift_card_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_rates" ADD CONSTRAINT "shipping_rates_zone_id_shipping_zones_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."shipping_zones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_zone_countries" ADD CONSTRAINT "shipping_zone_countries_zone_id_shipping_zones_id_fk" FOREIGN KEY ("zone_id") REFERENCES "public"."shipping_zones"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_usage" ADD CONSTRAINT "discount_usage_discount_code_id_discount_codes_id_fk" FOREIGN KEY ("discount_code_id") REFERENCES "public"."discount_codes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_usage" ADD CONSTRAINT "discount_usage_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "discount_usage" ADD CONSTRAINT "discount_usage_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_status_history" ADD CONSTRAINT "delivery_status_history_physical_delivery_order_id_physical_delivery_orders_id_fk" FOREIGN KEY ("physical_delivery_order_id") REFERENCES "public"."physical_delivery_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_status_history" ADD CONSTRAINT "delivery_status_history_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_group_nod_id_group_nods_id_fk" FOREIGN KEY ("group_nod_id") REFERENCES "public"."group_nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_delivery_partner_id_delivery_partners_id_fk" FOREIGN KEY ("delivery_partner_id") REFERENCES "public"."delivery_partners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_delivery_orders" ADD CONSTRAINT "physical_delivery_orders_assigned_to_user_id_users_id_fk" FOREIGN KEY ("assigned_to_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_filter_results" ADD CONSTRAINT "content_filter_results_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_reports" ADD CONSTRAINT "flag_reports_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_reports" ADD CONSTRAINT "flag_reports_reported_by_user_id_users_id_fk" FOREIGN KEY ("reported_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "flag_reports" ADD CONSTRAINT "flag_reports_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_media_connections" ADD CONSTRAINT "social_media_connections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_events" ADD CONSTRAINT "analytics_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_query_logs" ADD CONSTRAINT "search_query_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "charities" ADD CONSTRAINT "charities_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_charity_id_charities_id_fk" FOREIGN KEY ("charity_id") REFERENCES "public"."charities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_donor_member_id_workspace_members_id_fk" FOREIGN KEY ("donor_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donations" ADD CONSTRAINT "donations_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD CONSTRAINT "milestone_events_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD CONSTRAINT "milestone_events_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "milestone_events" ADD CONSTRAINT "milestone_events_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_value_tags" ADD CONSTRAINT "nod_value_tags_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "nod_value_tags" ADD CONSTRAINT "nod_value_tags_workspace_value_id_workspace_values_id_fk" FOREIGN KEY ("workspace_value_id") REFERENCES "public"."workspace_values"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_transactions" ADD CONSTRAINT "points_transactions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_transactions" ADD CONSTRAINT "points_transactions_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "points_transactions" ADD CONSTRAINT "points_transactions_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recognition_votes" ADD CONSTRAINT "recognition_votes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recognition_votes" ADD CONSTRAINT "recognition_votes_nod_id_nods_id_fk" FOREIGN KEY ("nod_id") REFERENCES "public"."nods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recognition_votes" ADD CONSTRAINT "recognition_votes_voter_member_id_workspace_members_id_fk" FOREIGN KEY ("voter_member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_integrations" ADD CONSTRAINT "workspace_integrations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_integrations" ADD CONSTRAINT "workspace_integrations_connected_by_user_id_users_id_fk" FOREIGN KEY ("connected_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_store_products" ADD CONSTRAINT "workspace_store_products_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_store_redemptions" ADD CONSTRAINT "workspace_store_redemptions_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_store_redemptions" ADD CONSTRAINT "workspace_store_redemptions_member_id_workspace_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."workspace_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_store_redemptions" ADD CONSTRAINT "workspace_store_redemptions_store_product_id_workspace_store_products_id_fk" FOREIGN KEY ("store_product_id") REFERENCES "public"."workspace_store_products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_store_redemptions" ADD CONSTRAINT "workspace_store_redemptions_handled_by_user_id_users_id_fk" FOREIGN KEY ("handled_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_values" ADD CONSTRAINT "workspace_values_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_accounts_user_id" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_accounts_provider" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_user_id" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_token" ON "sessions" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires_at" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_users_username" ON "users" USING btree ("username");--> statement-breakpoint
CREATE INDEX "idx_users_status" ON "users" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_users_admin_role" ON "users" USING btree ("admin_role");--> statement-breakpoint
CREATE INDEX "idx_users_created_at" ON "users" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_verifications_identifier" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "idx_verifications_expires_at" ON "verifications" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_budget_usage_workspace" ON "workspace_budget_usage" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_budget_usage_user" ON "workspace_budget_usage" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_workspace" ON "workspace_invitations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_email" ON "workspace_invitations" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_token" ON "workspace_invitations" USING btree ("token");--> statement-breakpoint
CREATE INDEX "idx_workspace_invitations_status" ON "workspace_invitations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_workspace" ON "workspace_members" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_user" ON "workspace_members" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_department" ON "workspace_members" USING btree ("department");--> statement-breakpoint
CREATE INDEX "idx_workspace_members_manager" ON "workspace_members" USING btree ("workspace_id","manager_member_id");--> statement-breakpoint
CREATE INDEX "idx_workspaces_owner" ON "workspaces" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "idx_workspaces_slug" ON "workspaces" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_workspaces_join_link_token" ON "workspaces" USING btree ("join_link_token");--> statement-breakpoint
CREATE INDEX "idx_nod_deliveries_nod_id" ON "nod_deliveries" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_deliveries_group_nod_id" ON "nod_deliveries" USING btree ("group_nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_deliveries_channel" ON "nod_deliveries" USING btree ("channel");--> statement-breakpoint
CREATE INDEX "idx_nod_deliveries_status" ON "nod_deliveries" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_nod_reactions_nod_id" ON "nod_reactions" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_reactions_user_id" ON "nod_reactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_nod_recipients_nod_id" ON "nod_recipients" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_recipients_group_nod_id" ON "nod_recipients" USING btree ("group_nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_recipients_email" ON "nod_recipients" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_nod_recipients_claimed_by" ON "nod_recipients" USING btree ("claimed_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_nod_recipients_claim_code" ON "nod_recipients" USING btree ("claim_code");--> statement-breakpoint
CREATE INDEX "idx_nod_responses_nod_id" ON "nod_responses" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_responses_user_id" ON "nod_responses" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_nod_tags_nod_id" ON "nod_tags" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_tags_group_nod_id" ON "nod_tags" USING btree ("group_nod_id");--> statement-breakpoint
CREATE INDEX "idx_nod_tags_tag" ON "nod_tags" USING btree ("tag");--> statement-breakpoint
CREATE INDEX "idx_nods_sender_id" ON "nods" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "idx_nods_group_nod_id" ON "nods" USING btree ("group_nod_id");--> statement-breakpoint
CREATE INDEX "idx_nods_workspace_id" ON "nods" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_nods_status" ON "nods" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_nods_nod_type" ON "nods" USING btree ("nod_type");--> statement-breakpoint
CREATE INDEX "idx_nods_published_at" ON "nods" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "idx_nods_featured_on_wall" ON "nods" USING btree ("featured_on_wall");--> statement-breakpoint
CREATE INDEX "idx_nods_hidden_from_wall" ON "nods" USING btree ("hidden_from_wall");--> statement-breakpoint
CREATE INDEX "idx_nods_slug" ON "nods" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_pinned_nods_user_id" ON "pinned_nods" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_group_contributors_group_id" ON "group_nod_contributors" USING btree ("group_nod_id");--> statement-breakpoint
CREATE INDEX "idx_group_contributors_user_id" ON "group_nod_contributors" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_group_contributors_nod_id" ON "group_nod_contributors" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_group_nods_organizer_id" ON "group_nods" USING btree ("organizer_id");--> statement-breakpoint
CREATE INDEX "idx_group_nods_workspace_id" ON "group_nods" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_group_nods_invite_code" ON "group_nods" USING btree ("invite_code");--> statement-breakpoint
CREATE INDEX "idx_group_nods_status" ON "group_nods" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_win_reactions_win_id" ON "win_reactions" USING btree ("win_id");--> statement-breakpoint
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
CREATE INDEX "idx_gift_tx_nod" ON "gift_card_transactions" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_order" ON "gift_card_transactions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_provider" ON "gift_card_transactions" USING btree ("provider_id");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_status" ON "gift_card_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_gift_tx_created" ON "gift_card_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_stock_history_product" ON "inventory_stock_history" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_stock_history_variant" ON "inventory_stock_history" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_stock_history_created" ON "inventory_stock_history" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_categories_parent" ON "product_categories" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "idx_categories_active" ON "product_categories" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_product_category_assignments_category_id" ON "product_category_assignments" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_product_images_product" ON "product_images" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_variants_product" ON "product_variants" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_variants_sku" ON "product_variants" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "idx_products_slug" ON "products" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_products_sku" ON "products" USING btree ("sku");--> statement-breakpoint
CREATE INDEX "idx_products_vendor" ON "products" USING btree ("vendor_id");--> statement-breakpoint
CREATE INDEX "idx_products_status" ON "products" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_products_featured" ON "products" USING btree ("is_featured");--> statement-breakpoint
CREATE INDEX "idx_products_created" ON "products" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_vendors_country" ON "vendors" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "idx_cart_items_cart" ON "cart_items" USING btree ("cart_id");--> statement-breakpoint
CREATE INDEX "idx_cart_items_type" ON "cart_items" USING btree ("item_type");--> statement-breakpoint
CREATE INDEX "idx_carts_user" ON "carts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_carts_nod" ON "carts" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_carts_discount_code" ON "carts" USING btree ("discount_code_id");--> statement-breakpoint
CREATE INDEX "idx_order_items_order" ON "order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_order_items_type" ON "order_items" USING btree ("item_type");--> statement-breakpoint
CREATE INDEX "idx_order_items_fulfillment" ON "order_items" USING btree ("fulfillment_status");--> statement-breakpoint
CREATE INDEX "idx_order_items_product" ON "order_items" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "idx_order_items_variant" ON "order_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_orders_user" ON "orders" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_orders_nod" ON "orders" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_orders_number" ON "orders" USING btree ("order_number");--> statement-breakpoint
CREATE INDEX "idx_orders_status" ON "orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_orders_payment_status" ON "orders" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "idx_orders_created" ON "orders" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_orders_discount_code" ON "orders" USING btree ("discount_code_id");--> statement-breakpoint
CREATE INDEX "idx_orders_workspace" ON "orders" USING btree ("workspace_id");--> statement-breakpoint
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
CREATE INDEX "idx_physical_delivery_nod" ON "physical_delivery_orders" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_status" ON "physical_delivery_orders" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_partner" ON "physical_delivery_orders" USING btree ("delivery_partner_id");--> statement-breakpoint
CREATE INDEX "idx_physical_delivery_assigned" ON "physical_delivery_orders" USING btree ("assigned_to_user_id");--> statement-breakpoint
CREATE INDEX "idx_design_assets_type" ON "design_assets" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_design_assets_active" ON "design_assets" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_fonts_active" ON "fonts" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_nod_swatches_active" ON "nod_swatches" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_notification_prefs_user" ON "notification_preferences" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_user" ON "notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_notifications_type" ON "notifications" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_notifications_read" ON "notifications" USING btree ("is_read");--> statement-breakpoint
CREATE INDEX "idx_notifications_created" ON "notifications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_content_filter_nod" ON "content_filter_results" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_content_filter_type" ON "content_filter_results" USING btree ("filter_type");--> statement-breakpoint
CREATE INDEX "idx_content_filter_flagged" ON "content_filter_results" USING btree ("flagged");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_nod" ON "flag_reports" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_reporter" ON "flag_reports" USING btree ("reported_by_user_id");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_status" ON "flag_reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_flag_reports_created" ON "flag_reports" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_email_templates_slug" ON "email_templates" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "idx_feature_flags_key" ON "feature_flags" USING btree ("key");--> statement-breakpoint
CREATE INDEX "idx_social_connections_user" ON "social_media_connections" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_social_connections_platform" ON "social_media_connections" USING btree ("platform");--> statement-breakpoint
CREATE INDEX "idx_analytics_user" ON "analytics_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_analytics_event_type" ON "analytics_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "idx_analytics_created" ON "analytics_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_search_logs_user" ON "search_query_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_search_logs_created" ON "search_query_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_contacts_user_id" ON "contacts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_charities_workspace" ON "charities" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_donations_workspace" ON "donations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_donations_nod" ON "donations" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_milestone_events_workspace" ON "milestone_events" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_milestone_events_status" ON "milestone_events" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_nod_value_tags_value" ON "nod_value_tags" USING btree ("workspace_value_id");--> statement-breakpoint
CREATE INDEX "idx_points_tx_workspace" ON "points_transactions" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_points_tx_member" ON "points_transactions" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_points_tx_member_balance" ON "points_transactions" USING btree ("member_id","balance_type");--> statement-breakpoint
CREATE INDEX "idx_recognition_votes_nod" ON "recognition_votes" USING btree ("nod_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_integrations_workspace" ON "workspace_integrations" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_workspace_store_products_workspace" ON "workspace_store_products" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_store_redemptions_workspace" ON "workspace_store_redemptions" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "idx_store_redemptions_member" ON "workspace_store_redemptions" USING btree ("member_id");--> statement-breakpoint
CREATE INDEX "idx_store_redemptions_status" ON "workspace_store_redemptions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_workspace_values_workspace" ON "workspace_values" USING btree ("workspace_id");