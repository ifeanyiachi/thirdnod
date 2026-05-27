import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  unique,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import {
  noteStatusEnum,
  noteTypeEnum,
  deliveryChannelEnum,
  deliveryStatusEnum,
  physicalDeliveryTypeEnum,
} from './enums'
import { users } from './users'
import { groupNotes } from './group-notes'
import { workspaces } from './workspaces'
import { tsvector } from './custom-types'

export const notes = pgTable(
  'notes',
  {
    id: uuid().primaryKey().defaultRandom(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id),
    groupNoteId: uuid('group_note_id').references(() => groupNotes.id, {
      onDelete: 'cascade',
    }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    status: noteStatusEnum().default('draft'),
    noteType: noteTypeEnum('note_type').default('individual'),
    messageBody: text('message_body').notNull(),
    summary: varchar({ length: 150 }),
    audioUrl: varchar('audio_url', { length: 500 }),
    audioDurationSecs: integer('audio_duration_secs'),
    customization: jsonb().notNull().default({}),
    isCoverCard: boolean('is_cover_card').default(false),
    scheduledAt: timestamp('scheduled_at'),
    publishedAt: timestamp('published_at'),
    hiddenFromWall: boolean('hidden_from_wall').default(false),
    featuredOnWall: boolean('featured_on_wall').default(false),
    searchVector: tsvector('search_vector'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_notes_sender_id').on(t.senderId),
    index('idx_notes_group_note_id').on(t.groupNoteId),
    index('idx_notes_workspace_id').on(t.workspaceId),
    index('idx_notes_status').on(t.status),
    index('idx_notes_note_type').on(t.noteType),
    index('idx_notes_published_at').on(t.publishedAt),
    index('idx_notes_featured_on_wall').on(t.featuredOnWall),
    index('idx_notes_hidden_from_wall').on(t.hiddenFromWall),
  ],
)

export const noteRecipients = pgTable(
  'note_recipients',
  {
    id: uuid().primaryKey().defaultRandom(),
    noteId: uuid('note_id').references(() => notes.id, {
      onDelete: 'cascade',
    }),
    groupNoteId: uuid('group_note_id').references(() => groupNotes.id, {
      onDelete: 'cascade',
    }),
    recipientName: varchar('recipient_name', { length: 255 }).notNull(),
    email: varchar({ length: 255 }),
    phoneNumber: varchar('phone_number', { length: 50 }),
    instagramHandle: varchar('instagram_handle', { length: 100 }),
    twitterHandle: varchar('twitter_handle', { length: 100 }),
    facebookProfile: varchar('facebook_profile', { length: 255 }),
    deliveryAddress: jsonb('delivery_address'),
    sendPhysicalCopy: boolean('send_physical_copy').default(false),
    physicalType: physicalDeliveryTypeEnum('physical_type'),
    claimedByUserId: uuid('claimed_by_user_id').references(() => users.id),
    claimCode: varchar('claim_code', { length: 20 }).unique(),
    claimedAt: timestamp('claimed_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_note_recipients_note_id').on(t.noteId),
    index('idx_note_recipients_group_note_id').on(t.groupNoteId),
    index('idx_note_recipients_email').on(t.email),
    index('idx_note_recipients_claimed_by').on(t.claimedByUserId),
    index('idx_note_recipients_claim_code').on(t.claimCode),
    check(
      'note_or_group_note_required',
      sql`${t.noteId} IS NOT NULL OR ${t.groupNoteId} IS NOT NULL`,
    ),
  ],
)

export const noteTags = pgTable(
  'note_tags',
  {
    id: uuid().primaryKey().defaultRandom(),
    noteId: uuid('note_id').references(() => notes.id, {
      onDelete: 'cascade',
    }),
    groupNoteId: uuid('group_note_id').references(() => groupNotes.id, {
      onDelete: 'cascade',
    }),
    tag: varchar({ length: 50 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_note_tags_note_id').on(t.noteId),
    index('idx_note_tags_group_note_id').on(t.groupNoteId),
    index('idx_note_tags_tag').on(t.tag),
    check(
      'tag_note_or_group_required',
      sql`${t.noteId} IS NOT NULL OR ${t.groupNoteId} IS NOT NULL`,
    ),
  ],
)

export const noteDeliveries = pgTable(
  'note_deliveries',
  {
    id: uuid().primaryKey().defaultRandom(),
    noteId: uuid('note_id').references(() => notes.id, {
      onDelete: 'cascade',
    }),
    groupNoteId: uuid('group_note_id').references(() => groupNotes.id, {
      onDelete: 'cascade',
    }),
    channel: deliveryChannelEnum().notNull(),
    status: deliveryStatusEnum().default('pending'),
    deliveredAt: timestamp('delivered_at'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_note_deliveries_note_id').on(t.noteId),
    index('idx_note_deliveries_group_note_id').on(t.groupNoteId),
    index('idx_note_deliveries_channel').on(t.channel),
    index('idx_note_deliveries_status').on(t.status),
    check(
      'delivery_note_or_group_required',
      sql`${t.noteId} IS NOT NULL OR ${t.groupNoteId} IS NOT NULL`,
    ),
  ],
)

export const noteReactions = pgTable(
  'note_reactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    noteId: uuid('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    emoji: varchar({ length: 10 }).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_note_reactions_note_id').on(t.noteId),
    index('idx_note_reactions_user_id').on(t.userId),
    unique('uq_note_reactions').on(t.noteId, t.userId, t.emoji),
  ],
)

export const noteResponses = pgTable(
  'note_responses',
  {
    id: uuid().primaryKey().defaultRandom(),
    noteId: uuid('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    responseBody: text('response_body').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_note_responses_note_id').on(t.noteId),
    index('idx_note_responses_user_id').on(t.userId),
  ],
)

export const pinnedNotes = pgTable(
  'pinned_notes',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    noteId: uuid('note_id')
      .notNull()
      .references(() => notes.id, { onDelete: 'cascade' }),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [unique('uq_pinned_notes').on(t.userId, t.noteId)],
)
