# Thirdnod — Pre-Launch Checklist

**Last Updated:** May 15, 2026

**Status:** Not Started

This checklist covers everything that needs to happen before Thirdnod launches, outside of development and implementation. Items are grouped by priority and estimated lead time.

---

# 1. Critical Path — Start Immediately

These items have long lead times or are blockers for other tasks. Start these now, in parallel with development.

## 1.1 Domain Registration

- [ ]  Decide on domain name ([thirdnod.com](http://thirdnod.com), [thirdnod.co](http://thirdnod.co), [thirdnod.com](http://thirdnod.com), etc.)
- [ ]  Purchase domain
- [ ]  Decide subdomain structure: `admin.thirdnod.com` (subdomain) vs `thirdnod.com/admin` (route-based)
- [ ]  Set up Cloudflare DNS for the domain
- [ ]  Configure SSL (automatic via Cloudflare)

## 1.2 Business Entity Registration

- [ ]  Register a business entity (required by Paystack, Stripe, and gift card providers)
- [ ]  Obtain any required business documentation (CAC registration for Nigeria, etc.)
- [ ]  Set up a business bank account (needed for payment provider payouts)

## 1.3 Payment Provider Applications

Both require business verification which can take days to weeks.

**Paystack (Nigerian/African payments):**

- [ ]  Create Paystack account
- [ ]  Submit business verification documents
- [ ]  Complete KYC process
- [ ]  Obtain API keys (test and live)
- [ ]  Test webhook integration in sandbox

**Stripe (International payments):**

- [ ]  Create Stripe account
- [ ]  Submit business verification documents
- [ ]  Complete identity verification
- [ ]  Obtain API keys (test and live)
- [ ]  Test webhook integration in test mode

## 1.4 Gift Card Provider Onboarding

Partner onboarding can take 1–3 weeks.

- [ ]  Research and compare Tremendous vs Runa vs alternatives
- [ ]  Apply as a partner/reseller
- [ ]  Complete partner onboarding process
- [ ]  Obtain API credentials
- [ ]  Test API integration in sandbox: catalog fetching, country filtering, card purchasing, delivery confirmation
- [ ]  Understand commission structure and payout schedule
- [ ]  Confirm country coverage for priority markets (Nigeria, US, UK at minimum)

## 1.5 AWS SES Setup

New accounts start in sandbox mode — production access request can take 1–2 days.

- [ ]  Create AWS account
- [ ]  Verify your domain in SES
- [ ]  Set up SPF record on domain DNS
- [ ]  Set up DKIM record on domain DNS
- [ ]  Set up DMARC record on domain DNS
- [ ]  Send test emails in sandbox mode
- [ ]  Request production access (explain use case: transactional note delivery emails, notifications)
- [ ]  Wait for production access approval
- [ ]  Test email deliverability (check spam scores using [mail-tester.com](http://mail-tester.com) or similar)

## 1.6 Social Media Account Creation

Meta API review can take weeks — start early.

- [ ]  Create Thirdnod Instagram account
- [ ]  Create Thirdnod Twitter/X account
- [ ]  Create Thirdnod Facebook page
- [ ]  Apply for Meta Graph API access (for Instagram and Facebook auto-posting)
- [ ]  Apply for Twitter API v2 access
- [ ]  Begin posting content manually to establish account presence before launch
- [ ]  Prepare fallback: deep link sharing approach if API access is delayed

---

# 2. Legal and Compliance — Start Within First 2 Weeks

Not launch-day blockers, but must be ready before public launch.

## 2.1 Legal Documents

- [ ]  Draft Privacy Policy (covering data collection, usage, storage, third-party sharing)
- [ ]  Draft Terms of Service (covering content ownership, user conduct, platform liability, dispute resolution)
- [ ]  Draft Cookie Policy (if using analytics or tracking)
- [ ]  Draft Refund Policy for shop products (returns, damaged goods, cancellations)
- [ ]  Draft Refund Policy for gift cards (failed delivery, wrong card, etc.)
- [ ]  Consult with a lawyer to review all documents
- [ ]  Add all policy pages to the app (footer links)

## 2.2 Data Protection Compliance

**NDPR (Nigeria Data Protection Regulation):**

- [ ]  Understand NDPR requirements for your data processing activities
- [ ]  Implement required consent mechanisms
- [ ]  Ensure data subject rights are supported (access, deletion, correction)
- [ ]  File a Data Protection Compliance Organization (DPCO) audit if required

**GDPR (if serving European users):**

- [ ]  Implement cookie consent banner
- [ ]  Support right to deletion (account deletion flow already planned)
- [ ]  Support data portability (data export already planned)
- [ ]  Document lawful basis for data processing

## 2.3 Payment Compliance

- [ ]  Confirm PCI DSS compliance approach — Paystack and Stripe handle card data, but verify you are not storing any sensitive payment information anywhere in your database or logs
- [ ]  Implement secure payment flow (redirect to Paystack/Stripe hosted checkout or use their embedded components)

---

# 3. Brand and Design — Start Within First 2 Weeks

Needed before frontend development begins in earnest.

## 3.1 Brand Identity

- [ ]  Design logo (primary, icon/favicon, monochrome versions)
- [ ]  Define color palette (primary, secondary, accent, neutral, success, error, warning)
- [ ]  Define typography system (heading font, body font, display font for notes)
- [ ]  Define brand voice and tone guidelines
- [ ]  Create brand assets kit (for social media, emails, marketing)

## 3.2 Design System

- [ ]  Define UI component library approach (build custom or use shadcn/ui, Radix, etc.)
- [ ]  Design key screens (dashboard, note creator, public wall, profile, admin panel)
- [ ]  Design email templates (note delivery, notifications, welcome, password reset)
- [ ]  Design the note rendering system (how notes look with different backgrounds, textures, fonts)
- [ ]  Design mobile responsiveness approach (note creator may need a different layout on mobile)

## 3.3 Design Assets for Launch

- [ ]  Create initial set of backgrounds (8–12 solid colors, 6–8 patterns, 4–6 illustrations)
- [ ]  Create initial set of paper textures (4–6 options)
- [ ]  Select initial font library (8–12 fonts covering elegant, playful, formal, casual)
- [ ]  Create initial note templates by occasion (2–3 per occasion, 8–10 occasions = 16–30 templates)

---

# 4. Content and Launch Strategy — Start 2–4 Weeks Before Launch

## 4.1 Content Seeding

The public wall must not be empty on launch day.

- [ ]  Create 30–50 seed notes from the team/friends to populate the wall
- [ ]  Ensure seed notes cover a variety of occasions, styles, and customizations
- [ ]  Create 5–10 Wins posts to populate the Wins feed
- [ ]  Feature 5–10 notes as editorial picks on the wall

## 4.2 Beta Testing

- [ ]  Recruit 20–50 beta testers (friends, family, early supporters)
- [ ]  Set up a feedback collection channel (Google Form, Notion form, or simple email)
- [ ]  Run closed beta for 1–2 weeks before public launch
- [ ]  Fix critical bugs and UX issues identified in beta
- [ ]  Collect testimonials and early notes for the public wall

## 4.3 Launch Plan

- [ ]  Define launch date
- [ ]  Prepare launch announcement content for social media
- [ ]  Prepare Product Hunt launch (if applicable)
- [ ]  Prepare email announcement for beta testers and early sign-ups
- [ ]  Plan launch day monitoring — who is watching for bugs, errors, and user issues

---

# 5. Third-Party Services and Partners — Start 2–4 Weeks Before Launch

## 5.1 Physical Delivery Partner

- [ ]  Research partners: Handwrytten, Punkpost, or local alternatives in Nigeria
- [ ]  Contact and negotiate pricing for printed vs handwritten notes
- [ ]  Understand their API (if any) or manual order process
- [ ]  Define pricing for users (cost + margin)
- [ ]  Test the full flow: order placement, production, shipping, delivery confirmation
- [ ]  **Decision:** If partner is not ready for launch, disable physical delivery via feature flag and launch without it

## 5.2 Shop Product Sourcing

- [ ]  Identify initial product vendors/suppliers (perfumes, drinks, flowers, chocolates, etc.)
- [ ]  Negotiate wholesale pricing
- [ ]  Decide on fulfillment approach: hold inventory, dropship, or hybrid
- [ ]  Photograph products for the shop
- [ ]  Write product descriptions
- [ ]  Set retail pricing (cost + margin)
- [ ]  Define shipping zones and rates for your initial markets
- [ ]  **Decision:** If shop is not ready for launch, disable via feature flag and launch with gift cards only

---

# 6. Analytics and Monitoring Setup — 1 Week Before Launch

## 6.1 Product Analytics

- [ ]  Choose analytics tool: PostHog (recommended — open source, generous free tier, self-hostable later) or Mixpanel
- [ ]  Define event tracking schema: which user actions to track (note created, note sent, gift added, profile viewed, wall searched, etc.)
- [ ]  Implement event tracking in the app
- [ ]  Set up key dashboards: sign-ups, note creation funnel, gift card conversion, wall engagement

## 6.2 Error Tracking

- [ ]  Set up Sentry (free tier) for application error tracking
- [ ]  Configure error alerts (email or Slack notification on critical errors)
- [ ]  Test that errors are captured correctly in both frontend and API routes

## 6.3 Uptime Monitoring

- [ ]  Set up Betterstack (free tier) to monitor:
    - Main app URL
    - API health endpoint
    - Public wall page
- [ ]  Configure downtime alerts

## 6.4 Payment Monitoring

- [ ]  Set up webhook failure alerts for Paystack and Stripe
- [ ]  Log all payment events for debugging
- [ ]  Test payment failure scenarios and ensure proper error handling

---

# 7. Support and Operations — Before Launch Day

## 7.1 Support Channel

- [ ]  Set up support email: [support@thirdnod.com](mailto:support@thirdnod.com)
- [ ]  Route to your inbox or a shared inbox tool
- [ ]  Create an in-app feedback/support form (simple: name, email, message)
- [ ]  Prepare 5–10 FAQ entries for common questions (how to send a note, how to claim a note, how gift cards work, refund process, etc.)

## 7.2 Admin Panel Readiness

- [ ]  Create Super Admin account for yourself
- [ ]  Upload initial design assets (backgrounds, textures, fonts)
- [ ]  Upload initial note templates
- [ ]  Configure gift card provider settings
- [ ]  Set up email templates (note delivery, welcome, password reset, notifications)
- [ ]  Configure feature flags for launch (enable/disable features as needed)
- [ ]  Configure platform settings (max note length, max audio duration, etc.)
- [ ]  Test moderation workflow end-to-end

## 7.3 Backup and Recovery

- [ ]  Verify Neon's backup policy and retention (free tier)
- [ ]  Test database restore process at least once before launch
- [ ]  Verify Cloudflare R2 file durability
- [ ]  Document the recovery process so it's not just in your head

---

# 8. Post-Launch Immediate Priorities

Things to do in the first 1–2 weeks after launch:

- [ ]  Monitor error rates daily via Sentry
- [ ]  Monitor email deliverability (bounce rates, spam complaints) via SES dashboard
- [ ]  Monitor payment success rates via Paystack/Stripe dashboards
- [ ]  Respond to support emails within 24 hours
- [ ]  Review moderation queue daily
- [ ]  Gather user feedback and prioritize quick wins
- [ ]  Share launch notes on Thirdnod' social media accounts
- [ ]  Track key metrics: sign-ups, notes sent, gift cards sold, wall views
- [ ]  Fix critical bugs immediately, queue non-critical for weekly releases