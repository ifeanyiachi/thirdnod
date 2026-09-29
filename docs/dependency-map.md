# Phase 1 dependency map

Recorded: 2026-09-28

This is the current-state dependency map required by Phase 1 of [the decoupling plan](../decouple.md). It is an inventory, not a claim that the current code already satisfies the target boundaries.

## Inventory method and counts

The inventory was taken from the current source tree on 2026-09-28.

| Surface | Count or source of truth |
| --- | --- |
| TanStack server-function modules | 48 files under `src/lib/*.functions.ts` |
| Exported TanStack server functions | 380 `createServerFn` exports |
| API, auth, webhook, OG, and cron route files | 27 files under `src/routes/api` |
| Cron routes | 17 files under `src/routes/api/cron` |
| Drizzle schema files containing tables | 36 files under `src/lib/db/schema` |
| Drizzle tables | 118 `pgTable` declarations |
| Scheduled-event handlers | `stale_order_check`, `highlight_publish`, `highlight_unpin`, `credit_expiry`, `gift_link_expiry` |
| Outbox handlers | `analytics.refresh_day` |
| Database migrations | 37 SQL migrations under `drizzle/` |

The complete table assignment is in [the module ownership register](./module-ownership.md). The server-function catalogue is grouped below so compatibility adapters can be migrated without changing their public names.

## Server-function catalogue

### Identity and access

| Compatibility file | Exported functions |
| --- | --- |
| `auth.functions.ts` | `getSession`, `ensureSession` |
| `profile.functions.ts` | `getPublicProfile` |
| `settings.functions.ts` | `getSettingsData`, `updateProfile`, `checkUsernameAvailability`, `uploadProfileImage`, `updatePrivacySetting`, `updateNotificationPreference`, `deleteAccount` |
| `country.functions.ts` | `getUserCountry`, `saveUserCountry` |
| `contacts.functions.ts` | `getContacts`, `getContact`, `createContact`, `updateContact`, `deleteContact`, `searchUsersByUsername` |
| `workspace-members.functions.ts` | `getWorkspaceMembers`, `updateMemberRole`, `removeMember`, `updateMemberProfile`, `leaveWorkspace` |
| `workspace-invites.functions.ts` | `inviteMember`, `getWorkspaceInvitations`, `cancelInvitation`, `resendInvitation`, `getWorkspaceInviteByToken`, `acceptInvitation`, `declineInvitation`, `generateJoinLink`, `toggleJoinLink`, `updateAllowedDomains`, `getJoinLinkInfo`, `joinViaLink` |
| `workspace-provision.functions.ts` | `provisionMember`, `validateClaimToken`, `claimAccount`, `resendClaimEmail` |

### Workspaces

| Compatibility file | Exported functions |
| --- | --- |
| `workspace.functions.ts` | `getUserWorkspaces`, `getWorkspaceSession`, `createWorkspace`, `updateWorkspace`, `uploadWorkspaceLogo`, `deleteWorkspace` |
| `departments.functions.ts` | `getDepartments`, `getDepartment`, `createDepartment`, `updateDepartment`, `deleteDepartment`, `setDepartmentHead`, `removeDepartmentHead`, `addDepartmentMember`, `removeDepartmentMember` |
| `teams.functions.ts` | `getTeams`, `getTeam`, `createTeam`, `updateTeam`, `getArchivedTeams`, `unarchiveTeam`, `archiveTeam`, `deleteTeam`, `addTeamMember`, `removeTeamMember`, `setTeamLead`, `removeTeamLead`, `getMyTeams` |
| `workspace-team.functions.ts` | `getMyTeam`, `getTeamStats`, `getOrgTeamMembersDetail`, `getOrgTeamStats`, `getTeamEngagement`, `getOneOnOnePrep` |
| `workspace-directory.functions.ts` | `getDirectory`, `listDepartments`, `listTeamsForFilter`, `updateMemberAdminProfile`, `getMemberAdminProfile` |
| `workspace-import.functions.ts` | `bulkImportMembers` |
| `workspace-values.functions.ts` | `listValues`, `createValue`, `updateValue`, `archiveValue`, `reorderValues` |

### Recognition

| Compatibility file | Exported functions |
| --- | --- |
| `nods.functions.ts` | `saveNod`, `getNod`, `getSuccessHeadings` |
| `nod-view.functions.ts` | `getPublicNod`, `getSenderNod`, `getNodAttachments`, `toggleArchiveNod` |
| `reactions.functions.ts` | `getNodInteractions`, `toggleReaction`, `addNodResponse`, `deleteNodResponse`, `getReactionCounts`, `getBulkReactions` |
| `wall.functions.ts` | `getWallNods` |
| `workspace-nods.functions.ts` | `saveWorkspaceNod`, `getWorkspaceWallNods`, `getWorkspaceNod`, `getWorkspaceDashboardStats`, `getWorkspaceLeaderboard` |
| `workspace-feed.functions.ts` | `getFeedPosts`, `getNewPostsCount`, `createFeedPost`, `toggleFeedReaction`, `getReactionDetails`, `addFeedComment`, `deleteFeedComment`, `getFeedComments`, `boostFeedPost`, `removeFeedBoost`, `pinFeedPost`, `unpinFeedPost`, `deleteFeedPost`, `updateFeedPost`, `reportFeedPost`, `getTrendingValues`, `getFeedStats`, `getFeedPost`, `hideFeedPost`, `unhideFeedPost` |
| `workspace-highlight.functions.ts` | `createHighlight`, `getHighlightById`, `updateHighlight`, `publishHighlight`, `scheduleHighlight`, `handleHighlightApproval`, `getPendingHighlights`, `getPendingHighlightCount`, `pinHighlight`, `unpinHighlight`, `deleteHighlight`, `resubmitHighlight`, `getHighlightComposerData`, `getHighlightSettings`, `updateHighlightSettings` |
| `group-nods.functions.ts` | `createGroupNod`, `getMyGroupNods`, `updateGroupNod`, `getGroupNod`, `getGroupNodByInvite`, `inviteContributors`, `markInviteOpened`, `deleteGroupNod`, `sendNudge`, `toggleAutoNudge` |
| `group-contributions.functions.ts` | `getGroupNodForContribute`, `contributeToGroupNod`, `getGroupNodByInviteForContribute`, `contributeToGroupNodViaInvite`, `approveContribution`, `removeContribution`, `reorderContributions` |
| `group-publish.functions.ts` | `publishGroupNod`, `getPublishedGroupNod` |
| `workspace-awards.functions.ts` | `createAwardProgram`, `updateAwardProgram`, `deleteAwardProgram`, `getAwardPrograms`, `getAwardProgram`, `activateProgram`, `pauseProgram`, `resumeProgram`, `startNewCycle`, `extendNominationDeadline`, `transitionCycleToVoting`, `transitionCycleToJudging`, `closeCycle`, `submitNomination`, `withdrawNomination`, `getNominations`, `getMyNominations`, `castVote`, `removeVote`, `getVoteCounts`, `addJudge`, `removeJudge`, `shortlistNomination`, `selectWinner`, `announceWinner`, `getHallOfFame`, `getAwardProgramAnalytics`, `getUnsharedNominations`, `shareNominationFeedback`, `shareCycleFeedback`, `getMyVotes` |
| `workspace-badges.functions.ts` | `getBadgeDefinitions`, `getMemberBadges`, `getMyBadges`, `getRecentBadgeAwards`, `createBadgeDefinition`, `updateBadgeDefinition`, `deleteBadgeDefinition`, `awardBadge`, `revokeBadge`, `getMemberStreak`, `getStreakLeaderboard`, `getMemberLevel`, `getLevelDefinitions`, `updateLevelDefinitions` |
| `workspace-bonus.functions.ts` | `giveBonus`, `getManagerBudget`, `getBonusById`, `getMyBonuses`, `getReceivedBonuses`, `getBonusSuggestions`, `getPendingBonuses`, `handleBonusApproval`, `getBonusSettings`, `updateBonusSettings`, `allocateManagerBudgets`, `getManagerSpendReport`, `getBonusAnalytics`, `getBonusTemplates`, `saveBonusTemplates`, `giveBatchBonus`, `delegateBudget`, `getMyDelegations` |
| `workspace-cards.functions.ts` | `createCard`, `updateCard`, `deleteCard`, `openCard`, `closeCard`, `deliverCard`, `getCard`, `listCards`, `getSignableCardCount`, `getCardByToken`, `addCardMessage`, `updateCardMessage`, `deleteCardMessage`, `addCardMessageReaction`, `removeCardMessageReaction` |
| `workspace-milestones.functions.ts` | `getMilestoneSettings`, `updateMilestoneSettings`, `createCustomMilestoneType`, `updateCustomMilestoneType`, `deleteCustomMilestoneType`, `getMilestoneEvents`, `getMilestoneEvent`, `skipMilestoneEvent`, `triggerMilestonePost`, `updateMemberMilestoneData`, `toggleBirthdayOptOut`, `getUpcomingMilestones`, `bulkImportMilestoneData`, `addMilestoneMessage`, `updateMilestoneMessage`, `deleteMilestoneMessage`, `getCelebrations`, `getCelebrationsYear`, `togglePileOnReaction`, `getPileOnReactions`, `getMilestoneStats`, `getTeamParticipation`, `getMilestoneLeaderboard`, `generateMilestoneCard`, `getMilestoneCardByToken` |
| `workspace-points.functions.ts` | `getMyPoints`, `getPointsLedger`, `setPointsPolicy`, `adjustPoints` |
| `workspace-votes.functions.ts` | `voteOnRecognition`, `unvoteRecognition`, `getRecognitionVoters` |
| `workspace-leaderboard.functions.ts` | `getLeaderboardConfig`, `updateLeaderboardConfig`, `resetLeaderboard` |

### Commerce

| Compatibility file | Exported functions |
| --- | --- |
| `shop.functions.ts` | `getShopProducts`, `getShopProduct`, `getShopCategories` |
| `cart.functions.ts` | `getActiveCart`, `addToCart`, `addStoreCreditToCart`, `updateCartItemQuantity`, `removeCartItem`, `clearCart`, `syncNodGiftCart`, `getCartItemCount` |
| `order.functions.ts` | `calculateShipping`, `validateDiscountCode`, `createOrder`, `getOrder` |
| `store-credit.functions.ts` | `getWallet`, `getOrCreateWallet`, `getWalletTransactions`, `getDepositProducts`, `createSelfDeposit` |
| `gift-link.functions.ts` | `getGiftLink`, `validateClaimPassword`, `claimGiftLink`, `getUserGiftLinks` |
| `wishlist.functions.ts` | `isWishlistFeatureEnabled`, `getMyWishlist`, `createWishlist`, `updateWishlist`, `addCustomWishlistItem`, `addStoreWishlistItem`, `removeWishlistItem`, `reorderWishlistItems`, `markWishlistItemFulfilled`, `getPublicWishlist`, `getRecipientBankDetails`, `initializeWishlistPurchase` |
| `workspace-store.functions.ts` | `uploadStoreProductImage`, `listStoreProducts`, `getStoreProduct`, `createStoreProduct`, `updateStoreProduct`, `deleteStoreProduct`, `redeemStoreItem`, `getMyRedemptions`, `getFulfillmentQueue`, `approveRedemption`, `markFulfilled`, `rejectRedemption` |
| `bank-details.functions.ts` | `getMyBankDetails`, `upsertBankDetails` |

### Analytics, notifications, and platform

| Compatibility file | Exported functions |
| --- | --- |
| `workspace-analytics.functions.ts` | `getAnalyticsOverview`, `getValueBreakdown`, `getValueGapAnalysis`, `getValuePeopleBreakdown`, `getValueTrends`, `getCrossDepartmentValueMap`, `getPeopleInsights`, `getPointsAnalytics`, `getUpcomingMilestones`, `getDepartmentBreakdown`, `getHighlightAnalytics`, `getMilestoneAnalytics`, `getTurnoverOverview`, `getEngagementDistribution`, `getEngagementTrends`, `getDepartmentTurnoverMap`, `getManagerEngagementView`, `getTenureRiskAnalysis`, `getEngagementAttritionCorrelation`, `getEngagementRiskSummary`, `getAwardsAnalytics`, `getBadgeAnalytics`, `getEngagementBreakdown`, `getPointsTimeline`, `getTurnoverBenchmarks`, `getPredictiveRiskScores`, `getAttritionCorrelationReport`, `getEngagementWeights`, `updateEngagementWeights`, `resetEngagementWeights`, `getCrossDepartmentFlow`, `getTeamComparison`, `getManagerEffectiveness`, `getValueTrendsByDepartment` |
| `notification.functions.ts` | `getNotifications`, `markNotificationRead`, `markAllNotificationsRead`, `getUnreadCount` |
| `ai-agent.functions.ts` | `getAiAgentSettings`, `upsertAiAgentSettings`, `testAiConnection`, `getAiAgentVisibility`, `checkAiRateLimit`, `incrementAiUsage`, `enhanceMessage` |
| `assets.functions.ts` | `getActiveAssets`, `getDesignDefaults`, `proxyImageToDataUrl` |
| `upload.functions.ts` | `uploadContributionPhoto`, `uploadContributionAudio`, `uploadNodAudio`, `uploadMilestoneAudio`, `uploadWishlistItemImage`, `uploadCustomGiftImage`, `uploadAwardImage`, `uploadFeedMedia` |
| `gif.functions.ts` | `searchGifs`, `getTrendingGifs` |
| `dashboard.functions.ts` | `getUserUsername`, `getDashboardData` |

## Transport inventory

### HTTP routes

The API transport currently combines request parsing, authorization, queries, mutations, and provider calls in several places.

| Route family | Files |
| --- | --- |
| Authentication | `src/routes/api/auth/$.ts` |
| AI | `src/routes/api/ai/chat.ts` |
| Paystack webhook | `src/routes/api/webhooks/paystack.ts` |
| Open Graph rendering | `src/routes/api/og/$nodId.ts` |
| Health | `src/routes/api/v1/health.ts` |
| Versioned workspace API | `src/routes/api/v1/workspaces.$workspaceId.analytics.ts`, `audit-logs.ts`, `members.ts`, `operations.ts`, `recognitions.ts` |

### Cron and worker entry points

All cron routes currently authenticate with the shared cron secret and call application/database code in the route process.

`analytics-read-models`, `award-cycles`, `bonus-budget-reset`, `credit-expiry`, `engagement-snapshots`, `expiry-notifications`, `gift-link-expiry`, `group-nudges`, `highlight-budget-reset`, `highlight-publish`, `highlight-unpin`, `manager-nudges`, `milestones`, `points`, `process-queue`, `stale-orders`, and `streak-reminder`.

## Direct cross-module dependencies

These are the current high-value edges. They are allowed as tracked compatibility debt during Phase 1; the replacement column is the intended Phase 2+ boundary.

| Current caller | Current dependency | Coupling type | Intended replacement |
| --- | --- | --- | --- |
| Recognition functions | `workspace-auth.ts` and workspace membership tables | authorization and tenant read | Identity `AuthContext` and workspace access port |
| Recognition functions | `services/points.ts` and `pointsTransactions` | atomic points mutation | Recognition-owned `transferPoints` application command |
| Recognition functions | `notification.functions.ts` and email dispatch | post-commit side effect | `notification.requested.v1` event or notification intent command |
| Recognition functions | `services/storage.ts` and R2 | provider side effect | Platform storage port |
| Recognition functions | scheduled event queue | delayed publish/unpin | Platform scheduling command with typed event payload |
| Workspace import/provisioning | `departments.functions.ts` | direct department lookup | Workspaces query port |
| Commerce functions | wallet helpers in `store-credit.functions.ts` | cross-use-case balance mutation | Commerce wallet command with explicit transaction boundary |
| Commerce functions | scheduled event queue | stale order and credit expiry | Platform scheduled command; Commerce owns handler |
| Commerce webhook | audit writer | cross-module side effect | Platform audit port called after the Commerce transaction |
| Commerce webhook | gift links and wishlist tables | payment/fulfilment dual write | Commerce payment command plus versioned completion event |
| Scheduled handlers | orders, products, discounts, payments, wallet, recognition, notifications | handler writes multiple owners | One owner-specific handler per command/event; no shared handler transaction across modules unless explicitly approved |
| Analytics functions | recognition, points, membership, awards, badges, turnover tables | cross-module reporting reads | Analytics read ports and event-fed read models |
| Analytics outbox handler | analytics read-model tables | intended async edge | Versioned `analytics.refresh.requested.v1` contract and replayable consumer |
| API v1 routes | multiple modules plus idempotency/audit | transport-to-database coupling | Thin transport adapters over module public entry points |
| AI chat route | AI settings, users, workspace membership, provider SDK | transport/provider/authorization coupling | Platform AI application service with identity query port |

## Mixed-responsibility hotspots

These files currently combine transport, authorization, business rules, persistence, and side effects. They are the first candidates for characterization tests and later application-service extraction.

| Hotspot | Responsibilities currently combined | Risk |
| --- | --- | --- |
| `src/routes/api/webhooks/paystack.ts` | signature verification, webhook dedupe, payment/order mutation, wallet credit, gift-link fulfilment, audit | financial duplication or partial fulfilment |
| `src/lib/workspace-nods.functions.ts` | auth, tenant lookup, recognition write, points, badge/streak updates, email, feed effects | high-volume cross-module transaction |
| `src/lib/workspace-feed.functions.ts` | feed queries, reactions, comments, moderation, notifications, email, rate limiting | feed and notification coupling |
| `src/lib/workspace-highlight.functions.ts` | highlight lifecycle, scheduled work, points, notifications, email | delayed event replay and points correctness |
| `src/lib/store-credit.functions.ts` | wallet ledger, balance mutation, audit, expiry scheduling | financial invariant boundary |
| `src/lib/order.functions.ts` | cart/order validation, stock reservation, discounts, wallet use, stale-order scheduling | order and inventory atomicity |
| `src/lib/event-handlers.ts` | queue dispatch plus order, recognition, wallet, notification, and email writes | cross-owner worker writes |
| `src/lib/workspace-analytics.functions.ts` | authorization, analytical joins, read-model access, and configuration writes | reporting code can bypass read-model ownership |
| `src/routes/api/ai/chat.ts` | auth, workspace visibility, provider configuration, streaming transport, persistence | provider and transport cannot be extracted independently |

## Intended module public entry points

Phase 1 defines names and ownership. Phase 2 will create the TypeScript entry points and make the existing files compatibility adapters.

| Module | Planned entry point | Initial contract groups |
| --- | --- | --- |
| Identity | `src/modules/identity/public.ts` | auth context, session lookup, workspace access, permission checks, member/profile queries |
| Workspaces | `src/modules/workspaces/public.ts` | workspace lookup, membership administration, departments, teams, workspace settings |
| Recognition | `src/modules/recognition/public.ts` | create/publish recognition, feed reads, reactions/comments, points command, badges, awards |
| Commerce | `src/modules/commerce/public.ts` | catalogue, cart, order, payment, wallet, gift link, wishlist, fulfilment commands |
| Notifications | `src/modules/notifications/public.ts` | notification intent, preferences, template selection, delivery request, delivery result |
| Analytics | `src/modules/analytics/public.ts` | read-model queries, refresh command, backfill command, reporting queries |
| Platform | `src/modules/platform/public.ts` | audit, idempotency, rate limiting, scheduling, outbox, storage, health, webhook receipt |

Public entry points must expose application types and commands, not Drizzle rows, HTTP request objects, TanStack handlers, or provider SDK types.

## Boundary decisions

1. No runtime files move in Phase 1. This keeps public URLs, server-function inputs, response envelopes, and transaction behavior unchanged.
2. The shared schema barrel remains a known coupling hotspot. New code must use the ownership register to choose its owner; Phase 2 will replace the barrel with module-owned infrastructure imports.
3. Cross-module writes remain in place only where the current transaction is required for correctness. Each such edge is listed above and must gain a command or event replacement before extraction.
4. `analytics.refresh_day` is the only current outbox consumer contract. It is classified as a precursor to `analytics.refresh.requested.v1`, not a stable external event yet.
5. Existing scheduled event names remain compatibility names. New asynchronous commands must carry an owner, dedupe key, retry policy, and version before they are added.

## Decision log

| ID | Decision | Owner | Review trigger |
| --- | --- | --- | --- |
| ADR-001 | Keep one Neon database and one deployable application while ownership is established. | Tech lead | Revisit after two weeks of module telemetry and extraction gates. |
| ADR-002 | Assign `pointsTransactions` to Recognition for now because recognition and points must remain atomic. | Recognition owner | Revisit when a durable points command and reconciliation path exist. |
| ADR-003 | Keep `api/v1`, cron, and webhook handlers as compatibility transport adapters until module public APIs exist. | Platform owner | Revisit in Phase 2 when the first vertical slice uses an application service. |
| ADR-004 | Treat direct schema imports across owners as tracked debt; do not add new ones without a decision-log entry. | All contributors | Review in every Phase 2 pull request. |

## Phase 1 exit checklist

- [x] Every current table has one owner in the module ownership register.
- [x] Server-function modules and exports are catalogued.
- [x] API, cron, webhook, scheduled-event, and outbox surfaces are catalogued.
- [x] Provider and side-effect ownership is recorded.
- [x] Cross-module reads, writes, transactions, and side effects have intended replacements.
- [x] Mixed transport/business/persistence hotspots are identified.
- [x] Module public entry point names and contract groups are defined.
- [x] New direct cross-module dependency rule is recorded in the decision log.
