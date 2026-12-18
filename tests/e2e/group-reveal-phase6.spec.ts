/**
 * Group card redo Phase 6 — the recipient's reveal: cover → cards, reactions and
 * "Thank everyone" without an account (B7), the intro once per device (B11),
 * readable cards on pale and dark backgrounds (U6), the pool item, and the
 * organizer seeing what the recipient left.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Seeds its own sent card and deletes it afterwards.
 */
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { neon, TEST_DB_HOSTS } from './db'
import { randomBytes, randomUUID } from 'node:crypto'
import { backdropTone, parseHex, relativeLuminance } from '../../src/lib/group-reveal'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'
const RUN = randomBytes(3).toString('hex')
const RECIPIENT = `Ada P6${RUN}`

const groupId = randomUUID()
const nodIds = { tunde: randomUUID(), chioma: randomUUID(), bola: randomUUID() }
let organizerId = ''

test.describe.configure({ mode: 'serial', timeout: 180_000 })

async function signedRow(nodId: string, name: string, order: number, backgroundId: string | null, user: string | null = null) {
  const customization = JSON.stringify(backgroundId ? { backgroundId } : {})
  await sql`insert into nods (id, sender_id, group_nod_id, nod_type, message_body, customization, status)
            values (${nodId}, ${user}, ${groupId}, 'group', ${`A card from ${name}`}, ${customization}::jsonb, 'published')`
  await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, nod_id, is_approved, display_order)
            values (${groupId}, ${user}, ${name}, ${nodId}, true, ${order})`
}

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`delete from rate_limit_buckets where name like 'group-reveal-%' and key = 'unknown'`
  const [organizer] = await sql`select id from users where email = ${ORGANIZER_EMAIL}`
  organizerId = organizer!.id

  // The palest and darkest solid backgrounds people can pick.
  const solids = (await sql`select id, color_hex from design_assets
                            where is_active and color_hex is not null and file_url is null`) as { id: string; color_hex: string }[]
  const measured = solids
    .map((s) => ({ id: s.id, hex: s.color_hex, l: relativeLuminance(parseHex(s.color_hex)!) }))
    .sort((a, b) => b.l - a.l)
  const palest = measured[0]!
  const darkest = measured[measured.length - 1]!
  expect(backdropTone(palest.hex, false)).toBe('pale')
  expect(backdropTone(darkest.hex, false)).toBe('dark')

  await sql`insert into group_nods (id, organizer_id, title, description, invite_code, status, is_open, gift_mode,
                                    custom_gift_items, collective_gift_target, published_at)
            values (${groupId}, ${organizerId}, 'Phase 6 e2e', 'Thank you for every Friday', ${`e2e${RUN}r`}, 'published', false,
                    'collective', ${JSON.stringify([{ name: 'Weekend spa voucher', description: 'Two nights in Lekki', price: 60000 }])}::jsonb,
                    60000, now())`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${groupId}, ${RECIPIENT})`
  await signedRow(nodIds.tunde, 'Tunde Bakare', 0, palest.id, organizerId)
  await signedRow(nodIds.chioma, 'Chioma Eze', 1, darkest.id)
  await signedRow(nodIds.bola, 'Bola Ade', 2, null)
})

test.afterAll(async () => {
  await sql`delete from nod_reactions where nod_id = any(${Object.values(nodIds)})`
  await sql`delete from group_nod_contributors where group_nod_id = ${groupId}`
  await sql`delete from nods where group_nod_id = ${groupId}`
  await sql`delete from nod_recipients where group_nod_id = ${groupId}`
  await sql`delete from group_nods where id = ${groupId}`
})

/** Click until React has hydrated and the click takes. */
async function clickUntil(page: Page, name: RegExp, done: () => Promise<boolean>) {
  await expect
    .poll(
      async () => {
        if (!(await done())) await page.getByRole('button', { name }).first().click({ timeout: 5_000 }).catch(() => {})
        return done()
      },
      { timeout: 30_000, intervals: [1_000] },
    )
    .toBe(true)
}

const heading = (page: Page) => page.getByRole('heading', { name: `${RECIPIENT}, 3 people signed this for you` })

test('a logged-out recipient opens the cover, reacts, and thanks everyone (B3, B7)', async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('group-cover')).toContainText('Thank you for every Friday')
  // The cover is meaningful before hydration; later visits may skip it (B11).
  await expect(page.getByText('3 people signed this for you')).toBeVisible({ timeout: 30_000 })

  await clickUntil(page, /Open your card/, () => heading(page).isVisible())
  const card = page.getByTestId('reveal-card')
  await expect(card).toContainText('From Tunde Bakare')
  await expect(card).toContainText('A card from Tunde Bakare')

  // React, undo, react again: one guest row, no user.
  const love = page.getByRole('button', { name: /Love it/ })
  await love.click()
  await expect(love).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await sql`select count(*)::int as n from nod_reactions where nod_id = ${nodIds.tunde}`)[0]!.n).toBe(1)
  await love.click()
  await expect(love).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(async () => (await sql`select count(*)::int as n from nod_reactions where nod_id = ${nodIds.tunde}`)[0]!.n).toBe(0)
  await love.click()
  await page.getByRole('button', { name: /Made me cry/ }).click()
  await expect
    .poll(async () => sql`select emoji, user_id, guest_key from nod_reactions where nod_id = ${nodIds.tunde} order by emoji`)
    .toHaveLength(2)
  const rows = await sql`select user_id, guest_key from nod_reactions where nod_id = ${nodIds.tunde}`
  for (const r of rows) {
    expect(r.user_id).toBeNull()
    expect(r.guest_key).toMatch(/^[0-9a-f]{64}$/)
  }

  await page.getByLabel('Thank everyone').fill('You lot made my whole year. Thank you!')
  await page.getByRole('button', { name: 'Send thanks' }).click()
  await expect(page.getByText('Thanks sent to everyone')).toBeVisible()
  const [g] = await sql`select thank_you_note, thanked_at from group_nods where id = ${groupId}`
  expect(g!.thank_you_note).toBe('You lot made my whole year. Thank you!')
  expect(g!.thanked_at).not.toBeNull()
})

test('the cover remains meaningful without JavaScript (B11)', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const noJsPage = await context.newPage()
  try {
    await noJsPage.goto(`${baseURL}/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
    await expect(noJsPage.getByTestId('group-cover')).toBeVisible()
    await expect(noJsPage.getByText('3 people signed this for you')).toBeVisible()
  } finally {
    await context.close()
  }
})

test('a reload skips the intro; Replay plays it again (B11)',async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await clickUntil(page, /Open your card/, () => heading(page).isVisible())

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(heading(page)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: /Open your card/ })).toHaveCount(0)

  await clickUntil(page, /Replay/, () => page.getByRole('button', { name: /Open your card/ }).isVisible())
})

test('cards stay readable on the palest and darkest backgrounds (U6), and the pool item is revealed', async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await clickUntil(page, /Open your card/, () => heading(page).isVisible())

  const contrast = async () => {
    const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
    return results.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))
  }

  // Card 1: the palest background → pale panel.
  await expect(page.locator('[data-tone="pale"]')).toBeVisible()
  expect(await contrast()).toEqual([])

  // Card 2: the darkest background → dark panel.
  await clickUntil(page, /Next card/, () => page.getByTestId('reveal-card').getByText('From Chioma Eze', { exact: true }).isVisible())
  await expect(page.locator('[data-tone="dark"]')).toBeVisible()
  expect(await contrast()).toEqual([])

  // The last page: unwrap the "own idea" pool item.
  await page.getByRole('button', { name: 'Go to the last page' }).click()
  await page.getByTestId('reveal-gift').click()
  await expect(page.getByTestId('reveal-gift')).toContainText('Weekend spa voucher')
  await expect(page.getByTestId('reveal-gift')).toContainText('Two nights in Lekki')
})

test('the organizer sees the thank-you and the reactions on the dashboard', async ({ page, baseURL }) => {
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL!).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()

  await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('thank-you-note')).toContainText('You lot made my whole year. Thank you!')
  await expect(page.getByTestId('thank-you-note')).toContainText(`${RECIPIENT} says thank you`)
  const reactions = page.getByTestId('card-thumb').filter({ hasText: 'From Tunde Bakare' }).getByTestId('card-reactions')
  await expect(reactions.getByLabel('Love it: 1')).toBeVisible()
  await expect(reactions.getByLabel('Made me cry: 1')).toBeVisible()
})
