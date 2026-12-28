/**
 * Group card redo Phase 0 — invite → sign fills the invited seat (B1, B6) and the
 * public invite page doesn't leak the guest list (B10).
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Seeds its own gathering and deletes it afterwards.
 * Requires DATABASE_URL and ENCRYPTION_KEY in the environment (same as the app).
 */
import { test, expect } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { randomBytes, randomUUID } from 'node:crypto'
import { encrypt } from '../../src/lib/crypto'
import { hashContributorEmail } from '../../src/lib/contributor-email-hash'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const inviteCode = `e2e${randomBytes(4).toString('hex')}`
const groupId = randomUUID()
const bayoId = randomUUID()
const ifeId = randomUUID()
const IFE_EMAIL = 'ife.e2e.phase0@example.com'

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)

  // Locally every request shares the 'unknown' IP bucket of the anonymous
  // contribution limit (10 / 15 min), so repeated runs would trip it.
  await sql`delete from rate_limit_buckets where name = 'anon-contribute' and key = 'unknown'`

  const [organizer] = await sql`select id, name from users order by created_at asc limit 1`
  expect(organizer, 'staging needs at least one user to act as organizer').toBeTruthy()

  await sql`insert into group_nods (id, organizer_id, title, invite_code, status, is_open)
            values (${groupId}, ${organizer!.id}, 'Phase 0 e2e', ${inviteCode}, 'draft', true)`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${groupId}, 'Ada E2e')`
  await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, display_order)
            values (${groupId}, ${organizer!.id}, ${organizer!.name ?? 'Organizer'}, 0)`
  await sql`insert into group_nod_contributors (id, group_nod_id, contributor_name, contributor_phone, invite_channel, display_order)
            values (${bayoId}, ${groupId}, 'Bayo Secretsurname', ${encrypt('+2348035550142')}, 'whatsapp', 1)`
  await sql`insert into group_nod_contributors (id, group_nod_id, contributor_name, contributor_email, contributor_email_hash, invite_channel, display_order)
            values (${ifeId}, ${groupId}, 'Ife Hiddenname', ${encrypt(IFE_EMAIL)}, ${hashContributorEmail(IFE_EMAIL)}, 'email', 2)`
})

test.afterAll(async () => {
  const rows = await sql`select nod_id from group_nod_contributors where group_nod_id = ${groupId}`
  await sql`delete from group_nod_contributors where group_nod_id = ${groupId}`
  const nodIds = rows.map((r) => r.nod_id).filter(Boolean)
  if (nodIds.length) await sql`delete from nods where id = any(${nodIds})`
  await sql`delete from nod_recipients where group_nod_id = ${groupId}`
  await sql`delete from group_nods where id = ${groupId}`
})

async function roster() {
  return sql`select id, contributor_name, nod_id from group_nod_contributors where group_nod_id = ${groupId} order by display_order`
}

async function signFromContributePage(page: import('@playwright/test').Page, opts: { name?: string; email?: string; message: string }, submitLabel = 'Sign the nod') {
  const submit = page.getByRole('button', { name: submitLabel })
  const messageBox = page.getByLabel('Your message')
  // Hydration gate: the dev client can hydrate late or not at all when a
  // dynamic import fails, and input typed before then never reaches React
  // state. Keep typing the message until React's character counter reflects
  // it; reload if it never does. Clear first: React adopts pre-hydration text
  // as the input's known value, so re-filling the same text fires no onChange.
  const expected = `${opts.message.length}/3000`
  for (let round = 0; round < 3; round++) {
    try {
      await expect
        .poll(
          async () => {
            await messageBox.fill('')
            await messageBox.fill(opts.message)
            return page.getByText(/^\d+\/3000$/).first().textContent()
          },
          { timeout: 30_000, intervals: [2_000] },
        )
        .toBe(expected)
      break
    } catch {
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
  }
  await expect(page.getByText(/^\d+\/3000$/).first()).toHaveText(expected)

  if (opts.name !== undefined) await page.getByLabel(/your name/).fill(opts.name)
  if (opts.email !== undefined) {
    // The email field sits behind a link since Phase 5 (F4).
    const emailBox = page.getByLabel(/Your email/)
    if (!(await emailBox.isVisible())) await page.getByRole('button', { name: /^Email me when/ }).click()
    await emailBox.fill(opts.email)
  }
  await expect(submit).toBeEnabled()
  await submit.click()
}

test('public invite page shows no invited names (B10)', async ({ page }) => {
  await page.goto(`/group/${inviteCode}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Phase 0 e2e' })).toBeVisible()
  const html = await page.content()
  expect(html).not.toContain('Secretsurname')
  expect(html).not.toContain('Hiddenname')
  expect(html).not.toContain('Bayo')
  expect(html).not.toContain(IFE_EMAIL)
})

test('signing from a personal invite link fills that seat (B1)', async ({ page }) => {
  await page.goto(`/group/${inviteCode}?c=${bayoId}`, { waitUntil: 'domcontentloaded' })
  const takeSeat = page.getByRole('link', { name: /^Write/ })
  await expect(takeSeat).toHaveAttribute('href', new RegExp(`c=${bayoId}`), { timeout: 15_000 })
  // Follow the link's href rather than clicking: the Vite dev error overlay
  // (transient ECONNRESETs while compiling) can sit over the page.
  await page.goto((await takeSeat.getAttribute('href'))!, { waitUntil: 'domcontentloaded' })
  // Greeted by the name they were invited under.
  await expect(page.getByLabel(/your name/)).toHaveValue('Bayo Secretsurname', { timeout: 15_000 })

  await signFromContributePage(page, { name: 'Bayo A.', message: 'Congratulations Ada! — from the e2e test' })
  await expect.poll(async () => (await roster()).find((r) => r.id === bayoId)?.nod_id ?? null, { timeout: 20_000 }).not.toBeNull()

  const rows = await roster()
  expect(rows).toHaveLength(3)
  const bayo = rows.find((r) => r.id === bayoId)!
  expect(bayo.nod_id).not.toBeNull()
  expect(bayo.contributor_name).toBe('Bayo A.')
})

test('a used personal link reopens that card for editing, never a second card (decision 7)', async ({ page }) => {
  await page.goto(`/group/${inviteCode}/contribute?c=${bayoId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Edit your card' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByLabel('Your message')).toHaveValue('Congratulations Ada! — from the e2e test')
  await expect(page.getByRole('button', { name: 'Sign the nod' })).toHaveCount(0)
  expect(await roster()).toHaveLength(3)
})

test('a personal short link opens that seat, and the card passed on is everyone’s link', async ({ page }) => {
  const code = randomBytes(5).toString('hex')
  await sql`update group_nod_contributors set invite_code = ${code} where id = ${bayoId}`
  await page.goto(`/s/${code}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('link', { name: /^Write/ })).toHaveAttribute('href', `/s/${code}/contribute`)
  await expect.poll(async () => (await sql`select opened_at from group_nod_contributors where id = ${bayoId}`)[0]!.opened_at, { timeout: 20_000 }).not.toBeNull()

  await page.goto(`/s/${code}/contribute`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Edit your card' })).toBeVisible({ timeout: 15_000 })
  await signFromContributePage(page, { message: 'Congratulations Ada! Edited from my short link' }, 'Save my card')
  await expect(page.getByRole('link', { name: 'Edit my card' })).toHaveAttribute('href', `/s/${code}/contribute`, { timeout: 20_000 })
  expect(await roster()).toHaveLength(3)
  // Their own code would let whoever they share it with edit their card.
  const shared = await page.locator('a[href^="https://wa.me"]').evaluateAll((links) => links.map((a) => decodeURIComponent((a as HTMLAnchorElement).href)))
  for (const href of shared) {
    expect(href).toContain(`/s/${inviteCode}`)
    expect(href).not.toContain(code)
  }
})

test('signing with an invited email (any casing) claims that seat (B6)', async ({ page }) => {
  await page.goto(`/group/${inviteCode}/contribute`, { waitUntil: 'domcontentloaded' })
  await signFromContributePage(page, { name: 'Ife', email: '  IFE.E2E.Phase0@Example.com ', message: 'So proud of you, Ada.' })
  await expect.poll(async () => (await roster()).find((r) => r.id === ifeId)?.nod_id ?? null, { timeout: 20_000 }).not.toBeNull()

  const rows = await roster()
  expect(rows).toHaveLength(3)
  expect(rows.find((r) => r.id === ifeId)!.nod_id).not.toBeNull()
})

test('the same email cannot sign twice', async ({ page }) => {
  await page.goto(`/group/${inviteCode}/contribute`, { waitUntil: 'domcontentloaded' })
  await signFromContributePage(page, { name: 'Ife again', email: IFE_EMAIL, message: 'Second try' })
  await expect(page.getByText("You've already signed this card")).toBeVisible({ timeout: 20_000 })
  expect(await roster()).toHaveLength(3)
})
