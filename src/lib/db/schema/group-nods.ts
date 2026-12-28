import { sql } from 'drizzle-orm'
import {
  pgTable,
  uuid,
  varchar,
  boolean,
  integer,
  timestamp,
  index,
  uniqueIndex,
  jsonb,
  text,
} from 'drizzle-orm/pg-core'
import { nodStatusEnum, giftModeEnum } from './enums'
import { users } from './users'
import { workspaces } from './workspaces'
import { nods } from './nods'
import { products } from './shop'
import { designAssets } from './assets'
import { nodSwatches, fonts } from './assets'
import { encryptedText } from './custom-types'

export const groupNods = pgTable(
  'group_nods',
  {
    id: uuid().primaryKey().defaultRandom(),
    organizerId: uuid('organizer_id')
      .notNull()
      .references(() => users.id),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    title: varchar({ length: 255 }),
    // The ≤100-char card line shown on the card the recipient opens
    // (distinct from each contributor's long message body).
    description: varchar({ length: 100 }),
    // Occasion key (see src/lib/occasions.ts) — drives the "Gathering" palette
    // across the contribute/reveal acts. Nullable: pre-existing rows and
    // untagged nods fall back to the base coral palette.
    occasion: varchar({ length: 32 }),
    status: nodStatusEnum().default('draft'),
    isOpen: boolean('is_open').default(true),
    // The signing link everyone shares (/s/).
    inviteCode: varchar('invite_code', { length: 20 }).unique().notNull(),
    // Made when the card is sent; null on cards sent before 0059, which keep their long links.
    publicCode: varchar('public_code', { length: 16 }),
    // Opens the card as its recipient: gifts, address and thank-you. Only the organizer may see it.
    recipientCode: varchar('recipient_code', { length: 16 }),
    submissionDeadline: timestamp('submission_deadline'),
    themeLocked: boolean('theme_locked').default(false),
    lockedBackgroundId: uuid('locked_background_id').references(
      () => designAssets.id,
    ),
    lockedSwatchId: uuid('locked_swatch_id').references(
      () => nodSwatches.id,
    ),
    giftMode: giftModeEnum('gift_mode').default('none'),
    collectiveGiftId: uuid('collective_gift_id').references(
      () => products.id,
    ),
    collectiveGiftTarget: integer('collective_gift_target'),
    customGiftItems: jsonb('custom_gift_items').$type<{ name: string; description?: string; price: number; imageUrl?: string; productId?: string }[] | null>(),
    fundingAccountDetails: text('funding_account_details'),
    // Cover (all optional; none set = the occasion palette). See lib/group-cover.ts.
    coverDesignId: uuid('cover_design_id').references(() => designAssets.id, { onDelete: 'set null' }),
    coverAccent: varchar('cover_accent', { length: 7 }),
    coverFontId: uuid('cover_font_id').references(() => fonts.id, { onDelete: 'set null' }),
    coverPhotoUrl: varchar('cover_photo_url', { length: 500 }),
    autoNudgeEnabled: boolean('auto_nudge_enabled').default(true),
    lastManualNudgeAt: timestamp('last_manual_nudge_at'),
    publishedAt: timestamp('published_at'),
    // Phase 5: send at this instant (cron publishes it); null = not scheduled.
    scheduledPublishAt: timestamp('scheduled_publish_at', { withTimezone: true }),
    // Phase 6: the recipient's "Thank everyone" note (no account needed).
    thankYouNote: varchar('thank_you_note', { length: 1000 }),
    thankedAt: timestamp('thanked_at', { withTimezone: true }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_group_nods_organizer_id').on(t.organizerId),
    index('idx_group_nods_workspace_id').on(t.workspaceId),
    index('idx_group_nods_invite_code').on(t.inviteCode),
    index('idx_group_nods_status').on(t.status),
    uniqueIndex('uq_group_nods_public_code').on(t.publicCode),
    uniqueIndex('uq_group_nods_recipient_code').on(t.recipientCode),
  ],
)

export const groupNodContributors = pgTable(
  'group_nod_contributors',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupNodId: uuid('group_nod_id')
      .notNull()
      .references(() => groupNods.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    contributorName: varchar('contributor_name', { length: 255 }).notNull(),
    contributorEmail: encryptedText('contributor_email'),
    // Deterministic keyed hash of the normalized email (see
    // lib/contributor-email-hash.ts) — the encrypted column can't be matched.
    contributorEmailHash: varchar('contributor_email_hash', { length: 64 }),
    contributorPhone: encryptedText('contributor_phone'),
    nodId: uuid('nod_id').references(() => nods.id),
    photoUrl: varchar('photo_url', { length: 500 }),
    giftProductId: uuid('gift_product_id').references(() => products.id),
    chipInAmount: integer('chip_in_amount'),
    // "Everyone brings their own": a gift promise that isn't a shop product.
    ownGiftNote: varchar('own_gift_note', { length: 280 }),
    // Contributor's pledge/name privacy choice; when true the reveal + any
    // contributor-facing pledge list render "Anonymous" (real name is
    // returned only to the creator's authenticated dashboard queries).
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    // How this person was invited — drives the roster + reminders.
    // One of: 'email' | 'whatsapp' | 'link'.
    inviteChannel: varchar('invite_channel', { length: 16 }),
    // This person's own signing link (/s/). It opens their card for editing, so only they and the
    // organizer may see it. Null for anyone who wasn't invited by name.
    inviteCode: varchar('invite_code', { length: 16 }),
    // Set the first time an invited person opens the invite/contribute page
    // (drives the "opened vs written" roster split).
    openedAt: timestamp('opened_at'),
    isLate: boolean('is_late').default(false),
    isApproved: boolean('is_approved').default(true),
    displayOrder: integer('display_order').default(0),
    nudgeSentAt: timestamp('nudge_sent_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_group_contributors_group_id').on(t.groupNodId),
    index('idx_group_contributors_user_id').on(t.userId),
    index('idx_group_contributors_nod_id').on(t.nodId),
    index('idx_group_contributors_email_hash').on(t.groupNodId, t.contributorEmailHash),
    uniqueIndex('uq_group_contributors_invite_code').on(t.inviteCode),
  ],
)

// The public group page's own reactions and comments (migration 0051).
export const groupNodReactions = pgTable(
  'group_nod_reactions',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupNodId: uuid('group_nod_id')
      .notNull()
      .references(() => groupNods.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    emoji: varchar({ length: 10 }).notNull(),
    // sha256 of a guest's browser key (no account); null for users.
    guestKey: varchar('guest_key', { length: 64 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_group_nod_reactions_group_id').on(t.groupNodId),
    uniqueIndex('uq_group_nod_reactions').on(t.groupNodId, t.userId, t.emoji),
    uniqueIndex('uq_group_nod_reactions_guest')
      .on(t.groupNodId, t.guestKey, t.emoji)
      .where(sql`${t.guestKey} IS NOT NULL`),
  ],
)

export const groupNodResponses = pgTable(
  'group_nod_responses',
  {
    id: uuid().primaryKey().defaultRandom(),
    groupNodId: uuid('group_nod_id')
      .notNull()
      .references(() => groupNods.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    responseBody: text('response_body').notNull(),
    // A commenter without an account: sha256 of their browser key, and the name they gave.
    guestKey: varchar('guest_key', { length: 64 }),
    guestName: varchar('guest_name', { length: 80 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_group_nod_responses_group_id').on(t.groupNodId)],
)
