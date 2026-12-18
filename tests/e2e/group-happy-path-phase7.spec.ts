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
import { randomBytes } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'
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
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()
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
  const input = page.getByLabel(/Who.s it for/)
  await expect
    .poll(
      async () => {
        await input.fill('')
        await input.fill(NAME)
        return page.getByText(NAME, { exact: true }).first().isVisible()
      },
      { timeout: 60_000, intervals: [2_000] },
    )
    .toBe(true)
  await axeBoth(page)

  await page.getByRole('button', { name: /Birthday/ }).click()
  await page.getByLabel(/A line for the card/).fill('Happy birthday from all of us')
  await page.getByRole('radio', { name: 'Chip in together' }).click()
  await page.getByRole('button', { name: 'Continue to set up gift' }).click()
  await page.getByRole('tab', { name: 'Your own idea' }).click()
  await page.getByLabel('What is it?').fill('Weekend spa voucher')
  await page.getByLabel('Roughly how much?').fill('60000')
  await page.getByLabel(/Where people send their pledge/).fill('GTBank 0123456789 Ada Fund')
  await axeBoth(page)

  await page.getByRole('button', { name: `Create ${NAME}'s card` }).click()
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
  const box = page.getByPlaceholder(/Write your message/)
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
  await page.getByLabel('Your name').fill('Bola Guest')

  const chipIn = page.getByTestId('chip-in')
  await clickUntil(page.getByRole('button', { name: /Chip in/ }), chipIn)
  await chipIn.getByRole('button', { name: /5,000/ }).click()
  await axeBoth(page)

  await page.getByRole('button', { name: 'Sign the card' }).click()
  await expect(page.getByRole('heading', { name: 'Your card is in' })).toBeVisible({ timeout: 30_000 })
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

  // Settings sheet: focus moves in, Tab stays in, Escape closes and returns focus.
  const trigger = page.getByRole('button', { name: 'Card settings' })
  const dialog = page.getByRole('dialog')
  await clickUntil(trigger, dialog)
  await expect(dialog.getByRole('heading', { name: 'Card settings' })).toBeVisible()
  expect(await axe(page, '[role="dialog"]')).toEqual([])
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    expect(await dialog.evaluate((d) => d.contains(document.activeElement)), `focus left the sheet after ${i + 1} tabs`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()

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

test('the recipient opens it without an account, reacts and thanks everyone', async ({ page }) => {
  await page.goto(`/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
  const open = page.getByRole('button', { name: /Open your card/ })
  await expect(open).toBeVisible({ timeout: 30_000 })
  await axeBoth(page)

  const heading = page.getByRole('heading', { name: `${NAME}, someone signed this for you` })
  await clickUntil(open, heading)
  await expect(page.getByTestId('reveal-card')).toContainText('Happy birthday Ada, from the Phase 7 e2e')
  await axeBoth(page)

  await page.getByRole('button', { name: /Love it/ }).click()
  await expect(page.getByRole('button', { name: /Love it/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByLabel('Thank everyone').fill('Thank you all!')
  await page.getByRole('button', { name: 'Send thanks' }).click()
  await expect(page.getByText('Thanks sent to everyone')).toBeVisible()

  await page.getByRole('button', { name: 'Go to the last page' }).click()
  await page.getByTestId('reveal-gift').click()
  await expect(page.getByTestId('reveal-gift')).toContainText('Weekend spa voucher')
  await axeBoth(page)

  const [g] = await sql`select thank_you_note from group_nods where id = ${groupId}`
  expect(g!.thank_you_note).toBe('Thank you all!')
})
