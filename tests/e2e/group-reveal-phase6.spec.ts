/**
 * A sent group card's public page (the pinboard): everyone's messages readable without an
 * account or JavaScript and on pale and dark backgrounds (U6), reactions and comments for
 * signed-in people, and the organizer still seeing thanks and reactions left on earlier cards.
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

async function signIn(page: Page, baseURL: string) {
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()
}

const cardHeading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Phase 6 e2e' })

test('a logged-out recipient reads the whole card and is asked to log in to react', async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(cardHeading(page)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Thank you for every Friday')).toBeVisible()
  await expect(page.getByText('3 people signed')).toBeVisible()
  for (const name of ['Tunde Bakare', 'Chioma Eze', 'Bola Ade']) {
    await expect(page.getByText(`A card from ${name}`)).toBeVisible()
    await expect(page.getByText(`— ${name}`)).toBeVisible()
  }

  const reactions = page.getByRole('region', { name: 'Reactions' })
  await expect(reactions.getByRole('link', { name: 'Log in' })).toBeVisible({ timeout: 30_000 })
  await expect(reactions.locator('button[aria-pressed]').first()).toBeDisabled()
  await expect(page.getByText('Log in to leave a comment.')).toBeVisible()
})

test('the card can be read without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const noJsPage = await context.newPage()
  try {
    await noJsPage.goto(`${baseURL}/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
    await expect(cardHeading(noJsPage)).toBeVisible()
    await expect(noJsPage.getByText('A card from Tunde Bakare')).toBeVisible()
  } finally {
    await context.close()
  }
})

test('messages stay readable on the palest and darkest backgrounds (U6)', async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('region', { name: 'Reactions' })).toBeVisible({ timeout: 30_000 })
  const results = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
  expect(results.violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))).toEqual([])
})

test('someone signed in reacts, takes it back, and comments', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  const reaction = page.getByRole('region', { name: 'Reactions' }).locator('button[aria-pressed]').first()
  const saved = async () => (await sql`select count(*)::int as n from group_nod_reactions where group_nod_id = ${groupId}`)[0]!.n

  await expect(reaction).toBeEnabled({ timeout: 30_000 })
  await reaction.click()
  await expect(reaction).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(saved).toBe(1)
  await reaction.click()
  await expect(reaction).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(saved).toBe(0)

  await page.getByLabel('Write a comment').fill('What a lovely card')
  await page.getByRole('button', { name: 'Comment', exact: true }).click()
  await expect(page.getByRole('heading', { name: '1 comment' })).toBeVisible()
  await expect(page.getByRole('paragraph').filter({ hasText: 'What a lovely card' })).toBeVisible()
  const [row] = await sql`select response_body, user_id from group_nod_responses where group_nod_id = ${groupId}`
  expect(row).toMatchObject({ response_body: 'What a lovely card', user_id: organizerId })
})

// The pinboard page has no thank-you form or per-card guest reactions, so these are seeded:
// cards sent before it still have them.
test('the organizer still sees an earlier thank-you and card reactions on the dashboard', async ({ page, baseURL }) => {
  await sql`update group_nods set thank_you_note = 'You lot made my whole year. Thank you!', thanked_at = now() where id = ${groupId}`
  await sql`insert into nod_reactions (nod_id, emoji, guest_key)
            values (${nodIds.tunde}, '❤️', ${'a'.repeat(64)}), (${nodIds.tunde}, '😢', ${'a'.repeat(64)})`
  await signIn(page, baseURL!)

  await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('thank-you-note')).toContainText('You lot made my whole year. Thank you!')
  await expect(page.getByTestId('thank-you-note')).toContainText(`${RECIPIENT} says thank you`)
  const reactions = page.getByTestId('card-thumb').filter({ hasText: 'From Tunde Bakare' }).getByTestId('card-reactions')
  await expect(reactions.getByLabel('Love it: 1')).toBeVisible()
  await expect(reactions.getByLabel('Made me cry: 1')).toBeVisible()
})
