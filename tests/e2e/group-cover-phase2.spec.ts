/**
 * Group card redo Phase 2 — covers. Without customizing, an occasion gets a
 * random design from its own set (so two cards can differ); a customized cover
 * (design, colour, name style, photo) is saved with the one create call.
 *
 * Writes to the database and uploads one tiny photo to R2: run only against
 * STAGING (a dev server started with a staging DATABASE_URL). Signs in as the
 * shared staging test user and deletes every group it creates afterwards.
 */
import { test, expect, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { randomBytes } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'

const RUN = randomBytes(3).toString('hex')
const recipient = (label: string) => `P2${label} ${RUN}`

// 1x1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

test.describe.configure({ mode: 'serial' })

async function groupFor(name: string) {
  const [row] = await sql`select g.* from group_nods g join nod_recipients r on r.group_nod_id = g.id
                          where r.recipient_name = ${name}`
  return row
}

test.beforeAll(() => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
})

test.afterAll(async () => {
  const groups = await sql`select g.id from group_nods g join nod_recipients r on r.group_nod_id = g.id
                           where r.recipient_name like ${`P2% ${RUN}`}`
  const ids = groups.map((g) => g.id)
  await sql`delete from group_nod_contributors where group_nod_id = any(${ids})`
  await sql`delete from nod_recipients where group_nod_id = any(${ids})`
  await sql`delete from group_nods where id = any(${ids})`
})

test.beforeEach(async ({ page, baseURL }) => {
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL!).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()
})

/** Open /groups/new and type the name until React (the live preview) picks it up. */
async function startCard(page: Page, name: string) {
  await page.goto('/groups/new', { waitUntil: 'domcontentloaded' })
  const input = page.getByLabel(/Who.s it for/)
  const preview = page.getByTestId('group-cover').getByText(name, { exact: true })
  for (let round = 0; round < 3; round++) {
    try {
      await expect
        .poll(
          async () => {
            await input.fill('')
            await input.fill(name)
            return preview.isVisible()
          },
          { timeout: 30_000, intervals: [2_000] },
        )
        .toBe(true)
      return
    } catch {
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
  }
  await expect(preview).toBeVisible()
}

const coverPattern = (page: Page) => page.getByTestId('group-cover').getAttribute('data-cover-pattern')

test('without customizing, the occasion picks varied designs from its own set', async ({ page }) => {
  const congratulations = (await sql`select metadata->>'pattern' as p from design_assets
                                      where metadata @> '{"groupCover": true, "occasions": ["congratulations"]}'`).map((r) => r.p)
  expect(congratulations.length).toBeGreaterThan(1)

  const seen = new Set<string>()
  for (let i = 0; i < 8 && seen.size < 2; i++) {
    await startCard(page, recipient('Vary'))
    await page.getByRole('button', { name: /Congratulations/ }).click()
    await expect.poll(() => coverPattern(page)).not.toBeNull()
    const pattern = (await coverPattern(page))!
    expect(congratulations).toContain(pattern)
    seen.add(pattern)
  }
  expect(seen.size, 'eight loads all drew the same design').toBeGreaterThan(1)

  // Created untouched, the card keeps the default the preview showed.
  const shown = (await coverPattern(page))!
  const name = recipient('Vary')
  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}\/invite$/, { timeout: 30_000 })
  const group = await groupFor(name)
  const [design] = await sql`select metadata->>'pattern' as p from design_assets where id = ${group!.cover_design_id}`
  expect(design!.p).toBe(shown)
  expect(group).toMatchObject({ cover_accent: null, cover_font_id: null, cover_photo_url: null })
})

test('a customized cover is saved with the card', async ({ page }) => {
  const name = recipient('Custom')
  await startCard(page, name)
  await page.getByRole('button', { name: /Farewell/ }).click()
  await page.getByRole('button', { name: 'Customize cover' }).click()
  await expect(page.getByRole('heading', { name: 'Customize cover' })).toBeVisible()

  await page.getByRole('tabpanel').getByRole('button', { name: 'Grid' }).click()
  await page.getByRole('radio', { name: '#5a4fa0' }).click()
  await expect(page.getByTestId('group-cover')).toHaveAttribute('data-cover-pattern', 'grid')

  await page.getByRole('tab', { name: 'Text' }).click()
  await page.getByRole('radio', { name: /Handwritten/ }).click()
  await expect(page.getByTestId('group-cover').getByText(name, { exact: true })).toHaveCSS('font-family', /Caveat/)

  // Changing the occasion after customizing must not reroll the cover.
  await page.getByRole('button', { name: 'Use this cover' }).click()
  await page.getByRole('button', { name: /Birthday/ }).click()
  await expect(page.getByTestId('group-cover')).toHaveAttribute('data-cover-pattern', 'grid')

  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}\/invite$/, { timeout: 30_000 })

  const group = await groupFor(name)
  const [grid] = await sql`select id from design_assets where name = 'Cover: Grid'`
  const [caveat] = await sql`select id from fonts where name = 'Caveat'`
  expect(group).toMatchObject({
    occasion: 'birthday',
    cover_design_id: grid!.id,
    cover_accent: '#5a4fa0',
    cover_font_id: caveat!.id,
    cover_photo_url: null,
  })
})

test('a cover photo uploads, shows on the preview and is saved', async ({ page }) => {
  const name = recipient('Photo')
  await startCard(page, name)
  await page.getByRole('button', { name: 'Customize cover' }).click()
  await page.getByRole('tab', { name: 'Photo' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'ada.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByText('Your photo is on the cover.')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('group-cover').locator('img')).toHaveAttribute('src', /\/group-covers\//)

  await page.getByRole('button', { name: 'Use this cover' }).click()
  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}\/invite$/, { timeout: 30_000 })

  const group = await groupFor(name)
  expect(group!.cover_photo_url).toMatch(/\/group-covers\/[0-9a-f-]{36}-ada\.webp$/)
})
