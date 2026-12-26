/**
 * The Group Nod create flow: who and words, people, gift, then the invite page.
 * The nod is created once, at the end of the gift step. Also checks that an older multi-item gift still edits
 * without losing items.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Signs in as the shared staging test user and deletes
 * every group it creates afterwards.
 */
import { test, expect, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const ORGANIZER_PASSWORD = process.env.E2E_PASSWORD ?? 'password'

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
  await apiSignIn(page, baseURL!, { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD })
})

/** Open /groups/new and type the name until React (the live preview) picks it up. */
async function startCard(page: Page, name: string) {
  await page.goto('/groups/new', { waitUntil: 'domcontentloaded' })
  const input = page.getByLabel('Their name')
  const preview = page.getByTestId('group-cover').getByText(name, { exact: true })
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
  // The URL changes before the page itself has loaded.
  await expect(page.getByRole('heading', { name: 'Send this to everyone who should sign' })).toBeVisible({ timeout: 30_000 })
}

/** From the first step to the gift step, adding nobody. */
async function toGiftStep(page: Page) {
  await page.getByRole('button', { name: 'Next: add people' }).click()
  await expect(page.getByRole('heading', { name: /Who should sign/ })).toBeFocused()
  await page.getByRole('button', { name: 'Next: a gift' }).click()
  await expect(page.getByRole('heading', { name: 'Add a gift?' })).toBeVisible()
}

test('no gift: one create, straight to the invite page, words on the nod', async ({ page }) => {
  const name = recipient('None')
  await startCard(page, name)
  await page.getByRole('button', { name: /Birthday/ }).click()
  await expect(page.getByLabel('Headline')).toHaveValue(`Happy Birthday, ${name}!`)
  await page.getByLabel(/A line underneath/).fill('We all love you')
  await expect(page.getByTestId('group-cover')).toContainText('We all love you')
  const signBy = await page.getByLabel('Sign by').inputValue()
  expect(signBy).toMatch(/^\d{4}-\d{2}-\d{2}$/)

  await toGiftStep(page)
  expect(await groupsFor(name)).toHaveLength(0)
  await page.getByRole('button', { name: `Create ${name}’s nod` }).click()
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
  // The whole sign-by day counts.
  const [row] = await sql`select to_char(submission_deadline, 'YYYY-MM-DD HH24:MI') as d from group_nods where id = ${groups[0]!.id}`
  expect(row!.d).toBe(`${signBy} 23:59`)
})

test('people: mistakes are caught, a typed person still counts, WhatsApp links wait on the invite page', async ({ page }) => {
  const name = recipient('People')
  await startCard(page, name)
  await page.getByLabel('Headline').fill('Bon voyage')
  await page.getByRole('button', { name: /Farewell/ }).click()
  await expect(page.getByLabel('Headline')).toHaveValue('Bon voyage')

  await page.getByRole('button', { name: 'Next: add people' }).click()
  const who = page.getByLabel('Name', { exact: true })
  const contact = page.getByLabel('Email or WhatsApp number')
  await who.fill('Kofi')
  await contact.fill('kofi@nowhere')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('doesn’t look like')
  await contact.fill('+234 800 000 0001')
  await contact.press('Enter')
  await expect(page.getByText('You and Kofi signing')).toBeVisible()

  // Typed but not added.
  await who.fill('Ife')
  await contact.fill('+234 800 000 0002')
  await page.getByRole('button', { name: 'Next: a gift' }).click()
  await expect(page.getByText('You and 2 others signing')).toBeVisible()

  // Back keeps everyone.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('listitem')).toHaveCount(2)
  await page.getByRole('button', { name: 'Next: a gift' }).click()

  await page.getByRole('button', { name: `Create ${name}’s nod` }).click()
  await expectOnInvite(page)
  const link = page.getByRole('link', { name: 'Open WhatsApp for Kofi' })
  await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/2348000000001\?text=/)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(link).toBeVisible({ timeout: 30_000 })

  const [group] = await groupsFor(name)
  expect(group!.title).toBe('Bon voyage')
  const invited = await sql`select contributor_name, invite_channel from group_nod_contributors
                            where group_nod_id = ${group!.id} and invite_channel is not null order by display_order`
  expect(invited).toEqual([
    { contributor_name: 'Kofi', invite_channel: 'whatsapp' },
    { contributor_name: 'Ife', invite_channel: 'whatsapp' },
  ])
})

test('chip in on a custom gift: back keeps it, saved in the same create', async ({ page }) => {
  const name = recipient('Idea')
  await startCard(page, name)
  await toGiftStep(page)
  await page.getByText('Chip in together').click()
  const create = page.getByRole('button', { name: `Create ${name}’s nod` })
  await expect(create).toBeDisabled()

  await page.getByRole('button', { name: 'Add custom' }).click()
  await page.getByLabel('What is it?').fill('Spa day')
  await page.getByLabel('Roughly how much?').fill('30000')
  await page.getByRole('button', { name: 'Add gift' }).click()
  await expect(page.getByLabel('Pledge goal')).toHaveValue('30000')
  await expect(page.getByTestId('group-cover')).toContainText('Spa day')
  await page.getByLabel(/Where to send it/).fill('GTBank 0123456789 Ada E2e')

  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await page.getByRole('button', { name: 'Next: a gift' }).click()
  await expect(page.getByLabel(/Where to send it/)).toHaveValue('GTBank 0123456789 Ada E2e')
  await create.click()
  await expectOnInvite(page)

  const groups = await groupsFor(name)
  expect(groups).toHaveLength(1)
  expect(groups[0]).toMatchObject({
    gift_mode: 'collective',
    collective_gift_id: null,
    collective_gift_target: 30000,
    custom_gift_items: [{ name: 'Spa day', price: 30000 }],
    funding_account_details: 'GTBank 0123456789 Ada E2e',
  })
})

test('chip in on shop gifts: one is the collective gift, several are kept as items', async ({ page }) => {
  for (const picks of [1, 2]) {
    const name = recipient(`Shop${picks}`)
    await startCard(page, name)
    await toGiftStep(page)
    await page.getByText('Chip in together').click()
    await page.getByRole('button', { name: 'Add from shop' }).click()
    const shop = page.getByRole('dialog')
    const tiles = shop.locator('button[aria-pressed]')
    await expect(tiles.first()).toBeVisible({ timeout: 20_000 })
    for (let i = 0; i < picks; i++) await tiles.nth(i).click()
    await expect(shop.getByText(new RegExp(`^${picks} selected`))).toBeVisible()
    await shop.getByRole('button', { name: 'Add to gift box' }).click()
    await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(picks)
    const goal = Number(await page.getByLabel('Pledge goal').inputValue())
    expect(goal).toBeGreaterThan(0)
    await page.getByRole('button', { name: `Create ${name}’s nod` }).click()
    await expectOnInvite(page)

    const [group] = await groupsFor(name)
    expect(group).toMatchObject({ gift_mode: 'collective', collective_gift_target: goal })
    if (picks === 1) {
      expect(group!.collective_gift_id).toBeTruthy()
      expect(group!.custom_gift_items).toBeNull()
    } else {
      expect(group!.collective_gift_id).toBeNull()
      expect(group!.custom_gift_items).toHaveLength(2)
      for (const item of group!.custom_gift_items) expect(item.productId).toBeTruthy()
    }
  }
})

test('everyone brings their own, and leaving asks first', async ({ page }) => {
  const name = recipient('Own')
  await startCard(page, name)
  await page.getByRole('button', { name: 'Back to dashboard' }).click()
  await expect(page.getByRole('heading', { name: 'Cancel this nod?' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Cancel and go to dashboard' })).toHaveAttribute('href', '/dashboard')
  await page.getByRole('button', { name: 'Stay on this page' }).click()
  await expect(page.getByLabel('Their name')).toHaveValue(name)

  await toGiftStep(page)
  await page.getByText('Everyone brings their own').click()
  await page.getByRole('button', { name: `Create ${name}’s nod` }).click()
  await expectOnInvite(page)

  const [group] = await groupsFor(name)
  expect(group).toMatchObject({ gift_mode: 'individual', collective_gift_target: null })
})

test('an older multi-item gift opens in settings and edits without losing items', async ({ page }) => {
  await page.goto(`/groups/${legacyGroupId}`, { waitUntil: 'domcontentloaded' })
  const goal = page.getByLabel('Pledge goal')
  const gift = page.getByRole('button', { name: /^Gift/ })
  await expect
    .poll(
      async () => {
        if (await gift.isVisible()) {
          if (!(await goal.isVisible())) await gift.click().catch(() => {})
        } else if (!(await page.getByRole('dialog').isVisible())) await page.getByRole('button', { name: 'Settings' }).click().catch(() => {})
        return goal.isVisible()
      },
      { timeout: 30_000, intervals: [1_500] },
    )
    .toBe(true)
  await expect(goal).toHaveValue('14000')
  await expect(page.getByRole('button', { name: /^Remove (Cake|Flowers)$/ })).toHaveCount(2)

  // The goal follows the total, and the change saves itself.
  await page.getByRole('button', { name: 'Add custom' }).click()
  // Escape closes the gift dialog, not the panel under it.
  await expect(page.getByLabel('What is it?')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByLabel('What is it?')).toHaveCount(0)
  await expect(goal).toBeVisible()
  await page.getByRole('button', { name: 'Add custom' }).click()
  await page.getByLabel('What is it?').fill('Balloons')
  await page.getByLabel('Roughly how much?').fill('2000')
  await page.getByRole('button', { name: 'Add gift' }).click()
  await expect(goal).toHaveValue('16000')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 20_000 })

  const [group] = await sql`select custom_gift_items, collective_gift_target from group_nods where id = ${legacyGroupId}`
  expect(group!.custom_gift_items).toEqual([
    { name: 'Cake', price: 8000 },
    { name: 'Flowers', description: 'Roses', price: 6000 },
    { name: 'Balloons', price: 2000 },
  ])
  expect(group!.collective_gift_target).toBe(16000)
})
