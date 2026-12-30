/**
 * Opening the link in our WhatsApp message is recorded once, and its sender sees it only while the
 * admin's switch is on.
 *
 * Writes to the database: run only against STAGING or the local CI database. Seeds its own account
 * and nods (kept off the wall) and deletes them afterwards. Puts the switch back as it was.
 */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { hashPassword } from 'better-auth/crypto'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)
const FLAG = 'whatsapp_open_details_enabled'
const run = randomUUID().slice(0, 8)
const password = randomUUID()
const sender = { id: randomUUID(), email: `e2e-whatsapp-${run}@example.com` }
const nodId = randomUUID()
const groupId = randomUUID()
const recipientCode = `e2e${run}`
let flagBefore = true

const openedAt = async (id: string) =>
  (await sql`select opened_at, read_at, status from nod_deliveries where nod_id = ${id} or group_nod_id = ${id}`)[0]

test.describe.configure({ mode: 'serial', timeout: 90_000 })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`insert into users (id, name, email, email_verified) values (${sender.id}, 'E2e sender', ${sender.email}, true)`
  await sql`insert into accounts (id, user_id, account_id, provider_id, password)
            values (${randomUUID()}, ${sender.id}, ${sender.id}, 'credential', ${await hashPassword(password)})`
  await sql`insert into nods (id, sender_id, nod_type, message_body, status, hidden_from_wall, published_at)
            values (${nodId}, ${sender.id}, 'individual', 'WhatsApp e2e nod', 'published', true, now())`
  await sql`insert into group_nods (id, organizer_id, title, status, is_open, invite_code, recipient_code, published_at)
            values (${groupId}, ${sender.id}, 'WhatsApp e2e', 'published', false, ${`inv${run}`}, ${recipientCode}, now())`
  for (const [nod, group] of [[nodId, null], [null, groupId]]) {
    await sql`insert into nod_recipients (nod_id, group_nod_id, recipient_name) values (${nod}, ${group}, 'Jane')`
    await sql`insert into nod_deliveries (nod_id, group_nod_id, channel, status) values (${nod}, ${group}, 'whatsapp', 'sent')`
  }
  flagBefore = (await sql`select enabled from feature_flags where key = ${FLAG}`)[0]!.enabled as boolean
})

test.afterAll(async () => {
  await sql`update feature_flags set enabled = ${flagBefore} where key = ${FLAG}`
  await sql`delete from nods where id = ${nodId}`
  await sql`delete from group_nods where id = ${groupId}`
  await sql`delete from users where id = ${sender.id}`
})

test('only the link in our message counts, and not when the sender opens it', async ({ page, baseURL }) => {
  await page.goto(`/n/${nodId}`)
  await expect(page.getByText('WhatsApp e2e nod')).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(await openedAt(nodId)).toMatchObject({ opened_at: null, status: 'sent' })

  await apiSignIn(page, baseURL!, { email: sender.email, password })
  const asked = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/_serverFn/'))
  await page.goto(`/n/${nodId}?w=1`)
  expect((await asked).ok()).toBe(true)
  expect(await openedAt(nodId)).toMatchObject({ opened_at: null, status: 'sent' })
})

test('the recipient opening it is recorded, for a nod and a group card', async ({ page }) => {
  for (const [path, id] of [[`/n/${nodId}`, nodId], [`/g/${recipientCode}`, groupId]] as const) {
    await page.goto(`${path}?w=1`)
    await expect.poll(async () => (await openedAt(id))?.opened_at, { timeout: 20_000 }).not.toBeNull()
    expect(await openedAt(id)).toMatchObject({ status: 'delivered', read_at: expect.anything() })
  }
})

test('the sender sees it while the switch is on', async ({ page, baseURL }) => {
  await apiSignIn(page, baseURL!, { email: sender.email, password })
  const opened = page.getByText(/^Opened by Jane from WhatsApp on /)

  await sql`update feature_flags set enabled = true where key = ${FLAG}`
  await page.goto(`/nods/${nodId}`)
  await expect(opened).toBeVisible({ timeout: 20_000 })
  await page.screenshot({ path: 'test-results/whatsapp-opened.png', fullPage: true })

  await sql`update feature_flags set enabled = false where key = ${FLAG}`
  await page.goto(`/nods/${nodId}`)
  await expect(page.getByText('WhatsApp e2e nod')).toBeVisible({ timeout: 20_000 })
  await expect(opened).toHaveCount(0)
})
