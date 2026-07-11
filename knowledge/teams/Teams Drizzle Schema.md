# Teams — Drizzle Schema

Parent: Thirdnod for Teams · The actual Drizzle/TypeScript for the Teams migration. Conceptual descriptions are on the **Database Schema** page. Follows existing `pgTable` conventions; export every new table from `schema/index.ts`. New column types `date` need importing from `drizzle-orm/pg-core` (schema currently uses only `timestamp`).

## Enums (`enums.ts`)

```tsx
export const milestoneTypeEnum = pgEnum('milestone_type', [
  'birthday', 'work_anniversary',
])
export const milestoneEventStatusEnum = pgEnum('milestone_event_status', [
  'pending', 'auto_posted', 'notified', 'completed', 'skipped',
])
export const rewardTypeEnum = pgEnum('reward_type', [
  'gift_card', 'donation', 'shop_product', 'store_item',
])
export const donationStatusEnum = pgEnum('donation_status', [
  'pending', 'completed', 'failed', 'refunded',
])
export const integrationTypeEnum = pgEnum('integration_type', [
  'slack', 'microsoft_teams', 'whatsapp',
])
export const recognitionModeEnum = pgEnum('recognition_mode', [
  'cash', 'points', 'hybrid',
])
export const voteCostModeEnum = pgEnum('vote_cost_mode', [
  'allowance', 'free_capped', 'free',
])
export const pointsTxTypeEnum = pgEnum('points_tx_type', [
  'allowance_grant', 'given', 'received',
  'vote_given', 'vote_received',
  'redeemed', 'refund', 'adjustment', 'expired',
])
export const pointsBalanceTypeEnum = pgEnum('points_balance_type', [
  'allowance', 'redeemable',
])
export const storeFulfillmentModeEnum = pgEnum('store_fulfillment_mode', [
  'auto', 'approval',
])
export const storeRedemptionStatusEnum = pgEnum('store_redemption_status', [
  'pending_approval', 'approved', 'fulfilled', 'rejected', 'cancelled',
])
```

Extend `notificationTypeEnum` with: `recognition_received`, `recognition_value_tagged`, `budget_low`, `milestone_upcoming`, `reward_redeemed`, `points_received`, `points_voted`, `allowance_granted`, `redemption_status`.

## Column additions

```tsx
// workspaceMembers — add
managerMemberId: uuid('manager_member_id'),            // self-FK → workspaceMembers.id, set null on delete
dateOfBirth: date('date_of_birth'),
employmentStartDate: date('employment_start_date'),
whatsappOptIn: boolean('whatsapp_opt_in').default(false),
status: varchar('status', { length: 20 }).default('active'),
pointsAllowanceRemaining: integer('points_allowance_remaining').default(0),
pointsRedeemableBalance: integer('points_redeemable_balance').default(0),
pointsAllowancePeriodStart: timestamp('points_allowance_period_start'),
pointsEarnedLifetime: integer('points_earned_lifetime').default(0),

// workspaces — add
autoCelebrateBirthdays: boolean('auto_celebrate_birthdays').default(false),
autoCelebrateAnniversaries: boolean('auto_celebrate_anniversaries').default(false),
celebrationMode: varchar('celebration_mode', { length: 20 }).default('notify'),
allowDonationRewards: boolean('allow_donation_rewards').default(true),
recognitionMode: recognitionModeEnum('recognition_mode').default('points'),
pointValue: decimal('point_value', { precision: 10, scale: 2 }),
monthlyPointsAllowance: integer('monthly_points_allowance').default(0),
voteCostMode: voteCostModeEnum('vote_cost_mode').default('allowance'),
maxVotesPerRecognition: integer('max_votes_per_recognition'),
pointsExpireMonths: integer('points_expire_months'),
```

## Tables

```tsx
export const workspaceValues = pgTable('workspace_values', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 60 }).notNull(),
  description: text(),
  emoji: varchar({ length: 10 }),
  color: varchar({ length: 7 }),
  displayOrder: integer('display_order').default(0),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  index('idx_workspace_values_workspace').on(t.workspaceId),
  unique('uq_workspace_value_name').on(t.workspaceId, t.name),
])

export const noteValueTags = pgTable('note_value_tags', {
  id: uuid().primaryKey().defaultRandom(),
  noteId: uuid('note_id').notNull()
    .references(() => notes.id, { onDelete: 'cascade' }),
  workspaceValueId: uuid('workspace_value_id').notNull()
    .references(() => workspaceValues.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow(),
}, (t) => [
  unique('uq_note_value').on(t.noteId, t.workspaceValueId),
  index('idx_note_value_tags_value').on(t.workspaceValueId),
])

export const milestoneEvents = pgTable('milestone_events', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  type: milestoneTypeEnum().notNull(),
  eventDate: date('event_date').notNull(),
  yearsOfService: integer('years_of_service'),
  status: milestoneEventStatusEnum().default('pending'),
  noteId: uuid('note_id').references(() => notes.id),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  unique('uq_milestone_event').on(t.workspaceId, t.memberId, t.type, t.eventDate),
  index('idx_milestone_events_workspace').on(t.workspaceId),
  index('idx_milestone_events_status').on(t.status),
])

export const charities = pgTable('charities', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 255 }).notNull(),
  description: text(),
  logoUrl: varchar('logo_url', { length: 500 }),
  countryCode: varchar('country_code', { length: 3 }),
  payoutRef: jsonb('payout_ref'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [index('idx_charities_workspace').on(t.workspaceId)])

export const donations = pgTable('donations', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  charityId: uuid('charity_id').notNull().references(() => charities.id),
  donorMemberId: uuid('donor_member_id').notNull()
    .references(() => workspaceMembers.id),
  noteId: uuid('note_id').references(() => notes.id),
  orderId: uuid('order_id'),
  amount: decimal({ precision: 10, scale: 2 }).notNull(),
  currencyCode: varchar('currency_code', { length: 3 }).notNull(),
  status: donationStatusEnum().default('pending'),
  externalTxId: varchar('external_tx_id', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  index('idx_donations_workspace').on(t.workspaceId),
  index('idx_donations_note').on(t.noteId),
])

export const workspaceIntegrations = pgTable('workspace_integrations', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  type: integrationTypeEnum().notNull(),
  externalTeamId: varchar('external_team_id', { length: 255 }),
  defaultChannelId: varchar('default_channel_id', { length: 255 }),
  accessTokenEnc: text('access_token_enc'),
  config: jsonb().default({}),
  isActive: boolean('is_active').default(true),
  connectedByUserId: uuid('connected_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  unique('uq_workspace_integration').on(t.workspaceId, t.type),
  index('idx_workspace_integrations_workspace').on(t.workspaceId),
])

export const pointsTransactions = pgTable('points_transactions', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  balanceType: pointsBalanceTypeEnum('balance_type').notNull(),
  type: pointsTxTypeEnum().notNull(),
  points: integer().notNull(),
  noteId: uuid('note_id').references(() => notes.id),
  refType: varchar('ref_type', { length: 40 }),
  refId: uuid('ref_id'),
  createdAt: timestamp('created_at').defaultNow(),
}, (t) => [
  index('idx_points_tx_workspace').on(t.workspaceId),
  index('idx_points_tx_member').on(t.memberId),
  index('idx_points_tx_member_balance').on(t.memberId, t.balanceType),
])

export const recognitionVotes = pgTable('recognition_votes', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  noteId: uuid('note_id').notNull()
    .references(() => notes.id, { onDelete: 'cascade' }),
  voterMemberId: uuid('voter_member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  pointsAwarded: integer('points_awarded').default(1),
  createdAt: timestamp('created_at').defaultNow(),
}, (t) => [
  unique('uq_recognition_vote').on(t.noteId, t.voterMemberId),
  index('idx_recognition_votes_note').on(t.noteId),
])

export const workspaceStoreProducts = pgTable('workspace_store_products', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 255 }).notNull(),
  description: text(),
  imageUrl: varchar('image_url', { length: 500 }),
  category: varchar({ length: 100 }),
  pointsPrice: integer('points_price').notNull(),
  stockQuantity: integer('stock_quantity'),
  fulfillmentMode: storeFulfillmentModeEnum('fulfillment_mode').default('approval'),
  isActive: boolean('is_active').default(true),
  displayOrder: integer('display_order').default(0),
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [index('idx_workspace_store_products_workspace').on(t.workspaceId)])

export const workspaceStoreRedemptions = pgTable('workspace_store_redemptions', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  storeProductId: uuid('store_product_id').notNull()
    .references(() => workspaceStoreProducts.id),
  pointsSpent: integer('points_spent').notNull(),
  status: storeRedemptionStatusEnum().default('pending_approval'),
  fulfillmentNote: text('fulfillment_note'),
  handledByUserId: uuid('handled_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow(),
  fulfilledAt: timestamp('fulfilled_at'),
}, (t) => [
  index('idx_store_redemptions_workspace').on(t.workspaceId),
  index('idx_store_redemptions_member').on(t.memberId),
  index('idx_store_redemptions_status').on(t.status),
])
```

Points → gift-card redemptions reuse `orders` / `payments` / `giftCardTransactions` (with `workspaceId` set, company charged at redemption — no float), recorded in `pointsTransactions` as `redeemed`.