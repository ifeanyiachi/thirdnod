/**
 * The shop shows every product, a page at a time, and Back from a product returns to the same page.
 *
 * Adds its own category and products and deletes them afterwards. Run only against staging or CI.
 */
import { test, expect } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const PASSWORD = process.env.E2E_PASSWORD ?? 'password'

const RUN = randomBytes(3).toString('hex')
const categoryId = randomUUID()
const names = Array.from({ length: 50 }, (_, i) => `Paging ${RUN} ${String(i + 1).padStart(2, '0')}`)

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`insert into product_categories (id, name) values (${categoryId}, ${`Paging ${RUN}`})`
  await sql`with added as (
              insert into products (name, slug, base_price, status, stock_quantity, display_order)
              select n, replace(lower(n), ' ', '-'), 1000, 'active', 5, i
              from unnest(${names}::text[]) with ordinality as t(n, i) returning id)
            insert into product_category_assignments (product_id, category_id) select id, ${categoryId} from added`
})

test.afterAll(async () => {
  await sql`delete from products where name like ${`Paging ${RUN} %`}`
  await sql`delete from product_categories where id = ${categoryId}`
})

test('every product is on a page, and Back returns to it', async ({ page, baseURL }) => {
  await apiSignIn(page, baseURL!, { email: EMAIL, password: PASSWORD })
  const cards = page.getByRole('button', { name: `View Paging ${RUN}` })

  await page.goto(`/shop?category=${categoryId}`)
  await expect(cards).toHaveCount(48)
  await expect(page.getByText('1–48 of 50')).toBeVisible()

  await page.getByRole('button', { name: 'Page 2' }).click()
  await expect(cards).toHaveCount(2)
  await expect(page).toHaveURL(/page=2/)

  await cards.last().click()
  await expect(page).toHaveURL(/\/shop\/paging-/)
  await page.getByRole('button', { name: 'Back to gifts' }).click()
  await expect(page).toHaveURL(new RegExp(`category=${categoryId}.*page=2`))
  await expect(cards).toHaveCount(2)

  // Searching starts again from the first page.
  await page.getByPlaceholder('Search gifts...').fill(names[6]!)
  await expect(cards).toHaveCount(1)
  await expect(page).not.toHaveURL(/page=/)

  // A page that no longer exists shows the last one.
  await page.goto(`/shop?category=${categoryId}&page=9`)
  await expect(cards).toHaveCount(2)
  await expect(page).toHaveURL(/page=2/)
})
