/**
 * Group card redo Phase 5 — the contributor landing, signing through the shared
 * GroupCompose (chip-in on an "own idea" gift, a gift note, editing through a
 * personal link, the after-signing screen) and scheduled sending.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Seeds its own cards and deletes them afterwards. Sends
 * no email: seeded people have no addresses, and the scheduled card's address is
 * removed before the cron sends it. Needs DATABASE_URL and CRON_SECRET in the
 * environment.
 */
import { test, expect, type Locator, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)
const cronSecret = process.env.CRON_SECRET ?? ''

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'
const RUN = randomBytes(3).toString('hex')
const ACCOUNT = 'Bank: GTBank\nAccount: 0123456789\nName: Ada Fund'

const ids = { pool: randomUUID(), own: randomUUID(), schedule: randomUUID() }
const codes = { pool: `e2e${RUN}p`, own: `e2e${RUN}o`, schedule: `e2e${RUN}s` }
const kemiId = randomUUID()
let organizerId = ''

test.describe.configure({ mode: 'serial', timeout: 300_000 })

async function seedCard(id: string, code: string, extra: { description?: string; giftMode?: string; items?: unknown; account?: string; deadlineDays?: number }) {
  const deadline = extra.deadlineDays ? new Date(Date.now() + extra.deadlineDays * 86_400_000) : null
  await sql`insert into group_nods (id, organizer_id, title, description, invite_code, status, is_open, gift_mode, custom_gift_items,
                                    collective_gift_target, funding_account_details, submission_deadline)
            values (${id}, ${organizerId}, 'Phase 5 e2e', ${extra.description ?? null}, ${code}, 'draft', true, ${extra.giftMode ?? 'none'},
                    ${extra.items ? JSON.stringify(extra.items) : null}::jsonb, ${extra.items ? 60000 : null}, ${extra.account ?? null}, ${deadline})`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${id}, ${`Ada P5${RUN}`})`
}

async function signedRow(groupId: string, name: string, order: number, opts: { anonymous?: boolean; user?: string } = {}) {
  const nodId = randomUUID()
  await sql`insert into nods (id, sender_id, group_nod_id, nod_type, message_body, customization, status)
            values (${nodId}, ${opts.user ?? null}, ${groupId}, 'group', ${`A card from ${name}`}, '{}'::jsonb, 'published')`
  await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, nod_id, is_anonymous, display_order)
            values (${groupId}, ${opts.user ?? null}, ${name}, ${nodId}, ${opts.anonymous ?? false}, ${order})`
}

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  expect(cronSecret, 'CRON_SECRET must be set').not.toBe('')
  await sql`delete from rate_limit_buckets where name = 'anon-contribute' and key = 'unknown'`
  const [organizer] = await sql`select id from users where email = ${ORGANIZER_EMAIL}`
  organizerId = organizer!.id

  // A shared "own idea" gift with account details, three people already signed.
  await seedCard(ids.pool, codes.pool, {
    description: 'Thank you for every Friday',
    giftMode: 'collective',
    items: [{ name: 'Weekend spa voucher', price: 60000 }],
    account: ACCOUNT,
    deadlineDays: 6,
  })
  await signedRow(ids.pool, 'Tunde Bakare', 0, { user: organizerId })
  await signedRow(ids.pool, 'Chioma Eze', 1)
  await signedRow(ids.pool, 'Secret Person', 2, { anonymous: true })

  // Everyone brings their own; Kemi was invited by name.
  await seedCard(ids.own, codes.own, { giftMode: 'individual' })
  await sql`insert into group_nod_contributors (id, group_nod_id, contributor_name, invite_channel, display_order)
            values (${kemiId}, ${ids.own}, 'Kemi Lawal', 'link', 1)`

  // One approved card, ready to schedule.
  await seedCard(ids.schedule, codes.schedule, {})
  await signedRow(ids.schedule, 'Organizer', 0, { user: organizerId })
})

test.afterAll(async () => {
  const all = Object.values(ids)
  await sql`delete from group_nod_contributors where group_nod_id = any(${all})`
  await sql`delete from nods where group_nod_id = any(${all})`
  await sql`delete from nod_recipients where group_nod_id = any(${all})`
  await sql`delete from group_nods where id = any(${all})`
})

async function signIn(page: Page, baseURL: string) {
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()
}

/** Type the message until React's counter shows it (hydration gate). */
async function typeMessage(page: Page, message: string) {
  const box = page.getByPlaceholder(/Write your message/)
  for (let round = 0; round < 3; round++) {
    try {
      await expect
        .poll(
          async () => {
            await box.fill('')
            await box.fill(message)
            return page.getByText(/^\d+\/3000$/).first().textContent()
          },
          { timeout: 30_000, intervals: [2_000] },
        )
        .toBe(`${message.length}/3000`)
      return
    } catch {
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
  }
}

async function openExtra(page: Page, chip: RegExp, shown: Locator) {
  await expect
    .poll(
      async () => {
        if (!(await shown.isVisible())) await page.getByRole('button', { name: chip }).click()
        return shown.isVisible()
      },
      { timeout: 20_000, intervals: [1_000] },
    )
    .toBe(true)
}

test('landing shows the cover line, who signed (first names only) and when it goes out', async ({ page }) => {
  await page.goto(`/group/${codes.pool}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('group-cover')).toContainText('Thank you for every Friday')
  await expect(page.getByText('Tunde, Chioma and 1 other signed')).toBeVisible()
  await expect(page.getByText(new RegExp(`Goes to Ada P5${RUN} on`))).toBeVisible()
  await expect(page.getByText('No account needed. About a minute.')).toBeVisible()
  const html = await page.content()
  expect(html).not.toContain('Bakare')
  expect(html).not.toContain('Secret Person')
})

test('a guest chips in on an "own idea" gift and sees the account details (B4), then lands on the share screen', async ({ page }) => {
  await page.goto(`/group/${codes.pool}/contribute`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Short summary')).toHaveCount(0) // F4
  await typeMessage(page, 'Happy birthday Ada — from the Phase 5 e2e')
  await page.getByLabel('Your name').fill('Bola Guest')

  const chipIn = page.getByTestId('chip-in')
  await openExtra(page, /Chip in/, chipIn)
  await expect(chipIn).toContainText('Weekend spa voucher')
  await expect(page.getByTestId('funding-account')).toHaveText(ACCOUNT)
  await chipIn.getByRole('button', { name: /5,000/ }).click()
  await expect(page.getByRole('button', { name: /Chip in.*5,000/ })).toBeVisible()

  await page.getByRole('button', { name: 'Sign the card' }).click()
  await expect(page.getByRole('heading', { name: 'Your card is in' })).toBeVisible({ timeout: 30_000 })
  const [row] = await sql`select chip_in_amount from group_nod_contributors where group_nod_id = ${ids.pool} and contributor_name = 'Bola Guest'`
  expect(row!.chip_in_amount).toBe(5000)

  // F8: share the link; a shared-link guest with no email gets no edit offer.
  const wa = decodeURIComponent((await page.getByRole('link', { name: 'WhatsApp' }).getAttribute('href'))!)
  expect(wa).toContain(`/group/${codes.pool}`)
  await expect(page.getByText(/4 others signed|and \d+ others? signed/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Edit my card' })).toHaveCount(0)
})

test('a personal-link guest promises "something else", then edits the card through the same link (decision 7)', async ({ page }) => {
  await page.goto(`/group/${codes.own}/contribute?c=${kemiId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel('Your name')).toHaveValue('Kemi Lawal', { timeout: 15_000 })
  await typeMessage(page, 'First version from Kemi')
  const note = page.getByLabel('Your gift')
  await openExtra(page, /^Gift/, page.getByRole('tab', { name: 'Something else' }))
  await page.getByRole('tab', { name: 'Something else' }).click()
  await note.fill('Lunch on me this Friday')
  await page.getByRole('button', { name: 'Sign the card' }).click()
  await expect(page.getByRole('heading', { name: 'Your card is in' })).toBeVisible({ timeout: 30_000 })

  const [first] = await sql`select nod_id, own_gift_note from group_nod_contributors where id = ${kemiId}`
  expect(first!.own_gift_note).toBe('Lunch on me this Friday')

  const edit = page.getByRole('link', { name: 'Edit my card' })
  await expect(edit).toHaveAttribute('href', `/group/${codes.own}/contribute?c=${kemiId}`)
  await page.goto((await edit.getAttribute('href'))!, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Edit your card' })).toBeVisible({ timeout: 15_000 })
  await typeMessage(page, 'Second version from Kemi')
  await page.getByRole('button', { name: 'Save my card' }).click()
  await expect(page.getByRole('heading', { name: 'Your card is updated' })).toBeVisible({ timeout: 30_000 })

  const rows = await sql`select id, nod_id, own_gift_note from group_nod_contributors where group_nod_id = ${ids.own} and contributor_name like 'Kemi%'`
  expect(rows).toHaveLength(1)
  expect(rows[0]!.nod_id).not.toBe(first!.nod_id)
  expect(rows[0]!.own_gift_note).toBe('Lunch on me this Friday')
  const [nod] = await sql`select message_body from nods where id = ${rows[0]!.nod_id}`
  expect(nod!.message_body).toBe('Second version from Kemi')
  expect(await sql`select id from nods where id = ${first!.nod_id}`).toHaveLength(0)
})

test('the organizer sees the gift note on the dashboard thumbnail', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto(`/groups/${ids.own}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('card-thumb').filter({ hasText: 'Kemi' })).toContainText('Lunch on me this Friday', { timeout: 30_000 })
})

test('scheduling: change, cancel, and a near-future send published exactly once by the cron', async ({ page, baseURL, request }) => {
  await signIn(page, baseURL!)
  await page.goto(`/groups/${ids.schedule}`, { waitUntil: 'domcontentloaded' })
  const dialog = page.getByRole('dialog')
  await expect
    .poll(
      async () => {
        if (!(await dialog.isVisible())) await page.getByRole('banner').getByRole('button', { name: 'Review & send' }).click()
        return dialog.isVisible()
      },
      { timeout: 30_000, intervals: [1_500] },
    )
    .toBe(true)

  // Scheduling needs an email (decision 4 + delivery rule).
  await dialog.getByLabel('I’ll share the link myself').check()
  await expect(dialog.getByRole('button', { name: /^(Later|\w{3}, )/ })).toBeDisabled()
  await dialog.getByLabel('Email', { exact: true }).check()
  await dialog.getByLabel(/email$/).fill(`ada.p5.${RUN}@example.com`)

  // Default is 9:00 local; pick a time ~2 minutes ahead instead (the input rounds down to the minute).
  await dialog.getByRole('button', { name: /^\w{3}, / }).click()
  const soon = new Date(Date.now() + 125_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  await dialog
    .getByLabel('Send at')
    .fill(`${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T${pad(soon.getHours())}:${pad(soon.getMinutes())}`)
  await dialog.getByRole('button', { name: /^Schedule for/ }).click()
  await expect(dialog).toHaveCount(0, { timeout: 20_000 })
  await expect(page.getByTestId('step-send')).toContainText('Scheduled for')

  const scheduledAt = async () => (await sql`select scheduled_publish_at from group_nods where id = ${ids.schedule}`)[0]!.scheduled_publish_at
  expect(await scheduledAt()).not.toBeNull()

  // Cancel stops it.
  await page.getByTestId('step-send').getByRole('button', { name: 'Cancel' }).click()
  await expect.poll(scheduledAt, { timeout: 20_000 }).toBeNull()
  await expect(page.getByTestId('step-send')).not.toContainText('Scheduled for')

  // Schedule again, about two minutes out (the sheet remembers the email).
  await page.getByTestId('step-send').getByRole('button', { name: 'Review & send' }).click()
  await dialog.getByRole('button', { name: /^\w{3}, / }).click()
  const soon2 = new Date(Date.now() + 125_000)
  await dialog
    .getByLabel('Send at')
    .fill(`${soon2.getFullYear()}-${pad(soon2.getMonth() + 1)}-${pad(soon2.getDate())}T${pad(soon2.getHours())}:${pad(soon2.getMinutes())}`)
  await dialog.getByRole('button', { name: /^Schedule for/ }).click()
  await expect.poll(scheduledAt, { timeout: 20_000 }).not.toBeNull()

  // No email may go out from a test: drop the address before the cron runs.
  await sql`update nod_recipients set email = null where group_nod_id = ${ids.schedule}`

  const runCron = async () => {
    const res = await request.get('/api/cron/group-scheduled-sends', { headers: { Authorization: `Bearer ${cronSecret}` } })
    expect(res.ok()).toBeTruthy()
    return (await res.json()) as { due: number; sent: number }
  }
  // Not due yet: nothing happens.
  const early = await runCron()
  expect((await sql`select status from group_nods where id = ${ids.schedule}`)[0]!.status).toBe('draft')
  expect(early.sent).toBe(0)

  let sentTotal = 0
  await expect
    .poll(
      async () => {
        sentTotal += (await runCron()).sent
        return (await sql`select status from group_nods where id = ${ids.schedule}`)[0]!.status
      },
      { timeout: 200_000, intervals: [10_000] },
    )
    .toBe('published')
  // A second run finds nothing left to send.
  sentTotal += (await runCron()).sent
  expect(sentTotal).toBe(1)
  const [g] = await sql`select published_at, scheduled_publish_at from group_nods where id = ${ids.schedule}`
  expect(g!.published_at).not.toBeNull()
  expect(g!.scheduled_publish_at).toBeNull()

  // The cron is protected.
  expect((await request.get('/api/cron/group-scheduled-sends')).status()).toBe(401)
})
