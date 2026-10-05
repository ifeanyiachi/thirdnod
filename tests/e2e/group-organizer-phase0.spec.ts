/**
 * Group card redo Phase 0 — organizer flows: "Rewrite your card" edits in place
 * (B9) and reminders report people who can't be emailed instead of skipping
 * them, with links that carry their seat id (B5).
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Signs in as the shared staging test user, seeds its own
 * gathering, and deletes it afterwards. Sends no email: the invitees have only a
 * WhatsApp number or no contact at all.
 */
import { test, expect, type Page } from '@playwright/test'
import { neon } from '@neondatabase/serverless'
import { randomBytes, randomUUID } from 'node:crypto'
import { encrypt } from '../../src/lib/crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'

const inviteCode = `e2e${randomBytes(4).toString('hex')}`
const groupId = randomUUID()
const organizerRowId = randomUUID()
const originalNodId = randomUUID()
const seunId = randomUUID()
const tobiId = randomUUID()

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging').toContain('ep-dry-snow')
  const [organizer] = await sql`select id, name from users where email = ${ORGANIZER_EMAIL}`
  expect(organizer, 'staging test user missing').toBeTruthy()

  await sql`insert into group_nods (id, organizer_id, title, invite_code, status, is_open)
            values (${groupId}, ${organizer!.id}, 'Phase 0 organizer e2e', ${inviteCode}, 'draft', true)`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${groupId}, 'Ada E2e')`
  await sql`insert into nods (id, sender_id, group_nod_id, nod_type, message_body, customization, status)
            values (${originalNodId}, ${organizer!.id}, ${groupId}, 'group', 'My original card for Ada', '{}'::jsonb, 'published')`
  await sql`insert into group_nod_contributors (id, group_nod_id, user_id, contributor_name, nod_id, display_order)
            values (${organizerRowId}, ${groupId}, ${organizer!.id}, ${organizer!.name ?? 'Organizer'}, ${originalNodId}, 0)`
  await sql`insert into group_nod_contributors (id, group_nod_id, contributor_name, contributor_phone, invite_channel, display_order)
            values (${seunId}, ${groupId}, 'Seun Whatsapp', ${encrypt('+234 803 555 0199')}, 'whatsapp', 1)`
  await sql`insert into group_nod_contributors (id, group_nod_id, contributor_name, invite_channel, display_order)
            values (${tobiId}, ${groupId}, 'Tobi Nocontact', 'link', 2)`
})

test.afterAll(async () => {
  const rows = await sql`select nod_id from group_nod_contributors where group_nod_id = ${groupId}`
  await sql`delete from group_nod_contributors where group_nod_id = ${groupId}`
  const nodIds = [originalNodId, ...rows.map((r) => r.nod_id).filter(Boolean)]
  await sql`delete from nods where id = any(${nodIds})`
  await sql`delete from nod_recipients where group_nod_id = ${groupId}`
  await sql`delete from group_nods where id = ${groupId}`
})

test.beforeEach(async ({ page, baseURL }) => {
  // Better Auth checks Origin on sign-in; page.request shares the browser's cookie jar.
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL!).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()
})

/** Retry until the client has hydrated and React reflects the typed message. */
async function typeMessage(page: Page, message: string) {
  const box = page.getByPlaceholder(/Write your message/)
  const counter = page.getByText(/^\d+\/3000$/).first()
  for (let round = 0; round < 3; round++) {
    try {
      await expect
        .poll(
          async () => {
            await box.fill('')
            await box.fill(message)
            return counter.textContent()
          },
          { timeout: 30_000, intervals: [2_000] },
        )
        .toBe(`${message.length}/3000`)
      return
    } catch {
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
  }
  await expect(counter).toHaveText(`${message.length}/3000`)
}

test('rewrite opens the current card and replaces it only on save (B9)', async ({ page }) => {
  await page.goto(`/groups/${groupId}/contribute?rewrite=true`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Rewrite your card' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByPlaceholder(/Write your message/)).toHaveValue('My original card for Ada')

  // Opening the rewrite screen must not touch the existing card.
  const [before] = await sql`select nod_id from group_nod_contributors where id = ${organizerRowId}`
  expect(before!.nod_id).toBe(originalNodId)
  expect(await sql`select id from nods where id = ${originalNodId}`).toHaveLength(1)

  await typeMessage(page, 'My rewritten card for Ada')
  await page.getByRole('button', { name: 'Add my card to the table' }).click()

  await expect
    .poll(async () => (await sql`select nod_id from group_nod_contributors where id = ${organizerRowId}`)[0]!.nod_id, {
      timeout: 20_000,
    })
    .not.toBe(originalNodId)

  const [row] = await sql`select nod_id from group_nod_contributors where id = ${organizerRowId}`
  const [newNod] = await sql`select message_body from nods where id = ${row!.nod_id}`
  expect(newNod!.message_body).toBe('My rewritten card for Ada')
  expect(await sql`select id from nods where id = ${originalNodId}`).toHaveLength(0)
  expect(await sql`select id from group_nod_contributors where group_nod_id = ${groupId}`).toHaveLength(3)
})

test('reminding lists people who cannot be emailed, with seat links (B5)', async ({ page }) => {
  await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' })
  const remind = page.getByRole('button', { name: 'Remind everyone waiting' })
  const notice = page.getByText(/We couldn.t email these people/)

  // Click until the hydrated handler runs (an early click before hydration is a no-op).
  await expect
    .poll(
      async () => {
        if (await notice.isVisible()) return true
        if (await remind.isEnabled()) await remind.click()
        await page.waitForTimeout(2_000)
        return notice.isVisible()
      },
      { timeout: 90_000, intervals: [1_000] },
    )
    .toBe(true)

  const whatsapp = page.getByRole('link', { name: 'WhatsApp' })
  await expect(whatsapp).toHaveCount(1)
  const href = (await whatsapp.getAttribute('href'))!
  expect(href).toMatch(/^https:\/\/wa\.me\/2348035550199\?text=/)
  expect(decodeURIComponent(href)).toContain(`/group/${inviteCode}?c=${seunId}`)
  // Tobi also sits at the table, so match the reminder row (name + status) itself.
  await expect(page.locator('div').filter({ hasText: /^Tobi NocontactNo contact saved$/ })).toBeVisible()

  // Nobody was emailed, so the group-wide cooldown must not have started.
  const [group] = await sql`select last_manual_nudge_at from group_nods where id = ${groupId}`
  expect(group!.last_manual_nudge_at).toBeNull()
})
