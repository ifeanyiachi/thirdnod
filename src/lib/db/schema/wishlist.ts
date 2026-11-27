import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  decimal,
  timestamp,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import { wishlistItemTypeEnum } from './enums'
import { users } from './users'
import { products } from './shop'
import { payments } from './orders'
import { encryptedText } from './custom-types'

export const wishlists = pgTable(
  'wishlists',
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .unique()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: varchar({ length: 255 }),
    isActive: boolean('is_active').default(false),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [index('idx_wishlists_user_id').on(t.userId)],
)

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    wishlistId: uuid('wishlist_id')
      .notNull()
      .references(() => wishlists.id, { onDelete: 'cascade' }),
    itemType: wishlistItemTypeEnum('item_type').notNull(),
    name: varchar({ length: 255 }),
    description: text(),
    imageUrl: varchar('image_url', { length: 500 }),
    price: decimal({ precision: 12, scale: 2 }),
    currencyCode: varchar('currency_code', { length: 3 }).default('NGN'),
    productId: uuid('product_id').references(() => products.id, {
      onDelete: 'set null',
    }),
    isFulfilled: boolean('is_fulfilled').default(false),
    fulfilledAt: timestamp('fulfilled_at'),
    fulfilledByUserId: uuid('fulfilled_by_user_id').references(
      () => users.id,
      { onDelete: 'set null' },
    ),
    displayOrder: integer('display_order').default(0),
    /** Running total of completed contributions (custom items). */
    amountRaised: decimal('amount_raised', { precision: 12, scale: 2 }).notNull().default('0'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_wishlist_items_wishlist_id').on(t.wishlistId),
    index('idx_wishlist_items_product_id').on(t.productId),
    index('idx_wishlist_items_fulfilled').on(t.isFulfilled),
  ],
)

/** One row per chip-in checkout toward a custom item; credited to the owner's wallet as store credit. */
export const wishlistContributions = pgTable(
  'wishlist_contributions',
  {
    id: uuid().primaryKey().defaultRandom(),
    wishlistItemId: uuid('wishlist_item_id')
      .notNull()
      .references(() => wishlistItems.id, { onDelete: 'cascade' }),
    contributorUserId: uuid('contributor_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    amount: decimal({ precision: 12, scale: 2 }).notNull(),
    currencyCode: varchar('currency_code', { length: 3 }).notNull().default('NGN'),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    status: varchar({ length: 20 }).$type<'pending' | 'completed' | 'failed'>().notNull().default('pending'),
    message: varchar({ length: 500 }),
    createdAt: timestamp('created_at').defaultNow(),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    index('idx_wishlist_contributions_item').on(t.wishlistItemId),
    index('idx_wishlist_contributions_contributor').on(t.contributorUserId),
    uniqueIndex('uq_wishlist_contributions_payment').on(t.paymentId),
    check('chk_wishlist_contributions_status', sql`${t.status} IN ('pending', 'completed', 'failed')`),
    check('chk_wishlist_contributions_amount', sql`${t.amount} > 0`),
  ],
)

export const userBankDetails = pgTable('user_bank_details', {
  id: uuid().primaryKey().defaultRandom(),
  userId: uuid('user_id')
    .unique()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  bankName: varchar('bank_name', { length: 255 }).notNull(),
  accountNumber: encryptedText('account_number').notNull(),
  accountName: varchar('account_name', { length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
})
