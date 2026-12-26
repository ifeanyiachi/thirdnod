/**
 * Group card redo Phase 7 — the whole journey in one pass, with axe (WCAG 2.1
 * A/AA) failing the run on any violation along the way:
 * create (chip in on your own idea) → invite → a guest signs and chips in →
 * the organizer checks the dashboard and its sheets (focus trap, Escape) →
 * sends now → the logged-out recipient opens it and thanks everyone.
 *
 * Each gift mode at create is covered by group-create-phase1, and a scheduled
 * send by group-sign-send-phase5.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Deletes everything it creates afterwards. Sends no
 * email: the send uses "I'll share the link myself" and the guest gives none.
 */
import { test, expect, type Locator, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const ORGANIZER_PASSWORD = process.env.E2E_PASSWORD ?? 'password'
const RUN = randomBytes(3).toString('hex')
const NAME = `Ada P7${RUN}`
const MOBILE = { width: 393, height: 852 }
const DESKTOP = { width: 1280, height: 800 }

let groupId = ''
let inviteCode = ''

test.describe.configure({ mode: 'serial', timeout: 240_000 })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`delete from rate_limit_buckets where (name = 'anon-contribute' or name like 'group-reveal-%') and key = 'unknown'`
})

test.afterAll(async () => {
  const groups = await sql`select g.id from group_nods g join nod_recipients r on r.group_nod_id = g.id
                           where r.recipient_name = ${NAME}`
  const ids = groups.map((g) => g.id)
  await sql`delete from nod_reactions where nod_id in (select id from nods where group_nod_id = any(${ids}))`
  await sql`delete from group_nod_contributors where group_nod_id = any(${ids})`
  await sql`delete from nods where group_nod_id = any(${ids})`
  await sql`delete from nod_recipients where group_nod_id = any(${ids})`
  await sql`delete from group_nods where id = any(${ids})`
})

async function signIn(page: Page, baseURL: string) {
  await apiSignIn(page, baseURL, { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD })
}

/** Every WCAG 2.1 A/AA violation on the page, as "rule: selector | why". */
async function axe(page: Page, scope?: string) {
  // Let colour/opacity transitions finish, or axe measures a half-faded element.
  await page.waitForTimeout(500)
  let builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
  if (scope) builder = builder.include(scope)
  const { violations } = await builder.analyze()
  return violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id}: ${n.target.join(' ')} | ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 220)}`),
  )
}

/** Check the page at desktop and phone width. */
async function axeBoth(page: Page, scope?: string) {
  await page.setViewportSize(DESKTOP)
  expect(await axe(page, scope), 'desktop').toEqual([])
  await page.setViewportSize(MOBILE)
  expect(await axe(page, scope), 'mobile').toEqual([])
  await page.setViewportSize(DESKTOP)
}

/** Click until React has hydrated and the click takes. */
async function clickUntil(target: Locator, shown: Locator) {
  await expect
    .poll(
      async () => {
        if (!(await shown.isVisible())) await target.click({ timeout: 5_000 }).catch(() => {})
        return shown.isVisible()
      },
      { timeout: 30_000, intervals: [1_500] },
    )
    .toBe(true)
}

test('create: chip in on your own idea, then the invite step', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto('/groups/new', { waitUntil: 'domcontentloaded' })
  const input = page.getByLabel('Their name')
  await expect
    .poll(
      async () => {
        await input.fill('')
        await input.fill(NAME)
        return page.getByTestId('group-cover').getByText(NAME, { exact: true }).isVisible()
      },
      { timeout: 60_000, intervals: [2_000] },
    )
    .toBe(true)
  await axeBoth(page)

  await page.getByRole('button', { name: /Birthday/ }).click()
  await page.getByLabel(/A line underneath/).fill('Happy birthday from all of us')
  await page.getByRole('button', { name: 'Next: add people' }).click()
  await axeBoth(page)
  await page.getByRole('button', { name: 'Next: a gift' }).click()
  await page.getByText('Chip in together').click()
  await axeBoth(page)
  await page.getByRole('button', { name: 'Add from shop' }).click()
  await expect(page.getByRole('dialog').locator('button[aria-pressed]').first()).toBeVisible({ timeout: 20_000 })
  await axeBoth(page, '[role="dialog"]')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Add custom' }).click()
  await page.getByLabel('What is it?').fill('Weekend spa voucher')
  await page.getByLabel('Roughly how much?').fill('60000')
  await axeBoth(page, '[role="dialog"]')
  await page.getByRole('button', { name: 'Add gift' }).click()
  await page.getByLabel(/Where to send it/).fill('GTBank 0123456789 Ada Fund')
  await axeBoth(page)

  await page.getByRole('button', { name: `Create ${NAME}’s nod` }).click()
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}\/invite$/, { timeout: 30_000 })
  groupId = page.url().match(/groups\/([0-9a-f-]{36})\/invite/)![1]!
  const [g] = await sql`select invite_code from group_nods where id = ${groupId}`
  inviteCode = g!.invite_code
  await expect(page.getByTestId('invite-link')).toContainText(`/group/${inviteCode}`)
  await axeBoth(page)
})

test('a guest opens the link, signs and chips in', async ({ page }) => {
  await page.goto(`/group/${inviteCode}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('group-cover')).toContainText('Happy birthday from all of us')
  await axeBoth(page)

  await page.goto(`/group/${inviteCode}/contribute`, { waitUntil: 'domcontentloaded' })
  const box = page.getByLabel('Your message')
  const message = 'Happy birthday Ada, from the Phase 7 e2e'
  await expect
    .poll(
      async () => {
        await box.fill('')
        await box.fill(message)
        return page.getByText(/^\d+\/3000$/).first().textContent()
      },
      { timeout: 60_000, intervals: [2_000] },
    )
    .toBe(`${message.length}/3000`)
  await page.getByLabel(/your name/).fill('Bola Guest')

  const chipIn = page.getByTestId('chip-in')
  await clickUntil(page.getByRole('button', { name: /Chip in/ }), chipIn)
  await chipIn.getByRole('button', { name: /5,000/ }).click()
  await axeBoth(page)

  await page.getByRole('button', { name: 'Sign the nod' }).click()
  await expect(page.getByRole('heading', { name: 'It’s on the nod' })).toBeVisible({ timeout: 30_000 })
  await axeBoth(page)

  const [row] = await sql`select chip_in_amount, nod_id from group_nod_contributors
                          where group_nod_id = ${groupId} and contributor_name = 'Bola Guest'`
  expect(row!.chip_in_amount).toBe(5000)
  expect(row!.nod_id).toBeTruthy()
})

test('the organizer: dashboard, list, sheets trap focus and close on Escape, then send now', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await page.goto('/groups', { waitUntil: 'domcontentloaded' })
  await expect(page.getByText(`${NAME}’s card`)).toBeVisible({ timeout: 30_000 })
  await axeBoth(page, 'main')

  await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('card-thumb').filter({ hasText: 'Bola' })).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[aria-current="step"]')).toHaveCount(1)
  await axeBoth(page, 'main')

  // People page, then the settings panel: every section open in turn, then the delete dialog traps focus and gives it back.
  const dialog = page.getByRole('dialog')
  await page.goto(`/groups/${groupId}/people`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1, name: `2 people on ${NAME}’s nod` })).toBeVisible({ timeout: 30_000 })
  await axeBoth(page)
  await page.getByRole('link', { name: `${NAME}’s nod` }).click()
  const settings = page.getByRole('button', { name: 'Settings', exact: true })
  await clickUntil(settings, page.getByRole('button', { name: /^Sign by/ }))
  await clickUntil(page.getByRole('button', { name: /^Sign by/ }), page.getByLabel('Last day to sign'))
  for (const section of [/^Who can sign/, /^Reminders/, /^Gift/, /^Design/, /^Send to/]) {
    const button = page.getByRole('button', { name: section })
    await button.click()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(await axe(page, '[role="dialog"]'), String(section)).toEqual([])
  }
  const trigger = page.getByRole('button', { name: 'Delete this nod' })
  await trigger.click()
  const confirm = page.getByRole('dialog', { name: 'Delete this nod?' })
  expect(await axe(page, '[role="dialog"]')).toEqual([])
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab')
    expect(await confirm.evaluate((d) => d.contains(document.activeElement)), `focus left the dialog after ${i + 1} tabs`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(confirm).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(settings).toBeFocused()

  // Send sheet: same checks, then send now with a link.
  const send = page.getByRole('banner').getByRole('button', { name: 'Review & send' })
  await clickUntil(send, dialog)
  expect(await axe(page, '[role="dialog"]')).toEqual([])
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await clickUntil(send, dialog)
  await dialog.getByLabel('I’ll share the link myself').check()
  await dialog.getByRole('button', { name: `Send to ${NAME} now` }).click()
  await expect(dialog.getByTestId('reveal-link')).toContainText(`/n/group/${groupId}`, { timeout: 30_000 })
  expect(await axe(page, '[role="dialog"]')).toEqual([])
  expect((await sql`select status from group_nods where id = ${groupId}`)[0]!.status).toBe('published')
})

test('the recipient reads it without an account', async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { level: 1 })).toContainText(NAME, { timeout: 30_000 })
  await clickUntil(page.getByRole('button', { name: 'Open it' }), page.getByRole('button', { name: 'Read it' }))
  await axeBoth(page)
  await page.getByRole('button', { name: 'Read it' }).click()
  await expect(page.getByText('Happy birthday Ada, from the Phase 7 e2e')).toBeVisible()
  await axeBoth(page)
  // One signer: nothing to choose between.
  await expect(page.getByRole('button', { name: /See all/ })).toHaveCount(0)
  await page.getByRole('button', { name: 'Leave a comment' }).click()
  await expect(page.getByRole('textbox', { name: 'Write a comment' })).toBeVisible({ timeout: 30_000 })
  await axeBoth(page)
})
