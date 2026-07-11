# Thirdnod for Teams

The B2B employee-recognition surface of Thirdnod — a workspace where teammates recognize each other, reward with **points or gift cards**, redeem from a **company-managed store**, and celebrate milestones, all on the existing Thirdnod engine.

**Decision in one line:** build Teams *inside* Thirdnod (shared codebase, DB, and identity) as a separate workspace surface — not as standalone software. The recognition engine, gift catalog, shop, delivery, payments, and the public Wall are already shared.

**Market edge:** Africa-first (NGN / Paystack), a **no-float** reward model that's AML-clean by design, **WhatsApp-native** delivery, and the public Wall as opt-in employer branding — none of which the US/Canada incumbents (Bonusly, Kudos, Guusto, Achievers, Awardco, Bucketlist) have.

---

## Documents

- 🧭 [Teams — Overview & Competitor Analysis](Teams%20%E2%80%94%20Overview%20&%20Competitor%20Analysis%20379e7ff81c998191b95ad125420f07a3.md) — what Thirdnod is, the six competitors, need-vs-skip, the three differentiators, and the standalone-vs-integrated decision.
- 📋 [Teams — Feature Specifications](Teams%20%E2%80%94%20Feature%20Specifications%20379e7ff81c9981d29883d5db91329230.md) — functional spec for Features A–P (recognition, values, budgets, gift cards, donations, wall, directory, milestones, analytics, WhatsApp, Slack/Teams, and the points economy + store).
- 🗄️ [Teams — Database Schema](Teams%20%E2%80%94%20Database%20Schema%20379e7ff81c9981a98b4dccaafd104c14.md) — human-readable data model: new enums, column additions, and every new table.
- 🧱 [Teams — Drizzle Schema](Teams%20%E2%80%94%20Drizzle%20Schema%20379e7ff81c9981c1856af61c84582b04.md) — the actual Drizzle/TypeScript for the migration.
- 🗺️ [Teams — Roadmap & Open Decisions](Teams%20%E2%80%94%20Roadmap%20&%20Open%20Decisions%20379e7ff81c99818eb478df657436a639.md) — migration summary, build order, and the compliance/finance decisions to confirm.

[Teams — Overview & Competitor Analysis](Teams%20%E2%80%94%20Overview%20&%20Competitor%20Analysis%20379e7ff81c998191b95ad125420f07a3.md)

[Teams — Feature Specifications](Teams%20%E2%80%94%20Feature%20Specifications%20379e7ff81c9981d29883d5db91329230.md)

[Teams — Database Schema](Teams%20%E2%80%94%20Database%20Schema%20379e7ff81c9981a98b4dccaafd104c14.md)

[Teams — Drizzle Schema](Teams%20%E2%80%94%20Drizzle%20Schema%20379e7ff81c9981c1856af61c84582b04.md)

[Teams — Roadmap & Open Decisions](Teams%20%E2%80%94%20Roadmap%20&%20Open%20Decisions%20379e7ff81c99818eb478df657436a639.md)