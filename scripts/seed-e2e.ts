/**
 * E2E fixture for CI: the shared test user the personal-product specs sign in as
 * (tests/e2e/auth.setup.ts). Run after `db:migrate` and `db:seed`. Idempotent.
 * Refuses to run against anything but the local proxy database (db.localtest.me).
 */
import { neon } from '@neondatabase/serverless'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/neon-http'
import { hashPassword } from 'better-auth/crypto'
import { featureFlags } from '../src/lib/db/schema/platform'
import { accounts, users } from '../src/lib/db/schema/users'
import { userBankDetails, wishlists } from '../src/lib/db/schema/wishlist'
import { useLocalNeonProxy } from '../src/lib/db/local-proxy'

const url = process.env.DATABASE_URL
if (!url || new URL(url).hostname !== 'db.localtest.me') {
  console.error('seed-e2e only runs against the local CI database (db.localtest.me).')
  process.exit(1)
}
useLocalNeonProxy(url)
const db = drizzle({ client: neon(url) })

const EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const PASSWORD = process.env.E2E_PASSWORD ?? 'password'

const [user] = await db
  .insert(users)
  .values({ email: EMAIL, name: 'Ifeanyi', displayName: 'Ifeanyi', username: 'ifeanyi', emailVerified: true, status: 'active' })
  .onConflictDoNothing({ target: users.email })
  .returning({ id: users.id })

if (user) {
  await db.insert(accounts).values({
    userId: user.id,
    accountId: user.id,
    providerId: 'credential',
    password: await hashPassword(PASSWORD),
  })
  console.log(`seed-e2e: created ${EMAIL}`)
} else {
  console.log(`seed-e2e: ${EMAIL} already exists`)
}

// The wishlist specs add a custom item, which needs the feature on, a wishlist, a payout
// account and a shipping address.
await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, 'wishlist_enabled'))
const [{ id: userId }] = await db.select({ id: users.id }).from(users).where(eq(users.email, EMAIL))
await db
  .update(users)
  .set({ shippingAddress: { street: '1 Test Street', state: 'Lagos', country: 'Nigeria' } })
  .where(eq(users.id, userId))
await db.insert(wishlists).values({ userId, title: 'Test wishlist', isActive: true }).onConflictDoNothing()
await db
  .insert(userBankDetails)
  .values({ userId, bankName: 'Test Bank', accountNumber: '0000000000', accountName: 'Ifeanyi' })
  .onConflictDoNothing()
