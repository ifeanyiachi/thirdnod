# Phase 1 module ownership register

Status: proposed and effective for new work

Recorded: 2026-09-28

This register is the Phase 1 source of truth for ownership inside the modular monolith. It describes the current database and side-effect surface without moving runtime files. Existing imports remain compatibility debt and are tracked in [the dependency map](./dependency-map.md).

## Ownership rules

- Each table has one owning module.
- The owner controls writes, invariants, migrations, and the public application contract for that table.
- A non-owner may not import the table from `src/lib/db/schema` to write it. Until Phase 2 adds ports, cross-module reads are recorded as compatibility dependencies.
- The shared database and migration directory remain project-owned. A table owner must review changes to its tables.
- Foreign keys may remain across modules when they protect tenant or financial invariants. They do not grant permission to perform direct cross-module writes.

## Module register

| Module | Responsibility | Current public compatibility surface |
| --- | --- | --- |
| Identity | Users, sessions, profiles, authentication, membership access, permissions | `auth.functions.ts`, `profile.functions.ts`, `settings.functions.ts`, `workspace-auth.ts`, `workspace-members.functions.ts`, `workspace-invites.functions.ts`, `workspace-provision.functions.ts` |
| Workspaces | Workspace configuration, departments, teams, values, milestones, workspace administration | `workspace.functions.ts`, `departments.functions.ts`, `teams.functions.ts`, `workspace-team.functions.ts`, `workspace-values.functions.ts`, `workspace-directory.functions.ts`, `workspace-import.functions.ts` |
| Recognition | Nods, feed, reactions, comments, highlights, cards, awards, badges, bonuses, points, and recognition-related engagement | `nods.functions.ts`, `workspace-nods.functions.ts`, `workspace-feed.functions.ts`, `workspace-highlight.functions.ts`, `reactions.functions.ts`, `workspace-awards.functions.ts`, `workspace-badges.functions.ts`, `workspace-bonus.functions.ts`, `workspace-points.functions.ts`, `workspace-milestones.functions.ts`, `workspace-cards.functions.ts`, `workspace-votes.functions.ts`, `group-*.functions.ts` |
| Commerce | Catalogue, carts, orders, payments, wallets, store credit, gift links, fulfilment, wishlist purchases, shipping | `shop.functions.ts`, `cart.functions.ts`, `order.functions.ts`, `store-credit.functions.ts`, `gift-link.functions.ts`, `wishlist.functions.ts`, `workspace-store.functions.ts`, `bank-details.functions.ts` |
| Notifications | Notification intent, preferences, email templates, delivery, and provider dispatch | `notification.functions.ts`, `email.ts`, `email-templates.ts`, `services/email-dispatch.ts`, notification cron routes |
| Analytics | Analytics events, engagement snapshots, turnover read models, reporting, and refresh/backfill jobs | `workspace-analytics.functions.ts`, `services/analytics-read-models.ts`, `services/engagement.ts`, analytics cron routes, `db/backfill-*.ts` |
| Platform | Audit, operations, idempotency, rate limits, scheduled work, outbox, webhooks, provider adapters, assets, moderation, AI, and migrations | `audit.ts`, `idempotency.ts`, `rate-limit.ts`, `event-queue.ts`, `outbox.ts`, API/cron transport, provider adapters, `drizzle/` |

## Table ownership register

The register covers all 118 `pgTable` declarations currently found under `src/lib/db/schema`. Table names below are the exported Drizzle names.

### Identity

| Schema file | Owned tables |
| --- | --- |
| `users.ts` | `users`, `sessions`, `accounts`, `verifications` |
| `profiles.ts` | `userProfileSettings`, `wins`, `winTags`, `winReactions` |
| `workspaces.ts` | `workspaceMembers`, `workspaceInvitations` |
| `contacts.ts` | `contacts` |

### Workspaces

| Schema file | Owned tables |
| --- | --- |
| `workspaces.ts` | `workspaces`, `workspaceBudgetUsage` |
| `departments.ts` | `departments` |
| `teams-org.ts` | `orgTeams`, `orgTeamMembers` |
| `teams.ts` | `workspaceValues`, `nodValueTags`, `customMilestoneTypes`, `workspaceMilestoneConfigs`, `milestoneEvents`, `milestoneMessages`, `milestoneMessageReactions`, `workspaceIntegrations` |

### Recognition

| Schema file | Owned tables |
| --- | --- |
| `nods.ts` | `nods`, `nodRecipients`, `nodTags`, `nodDeliveries`, `nodReactions`, `nodResponses`, `pinnedNods` |
| `group-nods.ts` | `groupNods`, `groupNodContributors` |
| `teams.ts` | `pointsTransactions`, `recognitionVotes`, `workspaceHighlightSettings` |
| `badges.ts` | `badgeDefinitions`, `memberBadges`, `streakRecords`, `memberLevels`, `levelDefinitions`, `leaderboardConfigs` |
| `awards.ts` | `awardPrograms`, `awardProgramCycles`, `awardProgramJudges`, `awardNominations`, `awardNominationVotes` |
| `bonuses.ts` | `workspaceBonusSettings`, `managerBonusBudgets`, `bonuses`, `bonusTemplates`, `bonusBudgetDelegations` |
| `cards.ts` | `cardSigningEvents`, `cardSigningRecipients`, `cardSigningMessages`, `cardSigningMessageReactions` |
| `teams.ts` | `charities`, `donations` |
| `moderation.ts` | `flagReports`, `contentFilterResults` |

### Commerce

| Schema file | Owned tables |
| --- | --- |
| `shop.ts` | `productCategories`, `vendors`, `products`, `productCategoryAssignments`, `productImages`, `productVariants`, `inventoryStockHistory` |
| `orders.ts` | `orders`, `orderItems`, `payments`, `carts`, `cartItems` |
| `gift-cards.ts` | `giftCardProviders`, `giftCardProviderCountries`, `giftCardProducts`, `giftCardTransactions` |
| `gift-links.ts` | `giftLinks` |
| `delivery.ts` | `deliveryPartners`, `physicalDeliveryOrders`, `deliveryStatusHistory` |
| `shipping.ts` | `shippingZones`, `shippingZoneCountries`, `shippingRates` |
| `discounts.ts` | `discountCodes`, `discountUsage` |
| `store-credits.ts` | `storeCreditWallets`, `storeCreditTransactions` |
| `wishlist.ts` | `wishlists`, `wishlistItems`, `userBankDetails` |
| `teams.ts` | `workspaceStoreProducts`, `workspaceStoreRedemptions` |

### Notifications

| Schema file | Owned tables |
| --- | --- |
| `notifications.ts` | `notifications`, `notificationPreferences` |
| `platform.ts` | `emailTemplates` |

### Analytics

| Schema file | Owned tables |
| --- | --- |
| `analytics.ts` | `searchQueryLogs`, `analyticsEvents` |
| `analytics-read-models.ts` | `workspaceDailyMetrics`, `memberDailyMetrics`, `departmentDailyMetrics`, `teamDailyMetrics` |
| `turnover.ts` | `memberDepartures`, `memberActivitySnapshots` |

### Platform

| Schema file | Owned tables |
| --- | --- |
| `platform.ts` | `socialMediaConnections`, `platformSettings`, `featureFlags` |
| `assets.ts` | `nodSwatches`, `designAssets`, `fonts` |
| `ai-agent.ts` | `aiAgentSettings`, `aiAgentUsage` |
| `admin-owned.ts` | `cronJobs` |
| `operations.ts` | `apiIdempotencyKeys`, `auditLogs` |
| `rate-limit-buckets.ts` | `rateLimitBuckets` |
| `scheduled-events.ts` | `scheduledEvents` |
| `outbox-events.ts` | `outboxEvents` |
| `webhook-events.ts` | `webhookEvents` |

## Side-effect ownership

| Side effect or adapter | Current implementation | Owner | Current coupling to resolve |
| --- | --- | --- | --- |
| Authentication and session cookies | `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/routes/api/auth/$.ts` | Identity | Routes and server functions call Better Auth and database tables directly. |
| Workspace access and permission checks | `src/lib/workspace-auth.ts`, `src/lib/permissions.ts` | Identity | Every workspace function repeats the access boundary and receives database-shaped results. |
| Paystack receipt handling | `src/routes/api/webhooks/paystack.ts` | Commerce | The webhook writes webhook, payment, order, wallet, gift-link, and audit state in one handler. |
| Email delivery | `src/lib/email.ts`, `src/lib/services/email-dispatch.ts` | Notifications | Recognition, workspace, cron, and event handlers call provider-facing functions directly. |
| Object storage and image processing | `src/lib/r2.ts`, `src/lib/services/storage.ts` | Platform | Identity, recognition, workspace, and commerce flows call R2 helpers directly. |
| Scheduled work | `src/lib/event-queue.ts`, `src/lib/event-handlers.ts`, `src/routes/api/cron/process-queue.ts` | Platform | Domain handlers can write other module tables during one queued operation. |
| Outbox publishing and consumption | `src/lib/outbox.ts`, `src/lib/outbox-handlers.ts` | Platform | The current event name `analytics.refresh_day` is unversioned and has no consumer ledger. |
| Audit logging | `src/lib/audit.ts` | Platform | Commerce and membership mutations call the audit writer directly. |
| Rate limiting | `src/lib/rate-limit.ts` | Platform | Public recognition, profile, upload, order, and auth paths call the shared implementation. |
| Request idempotency | `src/lib/idempotency.ts`, `src/lib/api-v1.ts` | Platform | API routes and business writes use the same persistence helper without a module port. |
| AI provider calls | `src/lib/ai-agent.functions.ts`, `src/routes/api/ai/chat.ts` | Platform | Transport and provider configuration are combined with user/workspace authorization. |
| Database migrations | `drizzle/*.sql`, `drizzle.config.ts` | Platform/project | Migration ownership is global until module ownership is proven. |

## Open ownership decisions

1. `pointsTransactions` stays with Recognition for Phase 1 because recognition writes and points transfers currently share an atomic transaction. Commerce must consume a future points command rather than writing this table.
2. `workspaceIntegrations` stays with Workspaces. Provider-specific delivery belongs to Notifications or Commerce after an application port exists.
3. Assets stay with Platform as a shared provider-backed capability. Product modules own the meaning of an asset reference, not the storage object.
4. Moderation stays with Recognition because it protects recognition content. Platform owns only the generic operational controls around moderation jobs.
5. `emailTemplates` stays with Notifications even though its schema file is currently `platform.ts`.

Changes to this register require a decision-log entry and review by both the current and proposed owners.
