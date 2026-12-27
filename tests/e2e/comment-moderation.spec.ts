/**
 * A nod's sender and recipient can delete any comment on it; other signed-in people can't.
 *
 * Writes to the database: run only against STAGING or the local CI database. Seeds its own
 * accounts, workspace and nods (kept off the wall) and deletes them afterwards.
 */
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { hashPassword } from 'better-auth/crypto'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)
const run = randomUUID().slice(0, 8)
const password = randomUUID()
const account = (role: string) => ({ id: randomUUID(), email: `e2e-${role}-${run}@example.com` })
const sender = account('sender')
const recipient = account('recipient')
const bystander = account('bystander')
const accounts = [sender, recipient, bystander]
const nodId = randomUUID()
const workspaceNodId = randomUUID()
const groupId = randomUUID()
const signedNodId = randomUUID()
const workspaceId = randomUUID()

test.describe.configure({ mode: 'serial', timeout: 120_000 })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  const hash = await hashPassword(password)
  for (const a of accounts) {
    await sql`insert into users (id, email, name, email_verified) values (${a.id}, ${a.email}, 'E2e person', true)`
    await sql`insert into accounts (user_id, account_id, provider_id, password) values (${a.id}, ${a.id}, 'credential', ${hash})`
  }
  await sql`insert into workspaces (id, name, slug, owner_id) values (${workspaceId}, 'E2e moderation', ${`e2e-moderation-${run}`}, ${sender.id})`
  await sql`insert into nods (id, sender_id, nod_type, message_body, status, hidden_from_wall, published_at)
            values (${nodId}, ${sender.id}, 'individual', 'Moderation e2e nod', 'published', true, now())`
  await sql`insert into nods (id, nod_type, message_body, status, hidden_from_wall, published_at, workspace_id)
            values (${workspaceNodId}, 'individual', 'Moderation e2e workspace nod', 'published', true, now(), ${workspaceId})`
  await sql`insert into group_nods (id, organizer_id, title, status, is_open, invite_code, published_at)
            values (${groupId}, ${sender.id}, 'Moderation e2e', 'published', false, ${`e2e${run}`}, now())`
  // Matched by verified email, and in a different case than the account's.
  await sql`insert into nods (id, sender_id, group_nod_id, nod_type, message_body, status)
            values (${signedNodId}, ${sender.id}, ${groupId}, 'group', 'Moderation e2e group nod', 'published')`
  await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, nod_id, is_approved)
            values (${groupId}, ${sender.id}, 'E2e person', ${signedNodId}, true)`
  for (const [nod, group] of [[nodId, null], [workspaceNodId, null], [null, groupId]]) {
    await sql`insert into nod_recipients (nod_id, group_nod_id, recipient_name, email)
              values (${nod}, ${group}, 'E2e person', ${recipient.email.toUpperCase()})`
  }
})

test.afterAll(async () => {
  await sql`delete from group_nod_contributors where group_nod_id = ${groupId}`
  await sql`delete from nods where id = any(${[nodId, workspaceNodId, signedNodId]})`
  await sql`delete from group_nods where id = ${groupId}`
  await sql`delete from workspaces where id = ${workspaceId}`
  await sql`delete from users where id = any(${accounts.map((a) => a.id)})`
})

const thread = (page: Page) => page.getByRole('region', { name: /comment/ })
const guestComment = (body: string) =>
  sql`insert into nod_responses (nod_id, guest_key, guest_name, response_body) values (${nodId}, ${'b'.repeat(64)}, 'Troll', ${body})`

async function deleteTrollComment(page: Page, body: string) {
  await expect(thread(page).getByText(body)).toBeVisible({ timeout: 45_000 })
  const trash = thread(page).getByRole('button', { name: 'Delete the comment from Troll', exact: true })
  await trash.click()
  await thread(page).getByRole('button', { name: 'Keep' }).click()
  await expect(thread(page).getByText(body)).toBeVisible()
  await trash.click()
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map((v) => v.id)).toEqual([])
  await thread(page).getByRole('button', { name: 'Delete the comment from Troll for good' }).click()
  await expect(thread(page).getByText(body)).toHaveCount(0)
}

test('someone else signed in can react and comment, but not delete others’ comments', async ({ page, baseURL }) => {
  await guestComment('Rude one')
  await apiSignIn(page, baseURL!, { email: bystander.email, password })
  await page.goto(`/n/${nodId}`, { waitUntil: 'domcontentloaded' })
  await expect(thread(page).getByText('Rude one')).toBeVisible({ timeout: 45_000 })
  await expect(thread(page).getByRole('button', { name: /Delete the comment/ })).toHaveCount(0)

  const love = page.getByRole('region', { name: 'Reactions' }).locator('button[aria-pressed]').first()
  await love.click()
  await expect.poll(async () => (await sql`select user_id from nod_reactions where nod_id = ${nodId}`)[0]?.user_id).toBe(bystander.id)
  await thread(page).getByLabel('Write a comment').fill('Signed in here')
  await thread(page).getByRole('button', { name: 'Comment', exact: true }).click()
  await expect(thread(page).getByText('Signed in here')).toBeVisible()

  // The button being hidden isn't the protection: replay the page's own delete call for the other comment.
  const [rude] = await sql`select id from nod_responses where nod_id = ${nodId} and response_body = 'Rude one'`
  const [own] = await sql`select id from nod_responses where nod_id = ${nodId} and response_body = 'Signed in here'`
  let reply = ''
  await page.route('**/_serverFn/**', async (route) => {
    const body = route.request().postData()
    if (!body?.includes(own!.id)) return route.continue()
    const response = await route.fetch({ postData: body.replace(own!.id, rude!.id) })
    reply = await response.text()
    await route.fulfill({ response })
  })
  await thread(page).getByRole('button', { name: 'Delete your comment' }).click()
  await expect(thread(page).getByText("Couldn't delete. Try again.")).toBeVisible()
  expect(reply).toContain('Not your response')
  expect(await sql`select id from nod_responses where nod_id = ${nodId}`).toHaveLength(2)
})

test('the recipient deletes a guest’s comment', async ({ page, baseURL }) => {
  await apiSignIn(page, baseURL!, { email: recipient.email, password })
  await page.goto(`/n/${nodId}`, { waitUntil: 'domcontentloaded' })
  await deleteTrollComment(page, 'Rude one')
})

test('the sender deletes a guest’s comment, on the public page and on their own', async ({ page, baseURL }) => {
  await guestComment('Rude two')
  await apiSignIn(page, baseURL!, { email: sender.email, password })
  await page.goto(`/n/${nodId}`, { waitUntil: 'domcontentloaded' })
  await deleteTrollComment(page, 'Rude two')

  await guestComment('Rude three')
  await page.goto(`/nods/${nodId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Rude three')).toBeVisible({ timeout: 45_000 })
  await page.getByRole('button', { name: 'Delete the comment from Troll', exact: true }).click()
  await page.getByRole('button', { name: 'Delete the comment from Troll for good' }).click()
  await expect(page.getByText('Rude three')).toHaveCount(0)
})

test('the organizer deletes a guest’s comment on a group nod', async ({ page, baseURL }) => {
  await sql`insert into group_nod_responses (group_nod_id, guest_key, guest_name, response_body)
            values (${groupId}, ${'b'.repeat(64)}, 'Troll', 'Rude group one')`
  await apiSignIn(page, baseURL!, { email: sender.email, password })
  // The comments are on the envelope's last screen.
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(async () => {
    await page.getByRole('button', { name: 'Open it' }).click({ timeout: 1_000 })
    await expect(page.getByRole('button', { name: 'Read it' })).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 45_000 })
  await page.getByRole('button', { name: 'Read it' }).click()
  await page.getByRole('button', { name: 'Leave a comment' }).click()
  await deleteTrollComment(page, 'Rude group one')
})

test('a workspace nod opens only for its members, and the recipient can’t delete others’ comments', async ({ page, baseURL }) => {
  await sql`insert into nod_responses (nod_id, user_id, response_body) values (${workspaceNodId}, ${bystander.id}, 'Colleague comment')`
  await page.goto(`/n/${workspaceNodId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Nod not found')).toBeVisible({ timeout: 45_000 })

  // Signing in isn't enough either: they have to be in the workspace.
  await apiSignIn(page, baseURL!, { email: recipient.email, password })
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Nod not found')).toBeVisible({ timeout: 45_000 })

  await sql`insert into workspace_members (workspace_id, user_id, status) values (${workspaceId}, ${recipient.id}, 'active')`
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByLabel('Write a comment')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByText('Colleague comment')).toBeVisible()
  await expect(page.getByRole('button', { name: /Delete the comment/ })).toHaveCount(0)
})
