# Thirdnod — Product Requirements Document (PRD)

**Version:** 1.0

**Last Updated:** May 15, 2026

**Status:** Draft — Pending Approval

**Author:** Founder

---

# 1. Product Overview

## 1.1 What is Thirdnod?

Thirdnod is a web application that enables people to create, customize, and publicly share appreciation notes for others. Users craft personalized digital notes with custom backgrounds, fonts, and textures, optionally attach gift cards from a global marketplace, and deliver them to recipients via email, WhatsApp, SMS, or social media. All notes are published to a public Wall of Gratitude where anyone can browse, search, and be inspired by the appreciation others are sharing.

## 1.2 Mission

To normalize public appreciation and make expressing gratitude a visible, celebrated act — not something people only do privately or forget to do at all.

## 1.3 Core Value Proposition

- **For senders:** A beautiful, intentional way to appreciate someone that goes beyond a text message — with the option to attach real gifts.
- **For recipients:** A public, shareable moment of recognition they can treasure, display, and revisit.
- **For the public:** A wall of real human gratitude that restores faith in people.

## 1.4 Target Audience

- Individuals who want to appreciate friends, family, colleagues, or partners publicly.
- Gift-givers looking for a more personal, meaningful delivery experience.
- Organizations and teams wanting to foster a culture of recognition (Version 2).

---

# 2. Product Workflow — End to End

## 2.1 The Core Flow (Example: John appreciating Sandra)

1. **Sign In** — John signs into Thirdnod and lands on his personal dashboard.
2. **Dashboard** — John sees a list of all notes he has previously sent, along with drafts and group notes he's organizing. He presses "Create New Note."
3. **Note Creator** — John lands on the note creation page, which features a split-pane layout: the left side contains a multi-tab form (Recipient, Message, Gifts) and the right side is a live preview pane showing the note as it will appear to Sandra.
4. **Recipient Tab** — John fills in Sandra's details: her name (required), email address (optional), and social media handles (optional). He can also select the option to send a printed or handwritten physical copy, which prompts him to enter Sandra's phone number and delivery address.
5. **Message Tab** — John writes his appreciation message to Sandra. As he types, the live preview pane updates in real time. John can also add a short summary of his message in a few words.
6. **Gift Tab** — John browses an in-app gift card store, filtered by Sandra's country/region, and adds items to a cart. Gift cards are sourced from integrated third-party providers (e.g., Tremendous, Runa) and span global brands and local vendors.
7. **Live Preview Pane** — John customizes the visual design of the note: background (solid colors, patterns, illustrations, or custom image upload), paper texture, and font selection. All system assets are preloaded and managed from the admin panel.
8. **Send** — If the note has no physical copy or gifts, it publishes immediately and is saved to John's dashboard. If physical delivery or gifts are included, John is redirected to a checkout page to complete payment before the note is published.

---

# 3. Detailed Feature Specifications

## 3.1 Authentication and Accounts

**Sign Up / Sign In**

- Email and password registration.
- Social login via Google and Apple.
- Email verification on sign-up.
- Password reset via email link.
- Session management with secure token-based authentication.

**User Account**

- Each user has a single account that serves both personal use and (in v2) workspace memberships.
- Account data includes: display name, full name, email, password, profile photo, and optional bio.

---

## 3.2 User Dashboard

The dashboard is the user's home screen after login. It provides an overview of all their Thirdnod activity.

**Sent Notes List**

- Displays all notes the user has sent, ordered by most recent.
- Each note card shows: recipient name, summary/preview of the message, date sent, delivery status (published, pending checkout, pending physical delivery), and whether gifts were attached.
- Quick actions on each note: view, share, duplicate, and download as PNG.

**Drafts**

- Notes that were started but not sent are saved as drafts automatically.
- Users can resume drafts at any time.

**Group Notes (Organized by User)**

- A section showing group notes the user has initiated.
- Shows the number of contributors, submission deadline, and status (collecting, published).

**Group Notes (Contributed To)**

- A section showing group notes the user has contributed to but did not organize.

**Received Notes**

- A list of notes others have sent to the user (matched by email or claimed by the user).
- Users can react to and respond to received notes from here.

**Quick Stats**

- Total notes sent, total notes received, total gift cards sent.

---

## 3.3 Note Creator — Split Pane Layout

The note creator is the core product experience. It consists of a left-side form and a right-side live preview.

### 3.3.1 Left Pane — Form Tabs

**Tab 1: Recipient**

| Field | Required | Description |
| --- | --- | --- |
| Recipient Name | Yes | Full name of the person being appreciated |
| Email Address | No | Used for email delivery of the note |
| Instagram Handle | No | Used for social media tagging |
| Twitter/X Handle | No | Used for social media tagging |
| Facebook Profile | No | Used for social media tagging |
| Send Physical Copy | No | Toggle — if enabled, shows additional fields below |
| Phone Number | Conditional | Required if physical copy is selected |
| Delivery Address | Conditional | Required if physical copy is selected |

If "Send Physical Copy" is toggled on, the user chooses between a printed copy or a handwritten note (fulfilled by the Thirdnod team or a partner service).

**Tab 2: Message**

| Field | Required | Description |
| --- | --- | --- |
| Message Body | Yes | The full appreciation message. Rich text input supporting basic formatting (bold, italic, line breaks). Renders in real time on the preview pane. |
| Summary | No | A short tagline or summary (max 150 characters) displayed on the public wall card and in notification previews. |
| Tags | No | User-defined tags (e.g., #birthday, #friendship, #colleague) used for filtering on the public wall. |

**Tab 3: Gifts**

Displays a browsable gift card store within the note creator. Gift cards are sourced from third-party API providers and filtered by the recipient's country/region. Users can browse categories, search, and add multiple gift cards to a cart. Cart summary shows total cost before proceeding. Gift cards are delivered digitally to the recipient as part of the note delivery.

### 3.3.2 Right Pane — Live Preview

The live preview pane renders the note in real time as the user fills in the form and customizes the design.

**Customization Options:**

| Option | Description |
| --- | --- |
| Background | Choose from: solid colors, patterns, illustrations, or upload a custom image. System assets are managed from the admin panel. |
| Paper Texture | An overlay texture applied on top of the background to give a paper-like feel. Multiple texture options available from the system library. |
| Font | Select from a library of preloaded fonts. The font applies to the message body and recipient name on the note. |
| Layout | Future consideration — allow users to choose from multiple layout templates. |

The preview updates instantly as the user types or changes customization settings. The preview represents exactly what the recipient and public wall will display.

---

## 3.4 Note Publishing and Delivery

When the user presses "Send," the following logic determines the flow:

**Scenario A: Digital-only note (no physical copy, no gifts)**

- The note publishes immediately.
- It appears on the public Wall of Gratitude.
- It is saved to the sender's dashboard under "Sent Notes."
- Delivery notifications are triggered based on the recipient details provided.

**Scenario B: Note with physical copy and/or gifts**

- The user is redirected to a checkout page.
- The checkout page displays: gift card items and costs, physical delivery fee (if applicable), and total amount.
- Payment is processed via Paystack (for Nigerian users / African markets) or Stripe (for international users).
- Upon successful payment, the note publishes and delivery notifications are triggered.
- Physical copy orders enter the fulfillment queue (managed via the admin panel).
- Gift cards are purchased and delivered via the third-party API.

**Delivery Channels:**

| Channel | Behavior |
| --- | --- |
| Email | The note is delivered directly to the recipient's email with a beautifully formatted email containing the note preview and a link to the full note on Thirdnod. |
| Social Media (Thirdnod Account) | The note is automatically posted on Thirdnod' official social media accounts (Instagram, Twitter/X, Facebook), tagging the recipient if their handles were provided. |
| WhatsApp | A shareable link is generated (e.g., [thirdnod.com/n/abc123](http://thirdnod.com/n/abc123)). A WhatsApp deep link opens on the sender's device, prefilled with a message and the note link. The message comes from the sender's own WhatsApp number. |
| SMS | An SMS deep link opens the sender's native messaging app, prefilled with the recipient's phone number, a short message, and the note link. The SMS comes from the sender's own number. |
| Phone Number (Notification Only) | If a phone number is provided but physical delivery is not selected, used solely for notification that a note is waiting. Includes a short preview and link. Uses deep link (sender-initiated) approach initially; automated SMS via Twilio considered for later. |

---

## 3.5 Sent Notes — Post-Send Actions

After a note is sent, the sender can perform the following actions from their dashboard:

- **View** — Open and read the note as it appears publicly.
- **Share** — Generate a shareable link, or share directly to social platforms via native share sheet.
- **Download as PNG** — Generate and download a high-quality image of the note.
- **Duplicate** — Create a copy of the note as a new draft, pre-filled with the same message and customization, but with a blank recipient.

---

## 3.6 Group Notes

Group Notes allow multiple people to contribute individual appreciation notes to a single recipient, bundled together as a collection.

**Organizer Flow (John starts a Group Note for Sandra):**

1. John creates a new Group Note from his dashboard.
2. He sets the recipient (Sandra) and her details — same fields as a standard note recipient tab.
3. John writes his own individual note with his own message, background, font, and customization.
4. John sets a submission deadline — after this date, no new contributions can be added.
5. John optionally adds a cover card — a shared message that appears as the first card in the collection.
6. John generates an invite link.
7. John shares the invite link with friends via WhatsApp, SMS, email, or by copying the link.
8. John has a management view where he can: see all contributions as they arrive, reorder the cards, remove inappropriate contributions, toggle between "open" and "closed" mode, and publish when ready.

**Contributor Flow (David receives the invite link):**

1. David clicks the invite link and lands on a focused contribution page.
2. David does NOT need a Thirdnod account to contribute — he enters his name and writes his message.
3. David customizes his individual card independently — his own background, texture, font, and message.
4. David optionally uploads a photo of himself with the recipient to personalize the card.
5. David submits his contribution. If "open," it's added immediately. If "closed," it goes to John for approval.

**Recipient Experience:**

- Sandra receives the Group Note as a single notification/delivery.
- On the public wall and her profile, it appears as one entry with a visual indicator (e.g., "Group Note — 8 people appreciated Sandra").
- When opened, she sees a swipeable carousel of individual cards, starting with the cover card, followed by each contributor's card.
- Sandra can react to each individual card separately.

---

## 3.7 Note Reactions and Responses

Once a recipient receives a note, they can interact with it:

- **Reactions** — A set of emoji reactions that the recipient can apply. Visible publicly on the note.
- **Response** — The recipient can write a short thank-you response back to the sender. Visible on the note publicly as a reply below the original note.
- **For Group Notes** — Reactions and responses can be applied to individual cards within the group.

---

## 3.8 Public Wall of Gratitude

The Wall of Gratitude is a publicly accessible page (no login required) where all published notes are displayed.

**Display:**

- Notes in a masonry/card layout, similar to Pinterest.
- Each card shows: recipient name, sender name (or anonymous), summary/tagline, visual preview, tags, date published, reaction count, and Group Note indicator if applicable.
- Clicking a card opens the full note view.

**Search and Filtering:**

- Keyword search — by recipient name, sender name, or keywords in message/summary.
- Tag filter — e.g., #birthday, #workplace, #friendship.
- Time-based filter — today, this week, this month, all time.
- Sort — most recent, most reactions, trending.

**Moderation:**

- Flagged notes enter a moderation queue in the admin panel.
- Automated content filtering for profanity and inappropriate language.
- Admin can feature/spotlight noteworthy notes as editorial picks.

---

## 3.9 Public Profile

Every Thirdnod user has a public profile page accessible via a unique URL (e.g., [thirdnod.com/u/johndoe](http://thirdnod.com/u/johndoe)).

**Profile Components:**

- **Display Name and Profile Photo** — Basic identity.
- **Bio** — Short personal bio.
- **"Send Me a Note" Button** — Allows anyone to create a note pre-addressed to this user.
- **Share Profile Button** — Generates a shareable link or opens native share sheet.
- **Received Notes Wall** — Notes this user has received, displayed publicly. Users can pin favorites to the top.
- **Sent Notes Wall** — Optionally visible — notes this user has sent.
- **Wins Feed** — The user's Wins/Celebrations.

**Visibility Configuration (from Settings):**

| Element | Options |
| --- | --- |
| Received Notes Wall | Public / Private / Friends Only (future) |
| Sent Notes Wall | Public / Private |
| Wins Feed | Public / Private |
| "Send Me a Note" Button | Enabled / Disabled |
| Profile itself | Public / Hidden |

---

## 3.10 Wins (Celebrations)

Wins is a feature where users can publicly share personal achievements, milestones, or celebrations.

**Creating a Win:**

- Title (required) — e.g., "Got promoted to Senior Engineer!"
- Description (optional) — A longer explanation or story.
- Image (optional) — Upload a photo related to the win.
- Tags (optional) — e.g., #career, #fitness, #personal.
- Visibility — Public or Private (configured per post).

**Display:**

- Wins appear on the user's public profile under the Wins feed.
- Other users can react to Wins with emoji reactions.
- Other users can "Celebrate With" someone's Win — creates a quick appreciation note to the person, pre-tagged with the Win context.

---

## 3.11 Scheduled Sending

- A "Schedule" option appears alongside the "Send" button on the note creator.
- User selects a date and time for delivery.
- Scheduled notes appear in the dashboard under a "Scheduled" section.
- Users can edit or cancel scheduled notes before the scheduled time.
- At the scheduled time, the note publishes and all delivery channels are triggered.
- For notes with gifts or physical delivery, payment is collected at creation time.

---

## 3.12 Templates and Occasions

Pre-designed note templates to help users who don't know where to start.

- Pre-written message starters (prompts and opening lines, not full messages).
- Pre-configured visual designs (background, texture, font combinations).
- Organized by occasion: Birthday, Work Appreciation, Friendship, Anniversary, Thank You, Just Because, Graduation, New Baby, Get Well Soon, Congratulations.
- Displayed as optional starting point, fully editable after selection.
- Managed from the admin panel.

---

## 3.13 Audio Notes

- Maximum duration: 60 seconds.
- Recording in browser (microphone API, no file upload).
- Embedded player on the note.
- Optional — supplements the written message.

---

## 3.14 Gift Tab — Gift Cards + Thirdnod Shop

The Gift tab contains two sections: **Gift Cards** (third-party digital gift cards via API) and **Thirdnod Shop** (physical products managed by the Thirdnod team).

### 3.14.1 Gift Cards

Powered by third-party gift card platforms via API.

- Filtered by recipient's country/region.
- Browse by category, search by brand, view value options.
- Commission-based revenue model (5-15% partner margin).
- Admin configuration for providers, curation, and transaction monitoring.

### 3.14.2 Thirdnod Shop

A curated storefront of physical products managed entirely by the Thirdnod team. Products include perfumes, drinks, flowers, chocolates, custom items, and other gift-worthy products.

**User Experience:**

- Browse products by category (Fragrances, Drinks, Flowers, Chocolates, Custom Items, etc.)
- Each product displays: photos (gallery), description, pricing, available variants (size, color, type), and stock availability.
- Products are filtered by recipient's region (a Lagos-based vendor's products only show for Nigerian recipients).
- Users add shop items to the same unified cart as gift cards — a single cart can contain both digital gift cards and physical shop products.

**Variants:**

- Products can have variants (e.g., perfume in 50ml and 100ml, wine in red and white).
- Each variant has its own price, stock quantity, and SKU.

**Shipping:**

- Recipient's address (from the Recipient tab) is used for shipping.
- If no address was entered, checkout prompts the sender to add one when shop items are in the cart.
- Shipping cost calculated based on recipient's location and item weight/dimensions.

### 3.14.3 Unified Cart and Checkout

The cart and checkout handle three types of purchasable items in a single transaction:

1. **Gift cards** — digital delivery via API, no shipping.
2. **Shop products** — physical delivery to recipient, shipping required.
3. **Physical note copies** — printed/handwritten note delivery to recipient.

Checkout calculates: item subtotals, shipping costs for physical items, any discount codes applied, and the total. Payment processed as a single transaction via Paystack or Stripe.

After payment, three separate fulfillment pipelines activate:

- Gift cards are purchased and delivered via the third-party API.
- Shop product orders enter the shop order queue in the admin panel.
- Physical note copies enter the note delivery queue in the admin panel.

### 3.14.4 Discount Codes

- Percentage off or fixed amount off.
- Conditions: minimum order value, specific products/categories only, usage limits (per code or per user), and expiry dates.

---

## 3.15 User Settings

**Profile:** Display Name, Full Name, Email, Password, Photo, Bio.

**Privacy:** Profile visibility, walls visibility, Wins visibility, Send Me a Note toggle.

**Notifications:** Per-event email notification toggles.

**Connected Accounts:** Google, Apple.

**Account Actions:** Delete account, Export data.

---

# 4. Content Moderation and Safety

- **Flagging:** Users can flag notes (Inappropriate, Harassment, Spam, Other).
- **Removal:** Recipients contact sender; fallback to flagging for admin review.
- **Hide from Public Wall:** Available to verified recipients without deleting from sender's dashboard.
- **Automated Filtering:** Profanity/hate speech detection; flagged notes held for manual review.

---

# 5. Platform Admin Panel

Separate interface for Thirdnod operations team. Same backend API, distinct admin-gated frontend.

- **Gift Card & Vendor Management:** Provider onboarding, country mapping, curation, commissions, transaction logs.
- **Content Management:** Backgrounds, textures, fonts, templates.
- **User Management:** Search, view, suspend, ban.
- **Moderation Queue:** Flagged notes, automated filter holds, actions.
- **Physical Delivery:** Order tracking, fulfillment status, partner management.
- **Analytics:** Platform metrics, funnels, geography, engagement, financials.
- **System Config:** Email templates, social media credentials, feature flags.

---

# 6. Notification System

| Event | Channel | Recipient |
| --- | --- | --- |
| New note received | Email, In-App | Note recipient |
| Reaction on note | Email (optional), In-App | Note sender |
| Response to note | Email, In-App | Note sender |
| Group note invitation | Email / Link | Contributor |
| Group note published | Email, In-App | Contributors + recipient |
| Scheduled note sent | In-App | Sender |
| Delivery status update | Email, In-App | Sender |
| Gift card delivered | Email | Recipient |
| Note flagged | Admin Panel | Admin team |
| Filter triggered | Admin Panel | Admin team |

---

# 7. Monetization

- **Gift Card Commissions** — 5-15% per sale (primary v1 revenue).
- **Physical Delivery Fees** — Production cost + margin.
- **Premium Assets** — Future consideration.
- **Teams Subscription** — $3-5/seat/month (v2).

---

# 8. Thirdnod for Teams (v2 — Planning)

- Branded workspace with internal wall, directory, admin controls.
- Roles: Workspace Admin, Manager, Member.
- Employee directory via CSV or self-service.
- Company-funded gift budgets with per-employee limits.
- Team analytics and recognition reporting.
- Multi-workspace support, workspace switcher.
- Per-seat subscription pricing.

---

# 9. Version Roadmap

**v1 (Launch):** Full consumer product — auth, dashboard, note creator, customization, delivery, group notes, gifts, reactions, public wall, profiles, Wins, scheduling, templates, audio notes, moderation, admin panel.

**v1.5:** More gift providers, expanded templates, UX refinements, enhanced analytics.

**v2 (Teams):** Workspaces, roles, directory, gift budgets, team analytics, internal wall.

**v3 (Future):** QR codes, annual recap, video notes, Slack/Teams integrations, SSO.

---

# 10. Key Metrics

**Engagement:** Notes per period, completion rate, group contributors, reactions, Wins.

**Growth:** Sign-ups, recipient-to-user conversion, shares, wall views.

**Revenue:** Gift cards sold, commissions, delivery revenue, AOV.

**Retention:** WAU/MAU, repeat senders, time between notes.

---

# 11. Assumptions & Dependencies

**Assumptions:** Public-by-default acceptable, sender-removal model works for launch, single gift provider sufficient, deep links acceptable for WhatsApp/SMS, physical delivery via partner.

**Dependencies:** Gift card API, AWS SES, Paystack + Stripe, social media APIs, delivery partner.

---

# 12. Resolved Decisions

## 12.1 Anonymous Notes

All notes must be sent from an authenticated account. Anonymous notes are not supported. This protects recipients and simplifies moderation.

## 12.2 Note Expiry

Notes do not expire. They remain on the public wall and recipient profiles permanently unless removed by the sender or hidden by the recipient.

## 12.3 Recipient Claim Flow

When Sandra receives a note, the note page includes a "Claim This Note" button.

- **Email match (automatic):** If Sandra already has a Thirdnod account and the email matches the one provided by the sender, the note is automatically linked to her profile — no action needed.
- **Sign-up claim:** If Sandra doesn't have an account, clicking "Claim This Note" prompts her to sign up. Once she registers with the same email the note was sent to, it auto-links.
- **Claim code (no email match):** If Sandra's email wasn't included in the note (delivery was via WhatsApp or SMS only), the claim flow uses a unique claim code — a short code displayed on the note page that Sandra enters after creating an account, proving she's the intended recipient.
- **Optional email for claiming:** The sender can include the recipient's email during note creation even if they choose not to deliver via email, specifically to enable easier future claiming.
- **Result:** Claimed notes appear on Sandra's profile and dashboard under "Received Notes."

## 12.4 Physical Delivery Pricing

To be determined based on partner service negotiations and regional cost analysis. Pricing will vary by region and delivery type (printed vs. handwritten).

## 12.5 Social Media API Fallback

If Meta, Twitter/X, or other social media APIs revoke auto-posting access, three fallback layers are in place:

- **Layer 1 — Sender-initiated sharing:** Generate a shareable PNG image of the note (with Thirdnod watermark and note URL). Instead of auto-posting, prompt the sender with a "Share to Instagram/X/Facebook" button that opens the native share sheet or platform share URL with the image and caption prefilled. The sender posts it themselves.
- **Layer 2 — Editorial curation:** The Thirdnod team curates the best notes weekly and posts them manually as editorial content on Thirdnod' social media accounts (with sender permission), keeping brand visibility without API dependency.
- **Layer 3 — Embeddable widget:** An HTML snippet anyone can embed on their blog, website, or Linktree that displays their Thirdnod or a specific note, creating social proof without depending on any platform's API.

## 12.6 Content Ownership

Shared ownership model with clear rights for each party:

- **Sender rights:** The sender owns the content they created. They can delete it from their dashboard, which removes it from the public wall and the recipient's profile. They cannot edit after publishing.
- **Recipient rights:** The recipient has display rights — they can pin the note, hide it from the public wall, or showcase it on their profile. They cannot edit or permanently delete the sender's original content.
- **Platform rights:** Thirdnod has a platform license to display, distribute, and use notes for platform purposes (public wall, social media posting, marketing with permission) as outlined in the Terms of Service.
- **Data export:** Both sender and recipient can export notes relevant to them.
- **Account deletion — sender:** Sent notes remain visible but are attributed to "A Thirdnod User" (anonymized).
- **Account deletion — recipient:** Notes sent to them remain on the public wall but are no longer linked to a profile.

## 12.7 Group Note Contributor Account Prompting

A gentle, value-driven approach with two touchpoints:

- **Touchpoint 1 — Post-contribution:** After submitting their contribution, contributors see a thank-you screen with a soft prompt: "Want to know when [Recipient] sees your note? Create a free account to get notified." This ties account creation to a real benefit (reaction notifications).
- **Touchpoint 2 — Engagement-triggered email:** When the group note is published and the recipient reacts to individual cards, the contributor receives an email: "[Recipient] loved your note! Sign up to see their reaction and send your own notes."
- **No gates:** The contribution flow remains completely frictionless. No pop-ups, no mandatory sign-up, no "you must sign up to continue." Conversion happens through demonstrated value, not coercion.

---

# 13. Remaining Open Question

1. **Physical Delivery Pricing** — Pricing model for printed vs. handwritten notes across regions to be determined based on partner negotiations.