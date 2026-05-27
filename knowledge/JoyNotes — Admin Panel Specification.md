# JoyNotes — Admin Panel Specification

**Version:** 1.0

**Last Updated:** May 15, 2026

**Parent Document:** JoyNotes PRD

---

The admin panel is a separate interface used by the JoyNotes operations team to manage the entire platform. It shares the same backend API as the consumer app but is a distinct frontend gated by admin roles.

---

# 1. Admin Dashboard / Overview

The admin landing page. At-a-glance health of the platform.

**Key Metrics Displayed:**

- Total users (with daily/weekly/monthly sign-up trends)
- Total notes sent (with trend)
- Total notes published vs pending
- Total gift cards sold and revenue earned
- Total shop products sold and revenue earned
- Total physical delivery orders and status breakdown
- Active flagged notes awaiting review
- Active filter holds awaiting review

**Recent Activity Feed:**

- Last 20–30 platform events — new sign-ups, notes published, flags raised, gift cards purchased, shop orders placed.
- Each event is timestamped and links to the relevant detail view.

---

# 2. User Management

## 2.1 User List View

- Paginated, searchable, filterable list of all users.
- **Search by:** name, email, or username.
- **Filter by:** status (active, suspended, banned), date range (signed up between X and Y), whether they have a public profile.
- **Sort by:** sign-up date, notes sent count, or last active date.

## 2.2 User Detail View

When an admin clicks into a user:

**Profile Information:**

- Full name, email, display name, bio, profile photo, sign-up date, last active date.

**Account Status:**

- Current status (active, suspended, banned).
- Ability to change status with a required reason.

**Activity Summary:**

- Notes sent, notes received, group notes organized, group notes contributed to.
- Wins posted.
- Gift cards purchased (count and total value).
- Shop products purchased (count and total value).
- Flags received against their notes.
- Flags they have submitted.

**Admin Action Log:**

- History of admin actions taken on this account — who suspended them, when, why.

**Internal Admin Notes:**

- Freeform notes attached to the user (e.g., "Warned about inappropriate content on 2026-05-10").
- Each note shows the admin who wrote it and the timestamp.

**Quick Links:**

- View their sent notes, received notes, and Wins directly.

---

# 3. Content Moderation

## 3.1 Moderation Queue

Two sources feed into the queue:

1. **User flags** — submitted by users from the public wall or received notes.
2. **Automated filter holds** — triggered by profanity/hate speech detection.

Each item in the queue shows:

- The note content (message, customization preview).
- Who sent it and who it was sent to.
- Flag reason (if user-flagged) or filter trigger details (if automated).
- Date flagged.
- Reporter details (if user-flagged).

## 3.2 Admin Actions on Flagged Notes

| Action | Description |
| --- | --- |
| Dismiss flag | Note stays public, flag is resolved |
| Hide from public wall | Note remains in sender's dashboard but removed from wall and recipient's public profile |
| Delete note entirely | Removed everywhere |
| Warn sender | Send notification about content guidelines |
| Suspend sender | Immediate account suspension |

Every action is logged with: the admin who took it, timestamp, and optional reason.

## 3.3 Moderation History

- Log of all moderation actions taken.
- Searchable and filterable by admin, action type, date range.
- Important for accountability and identifying repeat offenders.

---

# 4. Notes Management

## 4.1 Notes List View

All notes on the platform — not just flagged ones. Used for support cases.

- **Search by:** sender, recipient, keywords in message, or note ID.
- **Filter by:** status (published, draft, scheduled, pending checkout, hidden, deleted), type (individual, group), date range, whether gifts were attached.

## 4.2 Note Detail View

- Full note content and customization.
- Sender and recipient details.
- Delivery status per channel (email sent, WhatsApp link generated, social media posted).
- Gift card details if attached (what was purchased, delivery status, transaction ID).
- Shop product details if attached (items, order status).
- Physical delivery status if applicable.
- Flag history on this note.
- Reactions and responses.

---

# 5. Gift Card and Vendor Management

## 5.1 Provider Management

- List of all integrated gift card providers (Tremendous, Runa, future additions).
- Per provider: API credentials (stored securely, displayed masked), status (active, inactive, error), supported countries, last health check result, total transactions processed.
- **Actions:** Add, edit, deactivate, or remove providers.

## 5.2 Catalog Curation

- Browse the full gift card catalog pulled from all providers.
- **Filter by:** country, category, provider, price range.
- Per gift card: toggle visibility (show/hide in user-facing store), set as featured, assign to categories, set display order.
- Override display name or description if the provider's naming is unclear.

## 5.3 Country Configuration

- List of supported countries.
- Per country: which providers serve this country, which gift cards are available, default currency, status (active or coming soon).

## 5.4 Transaction Log

- Every gift card purchase on the platform.
- **Details:** Transaction ID, buyer (sender), recipient, gift card name and value, provider used, purchase status (pending, completed, failed, refunded), commission earned, timestamps.
- **Filter by:** date, status, provider, country, amount.
- **Exportable** as CSV for financial reconciliation.

## 5.5 Commission Reporting

- Aggregate commission earned per provider, per country, per time period.
- Detailed view for finance purposes.

---

# 6. JoyNotes Shop Management

## 6.1 Product Catalog Management

**Product List View:**

- All products with thumbnail, name, category, price, stock status, and visibility.
- Search and filter by category, status (active, draft, out of stock, archived), and price range.

**Creating/Editing a Product:**

| Field | Description |
| --- | --- |
| Product Name | Display name shown to users |
| Description | Rich text with basic formatting |
| Product Images | Multiple images (primary + gallery), stored on R2, drag to reorder |
| Category | One or more categories |
| Base Price | Default price |
| Sale Price | Optional, for promotions |
| SKU | Internal stock keeping unit code |
| Variants | Size, color, type — each with own price adjustment, SKU, and stock quantity |
| Stock Quantity | Per variant (or per product if no variants) |
| Weight & Dimensions | For shipping cost calculation |
| Status | Draft, Active, Out of Stock, Archived |
| Country/Region Visibility | Which regions this product is available in |
| Tags | Internal organization |

## 6.2 Category Management

- Create, edit, reorder, and delete product categories.
- Each category: name, description, image/icon, display order, status (active/hidden).
- **Supports sub-categories** via parent category (e.g., "Fragrances > For Her", "Fragrances > For Him").

## 6.3 Inventory Management

**Stock Overview Dashboard:**

- Products by stock level.
- Low stock alerts (configurable threshold, e.g., below 10 units).
- Out of stock items.
- Total inventory value.

**Stock Adjustments:**

- Manually add or remove stock with a reason (new shipment, damaged goods, inventory correction).
- Every stock change is tracked: timestamp, quantity change, reason, admin who made the change.

## 6.4 Shop Order Management

Separate from physical note delivery orders but displayed alongside them.

Each shop order shows:

- Order ID, buyer (sender), recipient name and shipping address.
- Items ordered (products, variants, quantities).
- Order total and payment status.
- Order status: Pending → Confirmed → Processing → Shipped → Delivered → Cancelled/Refunded.
- Tracking number and carrier (if applicable).
- Associated note (link to the note this gift was attached to).
- Timestamps for each status change.

**Admin Actions on Orders:**

- Confirm order.
- Update status as it progresses.
- Add tracking information.
- Cancel order (triggers refund flow).
- Process refund (partial or full).
- Add internal notes.

**Notifications to Sender:**

- Triggered on key status changes: confirmed, shipped (with tracking), delivered, issues.

## 6.5 Shipping Configuration

**Shipping Zones:**

- Define geographic regions and assign shipping rates.
- Per zone: flat rate, weight-based rates, or free shipping above a threshold.

**Shipping Methods:**

- Per zone: standard, express, same-day (if available in certain areas).

**Free Shipping Rules:**

- Configurable thresholds (e.g., free shipping on orders over ₦20,000 in Lagos).

## 6.6 Promotions and Discounts

- Create discount codes: percentage off or fixed amount off.
- **Conditions:** minimum order value, specific products/categories only, usage limit (per code or per user), expiry date.
- Track usage: who used each code, when, on which order.

## 6.7 Returns and Refunds

- Set return window (e.g., 7 days after delivery).
- Define non-returnable categories (perishable items like flowers or food).
- Admin reviews return request, approves or denies, initiates refund via Paystack/Stripe.

## 6.8 Vendor/Supplier Management

For sourcing from multiple suppliers (florist in Lagos, chocolate maker in Abuja, perfumer in London).

- Vendor profiles with contact details.
- Which products come from which vendor.
- Purchase orders to vendors.
- Vendor payment tracking.

*Note: Keep simple for v1 — vendor field on each product for internal reference. Build full vendor management only when working with 5+ vendors.*

## 6.9 Shop Analytics

- Total shop revenue per period.
- Best-selling products.
- Revenue by category.
- Average order value.
- Order fulfillment rate and average time to ship.
- Return/refund rate.
- Stock turnover rate.
- Revenue split: gift cards vs shop products.

---

# 7. Physical Note Delivery Management

## 7.1 Order Queue

- All physical note delivery orders (printed and handwritten).
- Each order: order ID, sender details, recipient name and delivery address, delivery type (printed or handwritten), associated note (link), payment status, fulfillment status, tracking info, timestamps.

## 7.2 Status Management

- Admins update fulfillment status: Ordered → In Production → Shipped → Delivered → Failed.
- Each status change logged with timestamp and admin.
- Failed deliveries flagged with reason (wrong address, refused, damaged) and trigger sender notification.

## 7.3 Delivery Partner Configuration

- Partner details, API credentials (if applicable), pricing per delivery type, supported regions.

---

# 8. Content and Customization Management

## 8.1 Backgrounds

- Upload, view, edit, delete background assets.
- **Types:** solid colors (hex codes), patterns (image files), illustrations (image files).
- Each asset: name, thumbnail preview, asset file (on R2), category/type, display order, status (active/hidden).
- Bulk upload support.

## 8.2 Paper Textures

- Same management pattern as backgrounds.
- Upload texture overlay images, set display order, toggle active/hidden.

## 8.3 Fonts

- Upload custom font files or reference Google Fonts by name.
- Each font: name, preview text, font file or Google Fonts identifier, display order, status.

## 8.4 Templates

- Create and manage note templates.
- Each template: name, occasion category, message starter text, pre-configured visual design (references to background, texture, font), thumbnail preview, display order, status (active/draft/hidden).

---

# 9. Analytics and Reporting

## 9.1 Platform Metrics Dashboard

- **Users:** total, DAU, WAU, MAU, sign-up trends.
- **Notes:** total sent, daily send rate, completion rate, group notes created, avg contributors per group.
- **Engagement:** reactions per note avg, response rate, Wins posted.
- **Revenue:** gift card sales and commission, shop product sales, physical delivery revenue, total revenue over time.
- **Public Wall:** page views, search queries, most viewed notes.

## 9.2 Conversion Funnels

- Sign-up started → completed.
- Note creation started → sent.
- Note sent → gift attached.
- Recipient received note → claimed profile.
- Group note invite sent → contribution received.

## 9.3 Geographic Dashboard

- Users by country, notes by country, gift card sales by country, shop sales by country.

## 9.4 Export

- Export any report or dataset as CSV for external analysis.

---

# 10. System Configuration

## 10.1 Email Templates

- Manage HTML email templates: note delivery, notifications, welcome, password reset.
- Each template: name/purpose, HTML content with placeholder variables, subject line template, status (active/draft).
- Preview with sample data.

## 10.2 Social Media Configuration

- API credentials for JoyNotes' social media accounts (Instagram, Twitter/X, Facebook).
- Connection status (connected, error, revoked).
- Posting preferences: auto-post all notes, only featured, or disabled.

## 10.3 Platform Settings

- Maximum note message length.
- Maximum audio note duration.
- Maximum file upload size for custom backgrounds.
- Supported image formats.
- Sign-ups: open or invite-only.
- Maintenance mode toggle.

## 10.4 Feature Flags

- Key-value toggles for features.
- Examples: `group_notes_enabled`, `audio_notes_enabled`, `gift_store_enabled`, `shop_enabled`, `physical_delivery_enabled`, `wins_enabled`.
- Each flag: name, description, current value (on/off), last modified timestamp, admin who modified.

---

# 11. Admin Roles and Access

| Role | Access |
| --- | --- |
| Super Admin | Full access to everything including system configuration, feature flags, and managing other admins. Initially the founder only. |
| Admin | User management, content moderation, notes management, shop management, delivery management, content/customization management, analytics. Cannot modify system config or feature flags. |
| Support Agent | User detail view (read-only), notes management (read-only with ability to escalate flags), delivery status updates. Cannot suspend users, delete content, or access analytics. |

---

# 12. Admin-Specific Data Requirements

The following data entities are required specifically for admin functionality (beyond the core consumer app tables):

- **Admin action log** — who did what, to whom, when, with reason.
- **Internal admin notes** — freeform notes attached to any entity (user, note, order).
- **Flags/reports table** — reporter, note, reason, status, resolution.
- **Gift card providers** — API credentials, status, supported countries.
- **Gift card products/catalog** — cached from API with admin overrides.
- **Country configuration** — supported countries, providers, currencies.
- **Gift card transactions** — full purchase log with commission tracking.
- **Shop products** — full product catalog with variants and inventory.
- **Product categories** — hierarchical with sub-category support.
- **Product images** — multiple per product.
- **Inventory/stock history** — every stock change tracked.
- **Shop orders + order items** — order management with status history.
- **Shipping zones and rates** — region-based shipping configuration.
- **Discount codes** — with usage tracking.
- **Vendors/suppliers** — source tracking for products.
- **Physical delivery orders** — note printing/handwriting fulfillment.
- **Delivery status history** — tracking each status change.
- **Delivery partners** — fulfillment partner configuration.
- **Design assets** — backgrounds, textures (by type).
- **Fonts** — font library.
- **Templates** — note templates by occasion.
- **Email templates** — notification/delivery email management.
- **Social media connections** — API credential management.
- **Platform settings** — key-value configuration.
- **Feature flags** — key-value with metadata.
- **Search query logs** — what users search on the public wall.
- **Admin roles/permissions** — role-based access control.