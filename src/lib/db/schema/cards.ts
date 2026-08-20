import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core'
import { cardOccasionTypeEnum, cardStatusEnum } from './enums'
import { workspaces, workspaceMembers } from './workspaces'
import { nods } from './nods'

export const cardSigningEvents = pgTable('card_signing_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  workspaceId: uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  createdByMemberId: uuid('created_by_member_id')
    .notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  occasionType: cardOccasionTypeEnum('occasion_type').notNull(),
  title: varchar('title', { length: 200 }).notNull(),
  personalNote: text('personal_note'),
  cardTheme: varchar('card_theme', { length: 30 }).default('classic'),
  scope: varchar('scope', { length: 20 }).default('company'),
  scopeEntityId: uuid('scope_entity_id'),
  status: cardStatusEnum('status').default('draft').notNull(),
  closesAt: timestamp('closes_at', { withTimezone: true }),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  cardAccessToken: varchar('card_access_token', { length: 64 }),
  cardUrl: varchar('card_url', { length: 500 }),
  nodId: uuid('nod_id').references(() => nods.id, { onDelete: 'set null' }),
  pointsToAward: integer('points_to_award').default(0),
  reminderSent: boolean('reminder_sent').default(false),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
})

export const cardSigningRecipients = pgTable(
  'card_signing_recipients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cardEventId: uuid('card_event_id')
      .notNull()
      .references(() => cardSigningEvents.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique().on(t.cardEventId, t.memberId)],
)

export const cardSigningMessages = pgTable(
  'card_signing_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    cardEventId: uuid('card_event_id')
      .notNull()
      .references(() => cardSigningEvents.id, { onDelete: 'cascade' }),
    authorMemberId: uuid('author_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    messageBody: text('message_body').notNull(),
    gifUrl: varchar('gif_url', { length: 500 }),
    audioUrl: varchar('audio_url', { length: 500 }),
    audioDuration: integer('audio_duration'),
    emojiStamp: varchar('emoji_stamp', { length: 10 }),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique().on(t.cardEventId, t.authorMemberId)],
)

export const cardSigningMessageReactions = pgTable(
  'card_signing_message_reactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    messageId: uuid('message_id')
      .notNull()
      .references(() => cardSigningMessages.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    emoji: varchar('emoji', { length: 10 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique().on(t.messageId, t.memberId, t.emoji)],
)
