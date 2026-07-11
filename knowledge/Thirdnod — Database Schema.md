# Thirdnod — Database Schema

**Version:** 1.0

**Last Updated:** May 16, 2026

**Status:** Draft

---

# Design Principles

- All tables use UUID primary keys (`id`)
- All tables include `created_at` and `updated_at` timestamps
- Soft deletes via nullable `deleted_at` where appropriate (users, notes, products)
- JSONB columns for flexible/evolving data (note customization settings, product metadata)
- Foreign keys with appropriate cascade rules
- Multi-tenant ready for v2 Teams (`workspace_id` on relevant tables, nullable for personal context)
- All enums defined as PostgreSQL types for type safety
- Indexes on all foreign keys, commonly filtered columns, and timestamp columns used for sorting

---

# Enum Types

```
user_status: active, suspended, banned
admin_role: super_admin, admin, support_agent
note_status: draft, scheduled, pending_checkout, published, hidden, deleted
note_type: individual, group
delivery_channel: email, whatsapp, sms, social_media
delivery_status: pending, sent, delivered, failed
physical_delivery_type: printed, handwritten
physical_delivery_status: ordered, in_production, shipped, delivered, failed
order_status: pending, confirmed, processing, shipped, delivered, cancelled, refunded
payment_status: pending, completed, failed, refunded, partially_refunded
payment_provider: paystack, stripe
gift_card_tx_status: pending, completed, failed, refunded
product_status: draft, active, out_of_stock, archived
asset_type: solid_color, pattern, illustration, texture
flag_reason: inappropriate, harassment, spam, other
flag_status: pending, dismissed, action_taken
moderation_action: dismiss, hide, delete, warn_sender, suspend_sender
notification_type: note_received, reaction, response, group_invite, group_published, schedule_sent, delivery_update, gift_delivered, win_reaction
claim_method: email_match, signup_claim, claim_code
visibility: public, private
win_visibility: public, private
cart_item_type: gift_card, shop_product, physical_note
discount_type: percentage, fixed_amount
stock_change_reason: new_shipment, sale, damaged, correction, return
workspace_role: workspace_admin, manager, member
workspace_invite_status: pending, accepted, declined, expired
```

---

# 1. Core / Authentication

## users

The central user table. Holds both consumer users and admin users.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
email               VARCHAR(255) UNIQUE NOT NULL
password_hash       VARCHAR(255)  -- null if social login only
full_name           VARCHAR(255) NOT NULL
display_name        VARCHAR(100) NOT NULL
bio                 TEXT
profile_photo_url   VARCHAR(500)
username            VARCHAR(50) UNIQUE NOT NULL  -- for public profile URL
status              user_status DEFAULT 'active'
admin_role          admin_role  -- null for non-admin users
email_verified      BOOLEAN DEFAULT false
email_verified_at   TIMESTAMP
last_active_at      TIMESTAMP
deleted_at          TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `email`, `username`, `status`, `admin_role`, `created_at`

## sessions

Better Auth session management.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
token               VARCHAR(500) UNIQUE NOT NULL
expires_at          TIMESTAMP NOT NULL
ip_address          VARCHAR(45)
user_agent          TEXT
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `user_id`, `token`, `expires_at`

## accounts

Social login connections (Google, Apple).

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
provider            VARCHAR(50) NOT NULL  -- 'google', 'apple'
provider_account_id VARCHAR(255) NOT NULL
access_token        TEXT
refresh_token       TEXT
expires_at          TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()

UNIQUE(provider, provider_account_id)
```

Indexes: `user_id`, `(provider, provider_account_id)`

## email_verification_tokens

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
token               VARCHAR(255) UNIQUE NOT NULL
expires_at          TIMESTAMP NOT NULL
used_at             TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
```

## password_reset_tokens

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
token               VARCHAR(255) UNIQUE NOT NULL
expires_at          TIMESTAMP NOT NULL
used_at             TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
```

---

# 2. Notes

## notes

The core note entity. Covers both individual and group note cards.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
sender_id           UUID NOT NULL REFERENCES users(id)
group_note_id       UUID REFERENCES group_notes(id) ON DELETE CASCADE  -- null for individual notes
workspace_id        UUID REFERENCES workspaces(id)  -- null for personal context (v2)
status              note_status DEFAULT 'draft'
note_type           note_type DEFAULT 'individual'
message_body        TEXT NOT NULL
summary             VARCHAR(150)
audio_url           VARCHAR(500)  -- R2 URL for audio note
audio_duration_secs INTEGER
customization       JSONB NOT NULL DEFAULT '{}'  -- stores background, texture, font, layout config
is_cover_card       BOOLEAN DEFAULT false  -- for group notes: is this the cover card?
scheduled_at        TIMESTAMP  -- null if not scheduled
published_at        TIMESTAMP
hidden_from_wall    BOOLEAN DEFAULT false  -- recipient hid from public wall
featured_on_wall    BOOLEAN DEFAULT false  -- admin featured as editorial pick
deleted_at          TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

`customization` JSONB structure:

```json
{
  "background_type": "solid_color|pattern|illustration|custom_image",
  "background_value": "#FF5733 or asset_id or R2_url",
  "texture_id": "uuid or null",
  "font_id": "uuid",
  "layout": "default"
}
```

Indexes: `sender_id`, `group_note_id`, `workspace_id`, `status`, `note_type`, `published_at`, `featured_on_wall`, `hidden_from_wall`

## note_recipients

Recipient details for each note. Separated from notes table because a group note has one recipient but many note cards.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID REFERENCES notes(id) ON DELETE CASCADE  -- for individual notes
group_note_id       UUID REFERENCES group_notes(id) ON DELETE CASCADE  -- for group notes
recipient_name      VARCHAR(255) NOT NULL
email               VARCHAR(255)
phone_number        VARCHAR(50)
instagram_handle    VARCHAR(100)
twitter_handle      VARCHAR(100)
facebook_profile    VARCHAR(255)
delivery_address    JSONB  -- {street, city, state, country, zip}
send_physical_copy  BOOLEAN DEFAULT false
physical_type       physical_delivery_type  -- printed or handwritten
claimed_by_user_id  UUID REFERENCES users(id)  -- set when recipient claims the note
claim_code          VARCHAR(20) UNIQUE  -- for claiming without email match
claimed_at          TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()

CHECK (note_id IS NOT NULL OR group_note_id IS NOT NULL)
```

Indexes: `note_id`, `group_note_id`, `email`, `claimed_by_user_id`, `claim_code`

## note_tags

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID REFERENCES notes(id) ON DELETE CASCADE
group_note_id       UUID REFERENCES group_notes(id) ON DELETE CASCADE
tag                 VARCHAR(50) NOT NULL
created_at          TIMESTAMP DEFAULT NOW()

CHECK (note_id IS NOT NULL OR group_note_id IS NOT NULL)
```

Indexes: `note_id`, `group_note_id`, `tag`

## note_deliveries

Tracks delivery status per channel for each note.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID REFERENCES notes(id) ON DELETE CASCADE
group_note_id       UUID REFERENCES group_notes(id) ON DELETE CASCADE
channel             delivery_channel NOT NULL
status              delivery_status DEFAULT 'pending'
delivered_at        TIMESTAMP
error_message       TEXT
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()

CHECK (note_id IS NOT NULL OR group_note_id IS NOT NULL)
```

Indexes: `note_id`, `group_note_id`, `channel`, `status`

## note_reactions

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE
user_id             UUID REFERENCES users(id) ON DELETE SET NULL
emoji               VARCHAR(10) NOT NULL  -- stores the emoji character
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(note_id, user_id, emoji)
```

Indexes: `note_id`, `user_id`

## note_responses

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE
user_id             UUID REFERENCES users(id) ON DELETE SET NULL
response_body       TEXT NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `note_id`, `user_id`

## pinned_notes

Notes a user has pinned to the top of their profile.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
note_id             UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE
display_order       INTEGER DEFAULT 0
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(user_id, note_id)
```

---

# 3. Group Notes

## group_notes

The container for a group note. Individual contributor cards are stored in the `notes` table with `group_note_id` set.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
organizer_id        UUID NOT NULL REFERENCES users(id)
workspace_id        UUID REFERENCES workspaces(id)  -- v2
title               VARCHAR(255)  -- optional title for the group note
status              note_status DEFAULT 'draft'
is_open             BOOLEAN DEFAULT true  -- open: anyone with link can contribute; closed: organizer approves
invite_code         VARCHAR(20) UNIQUE NOT NULL  -- used in invite link
submission_deadline TIMESTAMP
published_at        TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `organizer_id`, `workspace_id`, `invite_code`, `status`

## group_note_contributors

Tracks who has been invited and who has contributed. Contributors may or may not have Thirdnod accounts.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
group_note_id       UUID NOT NULL REFERENCES group_notes(id) ON DELETE CASCADE
user_id             UUID REFERENCES users(id)  -- null if contributor doesn't have an account
contributor_name    VARCHAR(255) NOT NULL
contributor_email   VARCHAR(255)
note_id             UUID REFERENCES notes(id)  -- the individual card they created
photo_url           VARCHAR(500)  -- optional photo of contributor with recipient
is_approved         BOOLEAN DEFAULT true  -- for closed group notes, organizer approval
display_order       INTEGER DEFAULT 0  -- organizer can reorder
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `group_note_id`, `user_id`, `note_id`

---

# 4. Profiles and Wins

## user_profile_settings

Visibility and preference settings for user profiles.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE
profile_visibility   visibility DEFAULT 'public'  -- public or hidden
received_notes_visibility visibility DEFAULT 'public'
sent_notes_visibility    visibility DEFAULT 'public'
wins_visibility          visibility DEFAULT 'public'
send_me_note_enabled     BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## wins

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
title               VARCHAR(255) NOT NULL
description         TEXT
image_url           VARCHAR(500)
visibility          win_visibility DEFAULT 'public'
deleted_at          TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `user_id`, `visibility`, `created_at`

## win_tags

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
win_id              UUID NOT NULL REFERENCES wins(id) ON DELETE CASCADE
tag                 VARCHAR(50) NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
```

## win_reactions

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
win_id              UUID NOT NULL REFERENCES wins(id) ON DELETE CASCADE
user_id             UUID REFERENCES users(id) ON DELETE SET NULL
emoji               VARCHAR(10) NOT NULL
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(win_id, user_id, emoji)
```

---

# 5. Gift Cards

## gift_card_providers

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(100) NOT NULL
api_base_url        VARCHAR(500)
api_key_encrypted   TEXT  -- encrypted API credentials
status              VARCHAR(20) DEFAULT 'active'  -- active, inactive, error
last_health_check   TIMESTAMP
total_transactions  INTEGER DEFAULT 0
notes               TEXT
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## gift_card_provider_countries

Mapping of which providers serve which countries.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
provider_id         UUID NOT NULL REFERENCES gift_card_providers(id) ON DELETE CASCADE
country_code        VARCHAR(3) NOT NULL  -- ISO 3166-1 alpha-2
currency_code       VARCHAR(3) NOT NULL  -- ISO 4217
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(provider_id, country_code)
```

## gift_card_products

Cached catalog from providers with admin overrides.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
provider_id         UUID NOT NULL REFERENCES gift_card_providers(id) ON DELETE CASCADE
external_product_id VARCHAR(255) NOT NULL  -- ID from the provider's API
name                VARCHAR(255) NOT NULL
display_name        VARCHAR(255)  -- admin override
description         TEXT
display_description TEXT  -- admin override
image_url           VARCHAR(500)
category            VARCHAR(100)
country_code        VARCHAR(3) NOT NULL
currency_code       VARCHAR(3) NOT NULL
min_value           DECIMAL(10,2)
max_value           DECIMAL(10,2)
fixed_values        JSONB  -- [10, 25, 50, 100] for fixed-value cards
is_visible          BOOLEAN DEFAULT true  -- admin can hide
is_featured         BOOLEAN DEFAULT false  -- admin can feature
display_order       INTEGER DEFAULT 0
last_synced_at      TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()

UNIQUE(provider_id, external_product_id)
```

Indexes: `provider_id`, `country_code`, `category`, `is_visible`, `is_featured`

## gift_card_transactions

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
buyer_id            UUID NOT NULL REFERENCES users(id)
recipient_email     VARCHAR(255)
note_id             UUID REFERENCES notes(id)
group_note_id       UUID REFERENCES group_notes(id)
order_id            UUID REFERENCES orders(id)  -- links to unified order
gift_card_product_id UUID NOT NULL REFERENCES gift_card_products(id)
provider_id         UUID NOT NULL REFERENCES gift_card_providers(id)
external_tx_id      VARCHAR(255)  -- transaction ID from provider
value               DECIMAL(10,2) NOT NULL
currency_code       VARCHAR(3) NOT NULL
commission_amount   DECIMAL(10,2)
commission_rate     DECIMAL(5,4)  -- e.g., 0.1000 for 10%
status              gift_card_tx_status DEFAULT 'pending'
error_message       TEXT
delivered_at        TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `buyer_id`, `note_id`, `order_id`, `provider_id`, `status`, `created_at`

---

# 6. Shop / E-commerce

## product_categories

Hierarchical categories with self-referencing parent.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(100) NOT NULL
description         TEXT
image_url           VARCHAR(500)
parent_id           UUID REFERENCES product_categories(id) ON DELETE SET NULL
display_order       INTEGER DEFAULT 0
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `parent_id`, `is_active`

## vendors

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(255) NOT NULL
contact_name        VARCHAR(255)
contact_email       VARCHAR(255)
contact_phone       VARCHAR(50)
address             JSONB
notes               TEXT
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## products

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(255) NOT NULL
description         TEXT
slug                VARCHAR(255) UNIQUE NOT NULL
sku                 VARCHAR(100) UNIQUE
vendor_id           UUID REFERENCES vendors(id) ON DELETE SET NULL
base_price          DECIMAL(10,2) NOT NULL
sale_price          DECIMAL(10,2)
currency_code       VARCHAR(3) NOT NULL DEFAULT 'NGN'
weight_grams        INTEGER
width_cm            DECIMAL(6,2)
height_cm           DECIMAL(6,2)
depth_cm            DECIMAL(6,2)
status              product_status DEFAULT 'draft'
stock_quantity      INTEGER DEFAULT 0  -- total across all variants, or direct if no variants
low_stock_threshold INTEGER DEFAULT 10
metadata            JSONB DEFAULT '{}'  -- flexible extra attributes
country_availability JSONB DEFAULT '[]'  -- ["NG", "US", "GB"] or empty for all
is_featured         BOOLEAN DEFAULT false
display_order       INTEGER DEFAULT 0
deleted_at          TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `slug`, `sku`, `vendor_id`, `status`, `is_featured`, `created_at`

## product_category_assignments

Many-to-many: products to categories.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
product_id          UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE
category_id         UUID NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(product_id, category_id)
```

## product_images

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
product_id          UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE
image_url           VARCHAR(500) NOT NULL
alt_text            VARCHAR(255)
is_primary          BOOLEAN DEFAULT false
display_order       INTEGER DEFAULT 0
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `product_id`

## product_variants

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
product_id          UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE
name                VARCHAR(100) NOT NULL  -- e.g., "50ml", "Red", "Large"
sku                 VARCHAR(100) UNIQUE
price_adjustment    DECIMAL(10,2) DEFAULT 0  -- added to base_price
stock_quantity      INTEGER DEFAULT 0
weight_grams        INTEGER  -- override product weight if different
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `product_id`, `sku`

## inventory_stock_history

Audit log for every stock change.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
product_id          UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE
variant_id          UUID REFERENCES product_variants(id) ON DELETE CASCADE
quantity_change     INTEGER NOT NULL  -- positive for additions, negative for deductions
quantity_after      INTEGER NOT NULL  -- stock level after this change
reason              stock_change_reason NOT NULL
reference_id        VARCHAR(255)  -- order_id, adjustment note, etc.
admin_id            UUID REFERENCES users(id)  -- who made the change (null for automated)
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `product_id`, `variant_id`, `created_at`

---

# 7. Cart and Checkout

## carts

Unified cart that holds gift cards, shop products, and physical note fees.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
note_id             UUID REFERENCES notes(id)  -- the note this cart is attached to
group_note_id       UUID REFERENCES group_notes(id)
discount_code_id    UUID REFERENCES discount_codes(id)
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `user_id`, `note_id`

## cart_items

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
cart_id             UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE
item_type           cart_item_type NOT NULL
-- For shop products:
product_id          UUID REFERENCES products(id)
variant_id          UUID REFERENCES product_variants(id)
-- For gift cards:
gift_card_product_id UUID REFERENCES gift_card_products(id)
gift_card_value     DECIMAL(10,2)
-- Common:
quantity            INTEGER NOT NULL DEFAULT 1
unit_price          DECIMAL(10,2) NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `cart_id`, `item_type`

## orders

Unified order created at checkout.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id)
note_id             UUID REFERENCES notes(id)
group_note_id       UUID REFERENCES group_notes(id)
workspace_id        UUID REFERENCES workspaces(id)  -- v2
order_number        VARCHAR(20) UNIQUE NOT NULL  -- human-readable: JN-20260516-001
subtotal            DECIMAL(10,2) NOT NULL
shipping_cost       DECIMAL(10,2) DEFAULT 0
discount_amount     DECIMAL(10,2) DEFAULT 0
total               DECIMAL(10,2) NOT NULL
currency_code       VARCHAR(3) NOT NULL
discount_code_id    UUID REFERENCES discount_codes(id)
shipping_address    JSONB  -- recipient's delivery address
status              order_status DEFAULT 'pending'
payment_status      payment_status DEFAULT 'pending'
notes_internal      TEXT  -- admin internal notes
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `user_id`, `note_id`, `order_number`, `status`, `payment_status`, `created_at`

## order_items

Line items within an order.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
order_id            UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE
item_type           cart_item_type NOT NULL
product_id          UUID REFERENCES products(id)
variant_id          UUID REFERENCES product_variants(id)
gift_card_product_id UUID REFERENCES gift_card_products(id)
gift_card_value     DECIMAL(10,2)
quantity            INTEGER NOT NULL
unit_price          DECIMAL(10,2) NOT NULL
total_price         DECIMAL(10,2) NOT NULL
fulfillment_status  order_status DEFAULT 'pending'  -- tracked per item
tracking_number     VARCHAR(255)
carrier             VARCHAR(100)
shipped_at          TIMESTAMP
delivered_at        TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `order_id`, `item_type`, `fulfillment_status`

## payments

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
order_id            UUID NOT NULL REFERENCES orders(id)
user_id             UUID NOT NULL REFERENCES users(id)
provider            payment_provider NOT NULL
external_payment_id VARCHAR(255)  -- Paystack/Stripe transaction ID
amount              DECIMAL(10,2) NOT NULL
currency_code       VARCHAR(3) NOT NULL
status              payment_status DEFAULT 'pending'
provider_response   JSONB  -- full response from payment provider
refund_amount       DECIMAL(10,2)
refund_reason       TEXT
paid_at             TIMESTAMP
refunded_at         TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `order_id`, `user_id`, `external_payment_id`, `status`, `created_at`

---

# 8. Shipping

## shipping_zones

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(100) NOT NULL  -- e.g., "Lagos Metro", "Nigeria Nationwide", "International"
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## shipping_zone_countries

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
zone_id             UUID NOT NULL REFERENCES shipping_zones(id) ON DELETE CASCADE
country_code        VARCHAR(3) NOT NULL
state_or_region     VARCHAR(100)  -- null means entire country
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(zone_id, country_code, state_or_region)
```

## shipping_rates

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
zone_id             UUID NOT NULL REFERENCES shipping_zones(id) ON DELETE CASCADE
name                VARCHAR(100) NOT NULL  -- e.g., "Standard", "Express", "Same Day"
base_rate           DECIMAL(10,2) NOT NULL
per_kg_rate         DECIMAL(10,2) DEFAULT 0
free_above          DECIMAL(10,2)  -- free shipping above this order value
estimated_days_min  INTEGER
estimated_days_max  INTEGER
currency_code       VARCHAR(3) NOT NULL
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

---

# 9. Discounts

## discount_codes

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
code                VARCHAR(50) UNIQUE NOT NULL
discount_type       discount_type NOT NULL
value               DECIMAL(10,2) NOT NULL  -- percentage or fixed amount
min_order_value     DECIMAL(10,2)
max_discount_amount DECIMAL(10,2)  -- cap for percentage discounts
applicable_to       JSONB  -- {product_ids: [], category_ids: []} or null for all
usage_limit_total   INTEGER  -- max times this code can be used overall
usage_limit_per_user INTEGER DEFAULT 1
usage_count         INTEGER DEFAULT 0
starts_at           TIMESTAMP
expires_at          TIMESTAMP
is_active           BOOLEAN DEFAULT true
created_by          UUID REFERENCES users(id)  -- admin who created
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## discount_usage

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
discount_code_id    UUID NOT NULL REFERENCES discount_codes(id) ON DELETE CASCADE
user_id             UUID NOT NULL REFERENCES users(id)
order_id            UUID NOT NULL REFERENCES orders(id)
amount_discounted   DECIMAL(10,2) NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `discount_code_id`, `user_id`

---

# 10. Physical Note Delivery

## delivery_partners

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(255) NOT NULL
api_endpoint        VARCHAR(500)
api_key_encrypted   TEXT
pricing             JSONB  -- {printed: {base: 5.00, currency: "USD"}, handwritten: {base: 15.00}}
supported_regions   JSONB  -- ["NG", "US", "GB"]
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## physical_delivery_orders

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID REFERENCES notes(id)
group_note_id       UUID REFERENCES group_notes(id)
order_id            UUID NOT NULL REFERENCES orders(id)
delivery_partner_id UUID REFERENCES delivery_partners(id)
delivery_type       physical_delivery_type NOT NULL
recipient_name      VARCHAR(255) NOT NULL
delivery_address    JSONB NOT NULL
status              physical_delivery_status DEFAULT 'ordered'
tracking_number     VARCHAR(255)
failure_reason      TEXT
cost                DECIMAL(10,2) NOT NULL
currency_code       VARCHAR(3) NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `note_id`, `order_id`, `status`, `created_at`

## delivery_status_history

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
delivery_order_id   UUID NOT NULL REFERENCES physical_delivery_orders(id) ON DELETE CASCADE
status              physical_delivery_status NOT NULL
notes               TEXT
updated_by          UUID REFERENCES users(id)  -- admin who updated
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `delivery_order_id`

---

# 11. Design Assets

## design_assets

Backgrounds, patterns, illustrations, and textures.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
asset_type          asset_type NOT NULL
name                VARCHAR(100) NOT NULL
value               VARCHAR(500) NOT NULL  -- hex code for solid_color, R2 URL for images
thumbnail_url       VARCHAR(500)
display_order       INTEGER DEFAULT 0
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `asset_type`, `is_active`

## fonts

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(100) NOT NULL
font_family         VARCHAR(255) NOT NULL  -- CSS font-family value
font_file_url       VARCHAR(500)  -- R2 URL for custom fonts
google_font_name    VARCHAR(255)  -- if using Google Fonts
preview_text        VARCHAR(255) DEFAULT 'The quick brown fox'
display_order       INTEGER DEFAULT 0
is_active           BOOLEAN DEFAULT true
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## note_templates

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(255) NOT NULL
occasion            VARCHAR(50) NOT NULL  -- birthday, anniversary, thank_you, etc.
message_starter     TEXT  -- suggested opening message
customization       JSONB NOT NULL  -- same structure as notes.customization
thumbnail_url       VARCHAR(500)
display_order       INTEGER DEFAULT 0
status              VARCHAR(20) DEFAULT 'active'  -- active, draft, hidden
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `occasion`, `status`

---

# 12. Notifications

## notifications

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
type                notification_type NOT NULL
title               VARCHAR(255) NOT NULL
body                TEXT
data                JSONB  -- {note_id, group_note_id, win_id, order_id, etc.}
is_read             BOOLEAN DEFAULT false
read_at             TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `user_id`, `is_read`, `type`, `created_at`

## notification_preferences

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE
note_received_email     BOOLEAN DEFAULT true
reaction_email          BOOLEAN DEFAULT false
response_email          BOOLEAN DEFAULT true
group_invite_email      BOOLEAN DEFAULT true
group_published_email   BOOLEAN DEFAULT true
delivery_update_email   BOOLEAN DEFAULT true
win_reaction_email      BOOLEAN DEFAULT false
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

---

# 13. Content Moderation

## flags_reports

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
reporter_id         UUID NOT NULL REFERENCES users(id)
note_id             UUID REFERENCES notes(id)
win_id              UUID REFERENCES wins(id)
reason              flag_reason NOT NULL
details             TEXT  -- freeform details for 'other' reason
status              flag_status DEFAULT 'pending'
resolved_by         UUID REFERENCES users(id)  -- admin who resolved
resolution_action   moderation_action
resolution_notes    TEXT
resolved_at         TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()

CHECK (note_id IS NOT NULL OR win_id IS NOT NULL)
```

Indexes: `reporter_id`, `note_id`, `win_id`, `status`, `created_at`

## content_filter_results

Automated content filtering log.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
note_id             UUID REFERENCES notes(id)
win_id              UUID REFERENCES wins(id)
filter_type         VARCHAR(50) NOT NULL  -- profanity, hate_speech, etc.
matched_terms       JSONB  -- what triggered the filter
action_taken        VARCHAR(20) NOT NULL  -- held, auto_blocked
reviewed_by         UUID REFERENCES users(id)  -- admin who reviewed
review_result       VARCHAR(20)  -- approved, rejected
reviewed_at         TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
```

---

# 14. Admin

## admin_action_logs

Audit trail for all admin actions.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
admin_id            UUID NOT NULL REFERENCES users(id)
action              VARCHAR(100) NOT NULL  -- 'suspend_user', 'delete_note', 'update_order', etc.
target_type         VARCHAR(50) NOT NULL  -- 'user', 'note', 'order', 'product', etc.
target_id           UUID NOT NULL
details             JSONB  -- action-specific context
reason              TEXT
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `admin_id`, `action`, `target_type`, `target_id`, `created_at`

## admin_internal_notes

Freeform notes admins can attach to any entity.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
admin_id            UUID NOT NULL REFERENCES users(id)
target_type         VARCHAR(50) NOT NULL  -- 'user', 'note', 'order', etc.
target_id           UUID NOT NULL
content             TEXT NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `target_type`, `target_id`

## email_templates

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(100) NOT NULL  -- 'note_delivery', 'welcome', 'password_reset', etc.
subject_template    VARCHAR(500) NOT NULL
html_content        TEXT NOT NULL
placeholder_vars    JSONB  -- [{name, description}] documentation of available vars
status              VARCHAR(20) DEFAULT 'active'  -- active, draft
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## social_media_connections

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
platform            VARCHAR(50) NOT NULL  -- 'instagram', 'twitter', 'facebook'
access_token_encrypted TEXT
refresh_token_encrypted TEXT
account_name        VARCHAR(255)
account_id          VARCHAR(255)
status              VARCHAR(20) DEFAULT 'active'  -- active, error, revoked
auto_post_enabled   BOOLEAN DEFAULT true
last_post_at        TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

## platform_settings

Key-value store for global configuration.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
key                 VARCHAR(100) UNIQUE NOT NULL
value               TEXT NOT NULL
description         TEXT
updated_by          UUID REFERENCES users(id)
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Default entries:

```
max_note_length: 5000
max_audio_duration_secs: 60
max_upload_size_mb: 10
signups_open: true
maintenance_mode: false
```

## feature_flags

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
key                 VARCHAR(100) UNIQUE NOT NULL
is_enabled          BOOLEAN DEFAULT false
description         TEXT
updated_by          UUID REFERENCES users(id)
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Default entries:

```
group_notes_enabled: true
audio_notes_enabled: true
gift_store_enabled: true
shop_enabled: true
physical_delivery_enabled: true
wins_enabled: true
scheduled_sending_enabled: true
social_media_posting_enabled: true
```

---

# 15. Analytics Support

## search_query_logs

Tracking what users search on the public wall.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID REFERENCES users(id)  -- null for anonymous
query               VARCHAR(500) NOT NULL
filters_applied     JSONB  -- {tags, date_range, sort}
results_count       INTEGER
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `created_at`, `query`

## analytics_events

General-purpose event tracking for platform analytics.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
user_id             UUID REFERENCES users(id)
event_name          VARCHAR(100) NOT NULL  -- 'note_created', 'note_sent', 'gift_added', etc.
event_data          JSONB
session_id          VARCHAR(100)
country_code        VARCHAR(3)
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `event_name`, `user_id`, `created_at`

*Note: If using PostHog for analytics, this table may be redundant. Include it as a fallback for custom analytics queries.*

---

# 16. Teams / Workspaces (v2)

## workspaces

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
name                VARCHAR(255) NOT NULL
slug                VARCHAR(100) UNIQUE NOT NULL  -- URL-friendly identifier
logo_url            VARCHAR(500)
brand_color         VARCHAR(7)  -- hex code
owner_id            UUID NOT NULL REFERENCES users(id)  -- who created the workspace
subscription_plan   VARCHAR(50)  -- 'basic', 'premium'
subscription_status VARCHAR(20) DEFAULT 'active'
max_seats           INTEGER
gift_budget_total   DECIMAL(10,2) DEFAULT 0
gift_budget_remaining DECIMAL(10,2) DEFAULT 0
gift_budget_per_employee DECIMAL(10,2)  -- per-employee per-period limit
gift_budget_period  VARCHAR(20)  -- 'monthly', 'quarterly', 'annual'
allow_public_wall   BOOLEAN DEFAULT false  -- can notes be published to public wall
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `slug`, `owner_id`

## workspace_members

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
workspace_id        UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE
user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE
role                workspace_role DEFAULT 'member'
job_title           VARCHAR(255)
department          VARCHAR(255)
work_phone          VARCHAR(50)
delivery_address    JSONB  -- work address for physical deliveries
gift_budget_used    DECIMAL(10,2) DEFAULT 0
gift_budget_period_start TIMESTAMP  -- tracks current period
joined_at           TIMESTAMP DEFAULT NOW()
created_at          TIMESTAMP DEFAULT NOW()
updated_at          TIMESTAMP DEFAULT NOW()

UNIQUE(workspace_id, user_id)
```

Indexes: `workspace_id`, `user_id`, `role`, `department`

## workspace_invitations

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
workspace_id        UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE
invited_by          UUID NOT NULL REFERENCES users(id)
email               VARCHAR(255) NOT NULL
role                workspace_role DEFAULT 'member'
token               VARCHAR(255) UNIQUE NOT NULL
status              workspace_invite_status DEFAULT 'pending'
expires_at          TIMESTAMP NOT NULL
accepted_at         TIMESTAMP
created_at          TIMESTAMP DEFAULT NOW()

UNIQUE(workspace_id, email)
```

Indexes: `workspace_id`, `email`, `token`, `status`

## workspace_budget_usage

Tracks gift budget usage per employee per period.

```
id                  UUID PRIMARY KEY DEFAULT gen_random_uuid()
workspace_id        UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE
user_id             UUID NOT NULL REFERENCES users(id)
order_id            UUID NOT NULL REFERENCES orders(id)
amount              DECIMAL(10,2) NOT NULL
period_start        TIMESTAMP NOT NULL
period_end          TIMESTAMP NOT NULL
created_at          TIMESTAMP DEFAULT NOW()
```

Indexes: `workspace_id`, `user_id`, `period_start`

---

# Table Count Summary

| Group | Tables | Count |
| --- | --- | --- |
| Core/Auth | users, sessions, accounts, email_verification_tokens, password_reset_tokens | 5 |
| Notes | notes, note_recipients, note_tags, note_deliveries, note_reactions, note_responses, pinned_notes | 7 |
| Group Notes | group_notes, group_note_contributors | 2 |
| Profiles/Wins | user_profile_settings, wins, win_tags, win_reactions | 4 |
| Gift Cards | gift_card_providers, gift_card_provider_countries, gift_card_products, gift_card_transactions | 4 |
| Shop | product_categories, vendors, products, product_category_assignments, product_images, product_variants, inventory_stock_history | 7 |
| Cart/Checkout | carts, cart_items, orders, order_items, payments | 5 |
| Shipping | shipping_zones, shipping_zone_countries, shipping_rates | 3 |
| Discounts | discount_codes, discount_usage | 2 |
| Physical Delivery | delivery_partners, physical_delivery_orders, delivery_status_history | 3 |
| Design Assets | design_assets, fonts, note_templates | 3 |
| Notifications | notifications, notification_preferences | 2 |
| Moderation | flags_reports, content_filter_results | 2 |
| Admin | admin_action_logs, admin_internal_notes, email_templates, social_media_connections, platform_settings, feature_flags | 6 |
| Analytics | search_query_logs, analytics_events | 2 |
| Teams (v2) | workspaces, workspace_members, workspace_invitations, workspace_budget_usage | 4 |
| **Total** |  | **61** |