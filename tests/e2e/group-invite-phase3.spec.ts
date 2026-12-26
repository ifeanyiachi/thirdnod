/**
 * Group card redo Phase 3 — the invite step a new card lands on: share on
 * WhatsApp (recipient + card line + link), copy the link, invite by name, and
 * leave for the dashboard. An invite by name is a pending row that the invitee's
 * personal link later fills, with no second row.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Seeds its own groups and deletes them afterwards.
 */
import { test, expect, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const ORGANIZER_PASSWORD = process.env.E2E_PASSWORD ?? 'password'

const RUN = randomBytes(3).toString('hex')
const RECIPIENT = `Ada P3${RUN}`
const LINE = 'Thank you for every Friday'
const inviteCode = `e2e${RUN}a`
const groupId = randomUUID()
const sentGroupId = randomUUID()

test.describe.configure({ mode: 'serial' })
test.use({ permissions: ['clipboard-read', 'clipboard-write'] })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`delete from rate_limit_buckets where name = 'anon-contribute' and key = 'unknown'`

  const [organizer] = await sql`select id, name from users where email = ${ORGANIZER_EMAIL}`
  expect(organizer, 'staging test user missing').toBeTruthy()

  await sql`insert into group_nods (id, organizer_id, title, description, invite_code, status, is_open)
            values (${groupId}, ${organizer!.id}, 'Phase 3 e2e', ${LINE}, ${inviteCode}, 'draft', true)`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${groupId}, ${RECIPIENT})`
  await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, display_order)
            values (${groupId}, ${organizer!.id}, ${organizer!.name ?? 'Organizer'}, 0)`

  await sql`insert into group_nods (id, organizer_id, title, invite_code, status, is_open)
            values (${sentGroupId}, ${organizer!.id}, 'Phase 3 sent', ${`e2e${RUN}b`}, 'published', true)`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${sentGroupId}, ${`Sent P3${RUN}`})`
})

test.afterAll(async () => {
  const ids = [groupId, sentGroupId]
  const rows = await sql`select nod_id from group_nod_contributors where group_nod_id = any(${ids})`
  await sql`delete from group_nod_contributors where group_nod_id = any(${ids})`
  const nodIds = rows.map((r) => r.nod_id).filter(Boolean)
  if (nodIds.length) await sql`delete from nods where id = any(${nodIds})`
  await sql`delete from nod_recipients where group_nod_id = any(${ids})`
  await sql`delete from group_nods where id = any(${ids})`
})

async function signIn(page: Page, baseURL: string) {
  await apiSignIn(page, baseURL, { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD })
}

async function roster() {
  return sql`select id, contributor_name, nod_id from group_nod_contributors where group_nod_id = ${groupId} order by display_order`
}

test('the invite step shares the recipient, the card line and the link', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto(`/groups/${groupId}/invite`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Send this to everyone who should sign' })).toBeVisible({ timeout: 30_000 })

  const inviteUrl = `${new URL(baseURL!).origin}/group/${inviteCode}`
  await expect(page.getByTestId('invite-link')).toHaveText(inviteUrl.replace(/^https?:\/\//, ''))

  const href = (await page.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href'))!
  expect(href.startsWith('https://wa.me/?text=')).toBe(true)
  const text = decodeURIComponent(href.slice('https://wa.me/?text='.length))
  expect(text).toContain(RECIPIENT)
  expect(text).toContain(`“${LINE}”`)
  expect(text.endsWith(inviteUrl)).toBe(true)

  // Copy: retry the click until the page is hydrated. The label shows for two seconds.
  const copy = page.getByRole('button', { name: /Copy link|Copied/ })
  await expect(async () => {
    await copy.click()
    await expect(copy).toContainText('Copied', { timeout: 1_500 })
  }).toPass({ timeout: 20_000 })
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(inviteUrl)
})

test('invite by name adds one pending row; signing from its link fills that row', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto(`/groups/${groupId}/invite`, { waitUntil: 'domcontentloaded' })

  const nameInput = page.getByPlaceholder('Name')
  const contactInput = page.getByPlaceholder('Email or WhatsApp number')
  const send = page.getByRole('button', { name: 'Invite', exact: true })
  await expect
    .poll(
      async () => {
        await nameInput.fill('')
        await nameInput.fill('Tunde Okafor')
        await contactInput.fill('')
        // Hydration gate: a missing contact is only caught once React is running.
        await send.click()
        return page.getByRole('alert').isVisible()
      },
      { timeout: 30_000, intervals: [2_000] },
    )
    .toBe(true)
  await nameInput.fill('Tunde Okafor')
  await contactInput.fill('+234 803 555 0199')
  await send.click()

  await expect(page.getByRole('link', { name: 'Open WhatsApp for Tunde Okafor' })).toBeVisible({ timeout: 20_000 })
  const before = await roster()
  expect(before).toHaveLength(2)
  const tunde = before.find((r) => r.contributor_name === 'Tunde Okafor')!
  expect(tunde.nod_id).toBeNull()

  await page.getByRole('link', { name: `Go to ${RECIPIENT}’s nod` }).click()
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`), { timeout: 30_000 })

  // Tunde opens his own link as a guest and signs.
  await page.context().clearCookies()
  await page.goto(`/group/${inviteCode}/contribute?c=${tunde.id}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel(/your name/)).toHaveValue('Tunde Okafor', { timeout: 15_000 })
  const message = 'Happy days, Ada — from the Phase 3 e2e'
  const messageBox = page.getByLabel('Your message')
  await expect
    .poll(
      async () => {
        await messageBox.fill('')
        await messageBox.fill(message)
        return page.getByText(/^\d+\/3000$/).first().textContent()
      },
      { timeout: 30_000, intervals: [2_000] },
    )
    .toBe(`${message.length}/3000`)
  await page.getByRole('button', { name: 'Sign the nod' }).click()

  await expect
    .poll(async () => (await roster()).find((r) => r.id === tunde.id)?.nod_id ?? null, { timeout: 20_000 })
    .not.toBeNull()
  expect(await roster()).toHaveLength(2)
})

test('a sent card has no invite step', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto(`/groups/${sentGroupId}/invite`, { waitUntil: 'domcontentloaded' })
  await expect(page).toHaveURL(new RegExp(`/groups/${sentGroupId}$`), { timeout: 30_000 })
})
