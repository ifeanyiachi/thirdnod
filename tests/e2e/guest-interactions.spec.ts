/**
 * Reacting to and commenting on a public nod without an account.
 *
 * Writes to the database: run only against STAGING or the local CI database. Seeds its own nods
 * (kept off the wall) and deletes them afterwards.
 */
import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { neon, TEST_DB_HOSTS } from './db'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)
const nodId = randomUUID()
const workspaceNodId = randomUUID()
let hasWorkspace = false

test.describe.configure({ mode: 'serial', timeout: 120_000 })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`insert into nods (id, nod_type, message_body, status, hidden_from_wall, published_at)
            values (${nodId}, 'individual', 'Guest e2e nod', 'published', true, now())`
  const [workspace] = await sql`select id from workspaces limit 1`
  if (workspace) {
    hasWorkspace = true
    await sql`insert into nods (id, nod_type, message_body, status, hidden_from_wall, published_at, workspace_id)
              values (${workspaceNodId}, 'individual', 'Guest e2e workspace nod', 'published', true, now(), ${workspace.id})`
  }
})

test.afterAll(async () => {
  await sql`delete from nods where id = any(${[nodId, workspaceNodId]})`
})

test('a guest reacts and comments, and only they can take it back', async ({ page, browser }) => {
  await page.goto(`/n/${nodId}`, { waitUntil: 'domcontentloaded' })
  const love = page.getByRole('region', { name: 'Reactions' }).locator('button[aria-pressed]').first()
  const comments = page.getByRole('region', { name: /comment/ })
  await expect(love).toBeEnabled({ timeout: 45_000 })
  await love.click()
  await comments.getByLabel('Write a comment').fill('This made my day.')
  await comments.getByRole('button', { name: 'Comment', exact: true }).click()
  await expect(comments.getByText('This made my day.')).toBeVisible()
  await expect(comments.getByText('A guest', { exact: true })).toBeVisible()
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.map((v) => v.id)).toEqual([])

  const [reaction] = await sql`select user_id, guest_key from nod_reactions where nod_id = ${nodId}`
  expect(reaction!.user_id).toBeNull()
  expect(reaction!.guest_key).toMatch(/^[0-9a-f]{64}$/)

  const stranger = await (await browser.newContext()).newPage()
  await stranger.goto(`/n/${nodId}`, { waitUntil: 'domcontentloaded' })
  await expect(stranger.getByText('This made my day.')).toBeVisible({ timeout: 45_000 })
  await expect(stranger.getByRole('button', { name: 'Delete your comment' })).toHaveCount(0)
  await expect(stranger.getByRole('button', { name: 'Love, 1', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await stranger.context().close()

  await comments.getByRole('button', { name: 'Delete your comment' }).click()
  await expect(comments.getByText('This made my day.')).toHaveCount(0)
})

test('a workspace nod still asks guests to log in', async ({ page }) => {
  test.skip(!hasWorkspace, 'no workspace in this database')
  await page.goto(`/n/${workspaceNodId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByText('Sign in to leave a comment.')).toBeVisible({ timeout: 45_000 })
  await expect(page.getByRole('region', { name: 'Reactions' }).locator('button[aria-pressed]').first()).toBeDisabled()
})
