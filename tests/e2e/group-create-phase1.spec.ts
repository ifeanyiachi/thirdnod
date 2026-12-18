/**
 * Group card redo Phase 1 — the create flow is one page: details, then an
 * optional gift step, and the card is created once at the end with the gift in
 * the same request. Also checks that an older multi-item gift still edits
 * without losing items.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Signs in as the shared staging test user and deletes
 * every group it creates afterwards.
 */
import { test, expect, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'

// Every recipient this spec creates carries the run tag, so cleanup finds them all.
const RUN = randomBytes(3).toString('hex')
const recipient = (label: string) => `P1${label} ${RUN}`

const legacyGroupId = randomUUID()

test.describe.configure({ mode: 'serial' })

async function groupsFor(name: string) {
  return sql`select g.* from group_nods g join nod_recipients r on r.group_nod_id = g.id
             where r.recipient_name = ${name}`
}

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  const [organizer] = await sql`select id from users where email = ${ORGANIZER_EMAIL}`
  expect(organizer, 'staging test user missing').toBeTruthy()

  const items = JSON.stringify([
    { name: 'Cake', price: 8000 },
    { name: 'Flowers', description: 'Roses', price: 6000 },
  ])
  await sql`insert into group_nods (id, organizer_id, title, invite_code, status, is_open, gift_mode, custom_gift_items, collective_gift_target)
            values (${legacyGroupId}, ${organizer!.id}, 'Phase 1 legacy gift', ${`e2e${RUN}`}, 'draft', true,
                    'collective', ${items}::jsonb, 14000)`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${legacyGroupId}, ${recipient('Legacy')})`
})

test.afterAll(async () => {
  const groups = await sql`select g.id from group_nods g join nod_recipients r on r.group_nod_id = g.id
                           where r.recipient_name like ${`P1% ${RUN}`}`
  const ids = groups.map((g) => g.id)
  await sql`delete from group_nod_contributors where group_nod_id = any(${ids})`
  await sql`delete from nod_recipients where group_nod_id = any(${ids})`
  await sql`delete from group_nods where id = any(${ids})`
})

test.beforeEach(async ({ page, baseURL }) => {
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD },
    headers: { Origin: new URL(baseURL!).origin },
  })
  expect(res.ok(), 'sign-in failed').toBeTruthy()
})

/** Open /groups/new and type the name until React (the live preview) picks it up. */
async function startCard(page: Page, name: string) {
  await page.goto('/groups/new', { waitUntil: 'domcontentloaded' })
  const input = page.getByLabel(/Who.s it for/)
  const preview = page.getByText(name, { exact: true }).first()
  for (let round = 0; round < 3; round++) {
    try {
      await expect
        .poll(
          async () => {
            await input.fill('')
            await input.fill(name)
            return preview.isVisible()
          },
          { timeout: 30_000, intervals: [2_000] },
        )
        .toBe(true)
      return
    } catch {
      await page.reload({ waitUntil: 'domcontentloaded' })
    }
  }
  await expect(preview).toBeVisible()
}

async function expectOnInvite(page: Page) {
  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}\/invite$/, { timeout: 30_000 })
}

test('no gift: one create, straight to the invite step, line on the preview', async ({ page }) => {
  const name = recipient('None')
  await startCard(page, name)
  await page.getByRole('button', { name: /Birthday/ }).click()
  await page.getByLabel(/A line for the card/).fill('We all love you')
  await expect(page.getByRole('paragraph').filter({ hasText: /^We all love you$/ })).toBeVisible()

  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expectOnInvite(page)

  const groups = await groupsFor(name)
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({
    gift_mode: 'none',
    occasion: 'birthday',
    description: 'We all love you',
    title: `Happy Birthday, ${name}!`,
    collective_gift_id: null,
    custom_gift_items: null,
  })
})

test('chip in on your own idea: back keeps details, gift saved in the same create', async ({ page }) => {
  const name = recipient('Idea')
  await startCard(page, name)
  await page.getByLabel(/A line for the card/).fill('From all of us')
  await page.getByRole('radio', { name: 'Chip in together' }).click()
  await page.getByRole('button', { name: 'Continue to set up gift' }).click()
  await expect(page.getByRole('heading', { name: 'Chip in together' })).toBeVisible()

  // Back and forth keeps both the details and the gift as entered.
  await page.getByRole('tab', { name: 'Your own idea' }).click()
  await page.getByLabel('What is it?').fill('Spa day')
  await page.getByRole('button', { name: 'Change' }).click()
  await expect(page.getByLabel(/Who.s it for/)).toHaveValue(name)
  await expect(page.getByLabel(/A line for the card/)).toHaveValue('From all of us')
  await page.getByRole('button', { name: 'Continue to set up gift' }).click()
  await expect(page.getByLabel('What is it?')).toHaveValue('Spa day')

  await page.getByLabel('Roughly how much?').fill('30000')
  await expect(page.getByLabel('Pledge goal')).toHaveValue('30000')
  await page.getByLabel(/Where people send their pledge/).fill('GTBank 0123456789 Ada E2e')

  // Nothing is created until the very end.
  expect(await groupsFor(name)).toHaveLength(0)
  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expectOnInvite(page)

  const groups = await groupsFor(name)
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({
    gift_mode: 'collective',
    description: 'From all of us',
    collective_gift_id: null,
    collective_gift_target: 30000,
    custom_gift_items: [{ name: 'Spa day', price: 30000 }],
    funding_account_details: 'GTBank 0123456789 Ada E2e',
  })
})

test('chip in on a shop gift: occasion picks, see all, goal from the price', async ({ page }) => {
  const name = recipient('Shop')
  await startCard(page, name)
  await page.getByRole('button', { name: /Birthday/ }).click()
  await page.getByRole('radio', { name: 'Chip in together' }).click()
  await page.getByRole('button', { name: 'Continue to set up gift' }).click()

  const panel = page.getByRole('tabpanel')
  const tiles = panel.locator('button[aria-pressed="false"]')
  await expect(tiles.first()).toBeVisible({ timeout: 20_000 })
  const occasionCount = await tiles.count()
  expect(occasionCount).toBeLessThanOrEqual(6)

  await page.getByRole('button', { name: 'See all gifts' }).click()
  await expect.poll(() => tiles.count(), { timeout: 20_000 }).toBeGreaterThan(occasionCount)

  await tiles.first().click()
  await expect(panel.locator('button[aria-pressed="true"]')).toHaveCount(1)
  const goal = await page.getByLabel('Pledge goal').inputValue()
  expect(Number(goal)).toBeGreaterThan(0)

  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expectOnInvite(page)

  const [group] = await groupsFor(name)
  expect(group!.gift_mode).toBe('collective')
  expect(group!.collective_gift_id).toBeTruthy()
  expect(group!.collective_gift_target).toBe(Number(goal))
  expect(group!.custom_gift_items).toBeNull()
})

test('everyone brings their own: explanation only, then create', async ({ page }) => {
  const name = recipient('Own')
  await startCard(page, name)
  await page.getByRole('radio', { name: 'Everyone brings their own' }).click()
  await page.getByRole('button', { name: 'Continue to set up gift' }).click()
  await expect(page.getByText('Each person brings their own')).toBeVisible()
  await page.getByRole('button', { name: `Create ${name}'s card` }).click()
  await expectOnInvite(page)

  const [group] = await groupsFor(name)
  expect(group).toMatchObject({ gift_mode: 'individual', collective_gift_target: null })
})

test('an older multi-item gift still edits without losing items', async ({ page }) => {
  await page.goto(`/groups/${legacyGroupId}/gift`, { waitUntil: 'domcontentloaded' })
  const names = page.getByLabel('What is it?')
  await expect(names).toHaveCount(2, { timeout: 20_000 })
  await expect(names.nth(0)).toHaveValue('Cake')
  await expect(names.nth(1)).toHaveValue('Flowers')
  await expect(page.getByLabel('Pledge goal')).toHaveValue('14000')

  // Click until hydrated: the save navigates back to the dashboard.
  await expect
    .poll(
      async () => {
        await page.getByRole('button', { name: 'Save gift' }).click()
        await page.waitForTimeout(2_000)
        return new URL(page.url()).pathname
      },
      { timeout: 60_000, intervals: [1_000] },
    )
    .toBe(`/groups/${legacyGroupId}`)

  const [group] = await sql`select custom_gift_items, collective_gift_target from group_nods where id = ${legacyGroupId}`
  expect(group!.custom_gift_items).toEqual([
    { name: 'Cake', price: 8000 },
    { name: 'Flowers', description: 'Roses', price: 6000 },
  ])
  expect(group!.collective_gift_target).toBe(14000)
})
