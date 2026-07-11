import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import { users } from './users'
import { encryptedText } from './custom-types'

export const emailTemplates = pgTable(
  'email_templates',
  {
    id: uuid().primaryKey().defaultRandom(),
    slug: varchar({ length: 100 }).unique().notNull(),
    name: varchar({ length: 255 }).notNull(),
    subject: varchar({ length: 255 }).notNull(),
    htmlBody: text('html_body').notNull(),
    textBody: text('text_body'),
    variables: jsonb().default([]),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_email_templates_slug').on(t.slug)],
)

export const socialMediaConnections = pgTable(
  'social_media_connections',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: varchar({ length: 50 }).notNull(),
    platformUserId: varchar('platform_user_id', { length: 255 }),
    accessTokenEncrypted: encryptedText('access_token_encrypted'),
    refreshTokenEncrypted: encryptedText('refresh_token_encrypted'),
    tokenExpiresAt: timestamp('token_expires_at'),
    isActive: boolean('is_active').default(true),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_social_connections_user').on(t.userId),
    index('idx_social_connections_platform').on(t.platform),
  ],
)

export const platformSettings = pgTable('platform_settings', {
  id: uuid().primaryKey().defaultRandom(),
  key: varchar({ length: 100 }).unique().notNull(),
  value: jsonb().notNull(),
  description: varchar({ length: 500 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const featureFlags = pgTable(
  'feature_flags',
  {
    id: uuid().primaryKey().defaultRandom(),
    key: varchar({ length: 100 }).unique().notNull(),
    enabled: boolean().default(false),
    description: varchar({ length: 500 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_feature_flags_key').on(t.key)],
)
