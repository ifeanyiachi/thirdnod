import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  timestamp,
  index,
} from 'drizzle-orm/pg-core'
import { noteStatusEnum } from './enums'
import { users } from './users'
import { workspaces } from './workspaces'

export const groupNotes = pgTable(
  'group_notes',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizerId: uuid('organizer_id')
      .notNull()
      .references(() => users.id),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    title: varchar({ length: 255 }),
    status: noteStatusEnum().default('draft'),
    isOpen: boolean('is_open').default(true),
    inviteCode: varchar('invite_code', { length: 20 }).unique().notNull(),
    submissionDeadline: timestamp('submission_deadline'),
    publishedAt: timestamp('published_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_group_notes_organizer_id').on(t.organizerId),
    index('idx_group_notes_workspace_id').on(t.workspaceId),
    index('idx_group_notes_invite_code').on(t.inviteCode),
    index('idx_group_notes_status').on(t.status),
  ],
)

export const groupNoteContributors = pgTable(
  'group_note_contributors',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupNoteId: uuid('group_note_id')
      .notNull()
      .references(() => groupNotes.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    contributorName: varchar('contributor_name', { length: 255 }).notNull(),
    contributorEmail: varchar('contributor_email', { length: 255 }),
    noteId: uuid('note_id'),
    photoUrl: varchar('photo_url', { length: 500 }),
    isApproved: boolean('is_approved').default(true),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_group_contributors_group_id').on(t.groupNoteId),
    index('idx_group_contributors_user_id').on(t.userId),
    index('idx_group_contributors_note_id').on(t.noteId),
  ],
)
