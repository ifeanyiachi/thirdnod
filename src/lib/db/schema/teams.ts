import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  decimal,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  unique,
  foreignKey,
} from 'drizzle-orm/pg-core'
import {
  milestoneTypeEnum,
  milestoneEventStatusEnum,
  donationStatusEnum,
  integrationTypeEnum,
  pointsTxTypeEnum,
  pointsBalanceTypeEnum,
  storeFulfillmentModeEnum,
  storeRedemptionStatusEnum,
} from './enums'
import { users } from './users'
import { workspaces, workspaceMembers } from './workspaces'
import { nods } from './nods'
import { orders } from './orders'

export const workspaceValues = pgTable(
  'workspace_values',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 60 }).notNull(),
    description: text(),
    emoji: varchar({ length: 10 }),
    color: varchar({ length: 7 }),
    displayOrder: integer('display_order').default(0),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_workspace_values_workspace').on(t.workspaceId),
    unique('uq_workspace_value_name').on(t.workspaceId, t.name),
  ],
)

export const nodValueTags = pgTable(
  'nod_value_tags',
  {
    id: uuid().primaryKey().defaultRandom(),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    workspaceValueId: uuid('workspace_value_id')
      .notNull()
      .references(() => workspaceValues.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_nod_value').on(t.nodId, t.workspaceValueId),
    index('idx_nod_value_tags_value').on(t.workspaceValueId),
  ],
)

export const customMilestoneTypes = pgTable(
  'custom_milestone_types',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 100 }).notNull(),
    description: text(),
    icon: varchar({ length: 10 }),
    color: varchar({ length: 7 }),
    triggerType: varchar('trigger_type', { length: 30 }).notNull(),
    triggerDays: integer('trigger_days'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_custom_milestone_name').on(t.workspaceId, t.name),
    index('idx_custom_milestone_workspace').on(t.workspaceId),
  ],
)

export const workspaceMilestoneConfigs = pgTable(
  'workspace_milestone_configs',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    milestoneType: milestoneTypeEnum('milestone_type'),
    customMilestoneTypeId: uuid('custom_milestone_type_id').references(
      () => customMilestoneTypes.id,
      { onDelete: 'cascade' },
    ),
    enabled: boolean().default(true).notNull(),
    celebrationMode: varchar('celebration_mode', { length: 20 })
      .default('auto_post')
      .notNull(),
    advanceNoticeDays: integer('advance_notice_days').default(3).notNull(),
    celebrationFormat: varchar('celebration_format', { length: 20 }).default('pile_on').notNull(),
    cardTheme: varchar('card_theme', { length: 30 }).default('classic'),
    pileOnEnabled: boolean('pile_on_enabled').default(true).notNull(),
    pileOnDeadlineDays: integer('pile_on_deadline_days').default(1).notNull(),
    autoPostTemplate: text('auto_post_template'),
    pointsToAward: integer('points_to_award').default(0).notNull(),
    pointsTiers: jsonb('points_tiers'),
    scope: varchar({ length: 20 }).default('company').notNull(),
    scheduledPublishTime: varchar('scheduled_publish_time', { length: 5 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_milestone_config_builtin').on(t.workspaceId, t.milestoneType),
    unique('uq_milestone_config_custom').on(
      t.workspaceId,
      t.customMilestoneTypeId,
    ),
    index('idx_milestone_configs_workspace').on(t.workspaceId),
  ],
)

export const milestoneEvents = pgTable(
  'milestone_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    type: milestoneTypeEnum().notNull(),
    eventDate: date('event_date').notNull(),
    yearsOfService: integer('years_of_service'),
    status: milestoneEventStatusEnum().default('pending'),
    nodId: uuid('nod_id').references(() => nods.id),
    customMilestoneTypeId: uuid('custom_milestone_type_id').references(
      () => customMilestoneTypes.id,
      { onDelete: 'set null' },
    ),
    pileOnOpensAt: timestamp('pile_on_opens_at'),
    pileOnClosesAt: timestamp('pile_on_closes_at'),
    pileOnReminderSent: boolean('pile_on_reminder_sent').default(false).notNull(),
    scope: varchar({ length: 20 }).default('company').notNull(),
    scheduledPublishAt: timestamp('scheduled_publish_at'),
    cardGeneratedAt: timestamp('card_generated_at'),
    cardUrl: varchar('card_url', { length: 500 }),
    cardAccessToken: varchar('card_access_token', { length: 64 }),
    celebrationFormat: varchar('celebration_format', { length: 20 }).default('pile_on'),
    cardTheme: varchar('card_theme', { length: 30 }),
    pointsAwarded: integer('points_awarded').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_milestone_event').on(
      t.workspaceId,
      t.memberId,
      t.type,
      t.eventDate,
    ),
    index('idx_milestone_events_workspace').on(t.workspaceId),
    index('idx_milestone_events_status').on(t.status),
  ],
)

export const milestoneMessages = pgTable(
  'milestone_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    milestoneEventId: uuid('milestone_event_id')
      .notNull()
      .references(() => milestoneEvents.id, { onDelete: 'cascade' }),
    authorMemberId: uuid('author_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    messageBody: text('message_body').notNull(),
    gifUrl: varchar('gif_url', { length: 500 }),
    audioUrl: varchar('audio_url', { length: 500 }),
    audioDuration: integer('audio_duration'),
    emojiStamp: varchar('emoji_stamp', { length: 10 }),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_milestone_message_author').on(
      t.milestoneEventId,
      t.authorMemberId,
    ),
    index('idx_milestone_messages_event').on(t.milestoneEventId),
  ],
)

export const milestoneMessageReactions = pgTable(
  'milestone_message_reactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => milestoneMessages.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    emoji: varchar({ length: 10 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_milestone_msg_reactions_msg').on(t.messageId),
    unique('uq_milestone_msg_reaction').on(t.messageId, t.memberId, t.emoji),
  ],
)

export const charities = pgTable(
  'charities',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, {
      onDelete: 'cascade',
    }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    logoUrl: varchar('logo_url', { length: 500 }),
    countryCode: varchar('country_code', { length: 3 }),
    payoutRef: jsonb('payout_ref'),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_charities_workspace').on(t.workspaceId)],
)

export const donations = pgTable(
  'donations',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    charityId: uuid('charity_id')
      .notNull()
      .references(() => charities.id),
    donorMemberId: uuid('donor_member_id')
      .notNull()
      .references(() => workspaceMembers.id),
    nodId: uuid('nod_id').references(() => nods.id),
    orderId: uuid('order_id').references(() => orders.id),
    amount: decimal({ precision: 10, scale: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    status: donationStatusEnum().default('pending'),
    externalTxId: varchar('external_tx_id', { length: 255 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_donations_workspace').on(t.workspaceId),
    index('idx_donations_nod').on(t.nodId),
  ],
)

export const workspaceIntegrations = pgTable(
  'workspace_integrations',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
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
  },
  (t) => [
    unique('uq_workspace_integration').on(t.workspaceId, t.type),
    index('idx_workspace_integrations_workspace').on(t.workspaceId),
  ],
)

export const pointsTransactions = pgTable(
  'points_transactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    balanceType: pointsBalanceTypeEnum('balance_type').notNull(),
    type: pointsTxTypeEnum().notNull(),
    points: integer().notNull(),
    nodId: uuid('nod_id').references(() => nods.id),
    refType: varchar('ref_type', { length: 40 }),
    refId: uuid('ref_id'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_points_tx_workspace').on(t.workspaceId),
    index('idx_points_tx_member').on(t.memberId),
    index('idx_points_tx_member_balance').on(t.memberId, t.balanceType),
    unique('uq_points_tx_idempotency').on(
      t.workspaceId,
      t.memberId,
      t.balanceType,
      t.type,
      t.refType,
      t.refId,
    ),
    foreignKey({
      name: 'fk_points_transactions_workspace_member',
      columns: [t.workspaceId, t.memberId],
      foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.id],
    }),
  ],
)

export const recognitionVotes = pgTable(
  'recognition_votes',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    nodId: uuid('nod_id')
      .notNull()
      .references(() => nods.id, { onDelete: 'cascade' }),
    voterMemberId: uuid('voter_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    pointsAwarded: integer('points_awarded').default(1),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_recognition_vote').on(t.nodId, t.voterMemberId),
    index('idx_recognition_votes_nod').on(t.nodId),
  ],
)

export const workspaceHighlightSettings = pgTable(
  'workspace_highlight_settings',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .unique()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    managersCanCreate: boolean('managers_can_create').default(true),
    requireApproval: boolean('require_approval').default(false),
    defaultPinDurationHours: integer('default_pin_duration_hours').default(72),
    maxPointsPerHighlight: integer('max_points_per_highlight').default(1000),
    monthlyHighlightBudget: integer('monthly_highlight_budget'),
    monthlyHighlightBudgetUsed: integer('monthly_highlight_budget_used').default(
      0,
    ),
    budgetPeriodStart: timestamp('budget_period_start'),
    defaultDistributionMode: varchar('default_distribution_mode', {
      length: 20,
    }).default('each'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_highlight_settings_workspace').on(t.workspaceId),
  ],
)

export const workspaceStoreProducts = pgTable(
  'workspace_store_products',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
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
  },
  (t) => [index('idx_workspace_store_products_workspace').on(t.workspaceId)],
)

export const workspaceStoreRedemptions = pgTable(
  'workspace_store_redemptions',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    storeProductId: uuid('store_product_id')
      .notNull()
      .references(() => workspaceStoreProducts.id),
    pointsSpent: integer('points_spent').notNull(),
    status: storeRedemptionStatusEnum().default('pending_approval'),
    fulfillmentNote: text('fulfillment_note'),
    handledByUserId: uuid('handled_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow(),
    fulfilledAt: timestamp('fulfilled_at'),
  },
  (t) => [
    index('idx_store_redemptions_workspace').on(t.workspaceId),
    index('idx_store_redemptions_member').on(t.memberId),
    index('idx_store_redemptions_status').on(t.status),
  ],
)
