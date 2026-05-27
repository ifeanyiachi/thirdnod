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
} from 'drizzle-orm/pg-core'
import { assetTypeEnum } from './enums'

export const noteSwatches = pgTable('note_swatches', {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 255 }).notNull(),
  previewUrl: varchar('preview_url', { length: 500 }),
  customization: jsonb().notNull().default({}),
  isActive: boolean('is_active').default(true),
  displayOrder: integer('display_order').default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const designAssets = pgTable(
  'design_assets',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    type: assetTypeEnum().notNull(),
    fileUrl: varchar('file_url', { length: 500 }),
    thumbnailUrl: varchar('thumbnail_url', { length: 500 }),
    colorHex: varchar('color_hex', { length: 7 }),
    metadata: jsonb().default({}),
    isActive: boolean('is_active').default(true),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_design_assets_type').on(t.type),
    index('idx_design_assets_active').on(t.isActive),
  ],
)

export const fonts = pgTable('fonts', {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 100 }).notNull(),
  familyName: varchar('family_name', { length: 100 }).notNull(),
  fileUrl: varchar('file_url', { length: 500 }).notNull(),
  previewUrl: varchar('preview_url', { length: 500 }),
  category: varchar({ length: 50 }),
  isActive: boolean('is_active').default(true),
  displayOrder: integer('display_order').default(0),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})

export const noteTemplates = pgTable(
  'note_templates',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    occasion: varchar({ length: 100 }),
    thumbnailUrl: varchar('thumbnail_url', { length: 500 }),
    customization: jsonb().notNull().default({}),
    messageStarter: text('message_starter'),
    isActive: boolean('is_active').default(true),
    isFeatured: boolean('is_featured').default(false),
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_note_templates_occasion').on(t.occasion),
    index('idx_note_templates_active').on(t.isActive),
    index('idx_note_templates_featured').on(t.isFeatured),
  ],
)
