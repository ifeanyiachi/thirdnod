# Teams — Overview & Competitor Analysis

Parent: Thirdnod for Teams · Companion to the Feature Specifications, Database Schema, Drizzle Schema, and Roadmap pages.

## The short version

Build Teams **inside Thirdnod**, on the existing codebase — but ship it as a **separate workspace surface with its own front door**, not bolted into the consumer UI. Do **not** spin it out as standalone software. The core engine (notes, gift-card catalog, physical shop, delivery, payments, the public Wall) is exactly what a recognition product needs, and the schema already proves it: `workspaces`, `workspaceMembers`, roles, departments, gift budgets, and budget tracking are already in the database. Rebuilding standalone would clone 80% of Thirdnod to change 20%.

Where to resist the competitors is **scope**. Most have drifted into HR suites (surveys, performance, wellness, 1:1s). Thirdnod needs none of that. Its edge is a regionally-relevant, WhatsApp-native, no-float reward model with a public appreciation wall — none of which the incumbents have.

## What Thirdnod is at its core

A consumer appreciation-notes app: a sender creates a beautiful note, optionally attaches a gift card or shop item, and delivers it by email, WhatsApp, SMS, or social. Every note publishes to a public **Wall of Gratitude** — the emotional payoff and the growth engine.

Three things matter for Teams:

- **Africa-first.** Default currency NGN, payments on Paystack, gift model re-architected around **no float / no holding of funds** (CBN AML posture). This is the single biggest reason the competitive picture differs from the US/Canada incumbents.
- **The team layer is already half-built.** Workspaces with subscription plans, roles (admin/manager/member), departments, job titles, gift budgets (total / per-employee, monthly/quarterly/annual), budget-usage tracking, invitations, join links, allowed email domains, internal-wall + leaderboard toggles. The PRD already scopes “Thirdnod for Teams (v2)” at $3–5/seat/month.
- **The Wall is a B2C asset that doubles as employer branding.** No competitor has a public, consumer-grade gratitude wall.

## The competitors

- **Bonusly** — SMB/mid-market micro-bonus points economy inside Slack/Teams. Transparent $3–5/user/mo, no markup, adding AI + light performance.
- **Guusto** — SMB gifting-first, **no float**, no markup, credits back unclaimed gifts, clean-water donation per gift. Closest to Thirdnod’ model.
- **Kudos** — mid-market/enterprise, recognition-first, values-based, deskless reach (Kudos TV). ~$3/user/mo entry.
- **Achievers** — enterprise/global; people-science + engagement surveys, 2,500-brand marketplace, wellness. Contact-sales.
- **Awardco** — mid/enterprise built around the **Amazon Business** catalog. Contact-sales.
- **Bucketlist** — mid-market “experiences” rewards, heavy customization, wellness. Contact-sales.

**Table stakes (everyone has them):** peer-to-peer recognition + social feed; manager-to-employee recognition; gift-card catalog; charitable-donation option; automated anniversaries/birthdays; Slack + Teams; some HRIS; analytics + budget controls; values tagging; no-markup/face-value rewards billed separately from subscription.

**Differentiators (only some):** Amazon catalog (Awardco); one-to-one donation (Guusto); experiences (Bucketlist); built-in wellness (Bucketlist, Achievers); engagement surveys + people science (Achievers); AI assistant (Bonusly, Kudos); deskless broadcast / no-login recognition (Kudos, Bucketlist); documented SSO + SCIM (Bonusly); credit-back on unclaimed gifts (Guusto); a usable free tier (Guusto, Bonusly).

**Pricing benchmark:** transparent vendors cluster at **$3–5 per user per month**, rewards billed separately at face value. Thirdnod’ planned $3–5/seat is exactly on-market.

## Feature need vs. skip

| Feature | Competitors | Thirdnod today | Verdict |
| --- | --- | --- | --- |
| Peer-to-peer recognition feed | All | Notes + Wall exist | NEED — repurpose |
| Manager → report recognition | All | `manager` role exists | NEED — light |
| Company-funded gift budgets | All | In schema | HAVE IT |
| Internal wall + leaderboard | Most | Toggles + functions exist | HAVE IT |
| Roles, directory, departments, invites | All | Built | HAVE IT |
| Values-based tagging | All | Not yet | NEED — small |
| Recognition analytics | All | Basic counts only | NEED — build |
| Anniversaries + birthdays | All | Not yet | NEED — high ROI |
| Gift-card redemption (no markup) | All | Tremendous/Runa + shop | HAVE IT — an edge |
| Charitable-donation rewards | Most | Donation/voucher model | HAVE IT — lean in |
| WhatsApp-native recognition | None | Delivery channel exists | NEED — headline |
| Slack / Teams | All | Not yet | NEED — later |
| Points-based recognition + voting | Bonusly-style | Not yet | NEW — requested |
| Company-managed store | Some | Not yet | NEW — requested |
| Engagement / pulse surveys | Achievers, Bonusly | No | SKIP |
| Performance mgmt / 1:1s | Bonusly | No | SKIP |
| Wellness programs | Bucketlist, Achievers | No | SKIP |
| Amazon Business catalog | Awardco | No | SKIP (no Amazon rail locally) |
| Global 2,500-brand marketplace | Achievers | Regional catalog | SKIP |
| SCIM provisioning | Enterprise | No | SKIP for now |
| Experiences / bucket-list rewards | Bucketlist | No | SKIP for now |
| Digital signage / TV | Kudos | No | SKIP |
| AI recognition assistant | Bonusly, Kudos | No | SKIP for MVP |

## Three real differentiators

1. **No-float, locally-compliant rewards.** The CBN-driven model (no held funds, face-value rewards, points as internal currency) is what Guusto markets as a virtue — except native to a market where holding funds is a regulatory minefield. A moat, not a constraint.
2. **WhatsApp-native recognition.** Incumbents are Slack/Teams-centric (North-American desk workers). In Thirdnod’ market WhatsApp is where work happens — the deskless/frontline story others bolt on awkwardly.
3. **The public Wall as employer branding.** Opt-in, a company’s recognition becomes a recruiting/culture-marketing surface no competitor can match.

## Standalone vs. integrated — the decision

**Recommendation: one platform, two front doors.** Keep Teams in the Thirdnod codebase and database; give it a distinct workspace experience (and optionally a distinct marketing domain), but do not build separate software.

**Case against standalone (wins at this stage):** the engine is shared; the schema already commits to integration (one account for personal + workspace use); a second deploy/auth/on-call before a single paying team is how MVPs die; consumer love + the public Wall feed the B2B funnel.

**Case for standalone (on the record):** different B2B sales motion; some buyers wary of a public consumer wall; enterprise expectations (SSO/SCIM, audit, residency); brand confusion.

**Resolution — modular monolith, separated surface:** one codebase/DB/identity; Teams gated behind the workspace context; its own nav/dashboard/admin and optional landing domain; the public Wall **opt-in per workspace**; revisit a true split only when an enterprise deal forces data isolation.