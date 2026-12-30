/**
 * A gift bought with a nod shows as an icon on the nod and on the wall, never as what it is. Its
 * claim link takes the password first, then an account, then the address, which is saved to the profile.
 *
 * Writes to the database: run only against STAGING or the local CI database. Seeds its own accounts,
 * nods and orders (two nods are on the wall while it runs) and deletes them afterwards.
 */
import { randomBytes, randomUUID, scryptSync } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { hashPassword } from 'better-auth/crypto'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)
const run = randomUUID().slice(0, 8)
const password = randomUUID()
const sender = { id: randomUUID(), email: `e2e-gift-from-${run}@example.com` }
const recipient = { id: randomUUID(), email: `e2e-gift-to-${run}@example.com` }
const withGift = { id: randomUUID(), order: randomUUID(), text: `Gift e2e ${run} with one` }
const withCopy = { id: randomUUID(), order: randomUUID(), text: `Gift e2e ${run} with a printed copy` }
const token = `e2e${run}`

/** As gift-link.functions stores it. */
function hashGiftPassword(code: string) {
  const salt = randomBytes(16)
  return ['scrypt', '16384', '8', '1', salt.toString('base64url'), scryptSync(code, salt, 32).toString('base64url')].join('$')
}

test.describe.configure({ mode: 'serial', timeout: 90_000 })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  for (const user of [sender, recipient]) {
    await sql`insert into users (id, name, email, email_verified) values (${user.id}, 'E2e person', ${user.email}, true)`
    await sql`insert into accounts (id, user_id, account_id, provider_id, password)
              values (${randomUUID()}, ${user.id}, ${user.id}, 'credential', ${await hashPassword(password)})`
  }
  for (const [nod, itemType] of [[withGift, 'shop_product'], [withCopy, 'physical_nod']] as const) {
    await sql`insert into nods (id, sender_id, nod_type, message_body, status, published_at)
              values (${nod.id}, ${sender.id}, 'individual', ${nod.text}, 'published', now())`
    await sql`insert into nod_recipients (nod_id, recipient_name) values (${nod.id}, 'Jane')`
    await sql`insert into orders (id, user_id, nod_id, order_number, subtotal, total, currency_code, status, payment_status, awaiting_address)
              values (${nod.order}, ${sender.id}, ${nod.id}, ${`E2E${nod.order.slice(0, 12)}`}, 1000, 1000, 'NGN', 'confirmed', 'completed', ${nod === withGift})`
    await sql`insert into order_items (order_id, item_type, quantity, unit_price, total_price) values (${nod.order}, ${itemType}, 1, 1000, 1000)`
  }
  await sql`insert into gift_links (token, order_id, created_by_user_id, claim_password_hash, expires_at)
            values (${token}, ${withGift.order}, ${sender.id}, ${hashGiftPassword('k7m4xq')}, now() + interval '1 day')`
})

test.afterAll(async () => {
  const orders = [withGift.order, withCopy.order]
  await sql`delete from gift_links where order_id = any(${orders})`
  await sql`delete from orders where id = any(${orders})`
  await sql`delete from nods where id = any(${[withGift.id, withCopy.id]})`
  await sql`delete from users where id = any(${[sender.id, recipient.id]})`
})

test('the nod and the wall show that there is a gift', async ({ page }) => {
  await page.goto(`/n/${withGift.id}`)
  await expect(page.getByRole('article').getByRole('img', { name: 'Gift attached' })).toBeVisible()
  await page.screenshot({ path: 'test-results/nod-gift.png' })

  await page.goto(`/n/${withCopy.id}`)
  await expect(page.getByText(withCopy.text)).toBeVisible()
  await expect(page.getByRole('img', { name: 'Gift attached' })).toHaveCount(0)

  // The wall is cached for 20 seconds.
  const onWall = (text: string) => page.getByRole('link').filter({ hasText: text })
  await expect(async () => {
    await page.goto('/wall')
    await expect(onWall(withGift.text)).toBeVisible({ timeout: 3_000 })
  }).toPass({ timeout: 45_000 })
  await expect(onWall(withGift.text).getByRole('img', { name: 'Gift attached' })).toBeVisible()
  await expect(onWall(withCopy.text).getByRole('img', { name: 'Gift attached' })).toHaveCount(0)
  await onWall(withGift.text).screenshot({ path: 'test-results/wall-gift.png' })
})

test('the claim link asks for the password, then for an account, then for the address', async ({ page, baseURL }) => {
  await page.goto(`/gift/${token}`)
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('link', { name: 'Sign up to claim' })).toHaveCount(0)
  await page.screenshot({ path: 'test-results/gift-1-password.png' })
  await page.getByLabel('Gift password').fill('K7M-4XQ')
  await page.getByRole('button', { name: 'Verify' }).click()
  await expect(page.getByRole('link', { name: 'Sign in to claim' })).toBeVisible()
  await page.screenshot({ path: 'test-results/gift-2-account.png' })
  await page.getByRole('link', { name: 'Sign up to claim' }).click()
  await expect(page).toHaveURL(new RegExp(`/signup\\?redirect=.*gift.*${token}`))

  // Back with an account: straight to the address, without the password again.
  await apiSignIn(page, baseURL!, { email: recipient.email, password })
  await page.goto(`/gift/${token}`)
  await expect(page.getByText('Where should we deliver it?')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByLabel('Gift password')).toHaveCount(0)
  await expect(page.getByText('We’ll save this address to your profile')).toBeVisible()
  await page.screenshot({ path: 'test-results/gift-3-address.png', fullPage: true })
  await page.getByLabel('Address', { exact: true }).fill('12 Test Street, Yaba')
  await page.getByLabel('State').selectOption('Lagos')
  await page.locator('#gift-phone').fill('8035550142')
  await page.getByRole('button', { name: 'Claim gift' }).click()
  await expect(page.getByText('Gift Claimed!')).toBeVisible({ timeout: 20_000 })

  const [order] = await sql`select awaiting_address, shipping_address from orders where id = ${withGift.order}`
  expect(order).toMatchObject({ awaiting_address: false, shipping_address: { address: '12 Test Street, Yaba', state: 'Lagos' } })
  const [user] = await sql`select shipping_address from users where id = ${recipient.id}`
  expect(user!.shipping_address).toEqual({ street: '12 Test Street, Yaba', state: 'Lagos', country: 'Nigeria' })
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('gift-password:')))).toEqual([])
})
