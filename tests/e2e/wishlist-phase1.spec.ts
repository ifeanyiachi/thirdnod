/**
 * Wishlist redo Phase 1: bug fixes on the owner page.
 * - A newly added item stays at the bottom after a reload (the next position used to be min+1, not max+1).
 * - Saving the shipping address from the "From store" prompt opens the store, and the prompt doesn't come back.
 *
 * Writes to the database: run only against STAGING. Uses the shared staging test user's existing wishlist,
 * adds one custom item and deletes it afterwards, and restores the user's shipping address.
 */
import { test, expect, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const EMAIL = 'ify950@gmail.com'
const PASSWORD = 'password'
const itemName = `E2E order check ${randomBytes(3).toString('hex')}`

let userId = ''
let originalAddress: unknown = null

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  const [user] = await sql`select id, shipping_address from users where email = ${EMAIL}`
  expect(user, 'staging test user missing').toBeTruthy()
  userId = user!.id as string
  originalAddress = user!.shipping_address
  const [wishlist] = await sql`select id from wishlists where user_id = ${userId}`
  expect(wishlist, 'test user needs a wishlist').toBeTruthy()
  const [bank] = await sql`select id from user_bank_details where user_id = ${userId}`
  expect(bank, 'test user needs bank details for custom items').toBeTruthy()
})

test.afterAll(async () => {
  await sql`delete from wishlist_items where name = ${itemName}`
  await sql`update users set shipping_address = ${originalAddress === null ? null : JSON.stringify(originalAddress)}::jsonb
            where id = ${userId}`
})

/** Clicks until the expected UI shows: an early click can land before the dev server hydrates. */
async function clickUntil(page: Page, button: string, expected: ReturnType<Page['getByRole']>) {
  await expect(async () => {
    if (!(await expected.isVisible())) await page.getByRole('button', { name: button }).click()
    await expect(expected).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 30_000 })
}

async function openWishlist(page: Page) {
  await page.goto('/wishlist', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: 'Custom item' })).toBeVisible({ timeout: 30_000 })
  // Dev-server hydration can lag behind the SSR markup.
  await page.waitForTimeout(2500)
}

test('a new item is still last after a reload', async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  await apiSignIn(page, baseURL!, { email: EMAIL, password: PASSWORD })
  await openWishlist(page)

  await clickUntil(page, 'Custom item', page.getByRole('heading', { name: 'Add custom item' }))
  await page.locator('#item-name').fill(itemName)
  await page.locator('#item-price').fill('1000')
  await page.getByRole('button', { name: 'Add item' }).click()
  await expect(page.getByRole('heading', { name: 'Add custom item' })).toBeHidden()

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByText(itemName)).toBeVisible({ timeout: 30_000 })

  const names = await page.locator('div.space-y-3 > div p.truncate').allInnerTexts()
  expect(names.at(-1)).toBe(itemName)

  const [row] = await sql`select display_order from wishlist_items where name = ${itemName}`
  const [top] = await sql`select max(i.display_order) as m from wishlist_items i
                          join wishlists w on w.id = i.wishlist_id where w.user_id = ${userId}`
  expect(Number(row!.display_order)).toBe(Number(top!.m))
})

test('saving the address from the store prompt opens the store and does not ask again', async ({ page, baseURL }) => {
  test.setTimeout(120_000)
  // With no country saved, the store asks for one over the top of itself a moment after opening.
  await sql`update users set shipping_address = null, country_code = coalesce(country_code, 'NG') where id = ${userId}`
  await apiSignIn(page, baseURL!, { email: EMAIL, password: PASSWORD })
  await openWishlist(page)

  await clickUntil(page, 'From store', page.getByRole('heading', { name: 'Shipping address' }))
  await page.locator('#addr-street').fill('1 Test Street')
  await page.locator('#addr-state').fill('Lagos')
  await page.getByRole('button', { name: 'Save address' }).click()

  const search = page.getByRole('textbox', { name: 'Search gifts' })
  await expect(search).toBeVisible({ timeout: 15_000 })
  await page.keyboard.press('Escape')
  if (await search.isVisible()) await page.getByRole('button', { name: 'Close' }).first().click()
  await expect(search).toBeHidden()

  await page.getByRole('button', { name: 'From store' }).click()
  await expect(search).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('heading', { name: 'Shipping address' })).toBeHidden()
})
