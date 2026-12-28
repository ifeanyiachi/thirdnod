/**
 * A sent group card's public page (the envelope): one nod per screen, readable without an
 * account or JavaScript and on pale and dark backgrounds (U6). The recipient's own link also
 * shows the gifts, takes an address and sends a thank-you, which the organizer then sees.
 * Everyone else reads the nods and ends at the reactions and comments.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Seeds its own organizer and sent cards and deletes them afterwards.
 */
import { test, expect, type Page } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { hashPassword } from 'better-auth/crypto'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes, randomUUID } from 'node:crypto'
import { backdropTone, parseHex, relativeLuminance } from '../../src/lib/group-reveal'
import { recipientKey } from '../../src/lib/recipient-link'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const RUN = randomBytes(3).toString('hex')
const RECIPIENT = `Ada P6${RUN}`
const organizer = { id: randomUUID(), email: `e2e-reveal-${RUN}@example.com`, password: randomUUID() }

const groupId = randomUUID()
const pairId = randomUUID()
const nodIds = { tunde: randomUUID(), chioma: randomUUID(), bola: randomUUID() }
const organizerId = organizer.id
let productName = ''

test.describe.configure({ mode: 'serial', timeout: 180_000 })

async function signedRow(nodId: string, name: string, order: number, backgroundId: string | null, user: string | null = null, group = groupId) {
  const customization = JSON.stringify(backgroundId ? { backgroundId } : {})
  await sql`insert into nods (id, sender_id, group_nod_id, nod_type, message_body, customization, status)
            values (${nodId}, ${user}, ${group}, 'group', ${`A card from ${name}`}, ${customization}::jsonb, 'published')`
  await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, nod_id, is_approved, display_order)
            values (${group}, ${user}, ${name}, ${nodId}, true, ${order})`
}

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  await sql`delete from rate_limit_buckets where name like 'group-reveal-%' and key = 'unknown'`
  await sql`insert into users (id, email, name, email_verified) values (${organizerId}, ${organizer.email}, 'E2e organizer', true)`
  await sql`insert into accounts (user_id, account_id, provider_id, password)
            values (${organizerId}, ${organizerId}, 'credential', ${await hashPassword(organizer.password)})`

  // The palest and darkest solid backgrounds people can pick.
  const solids = (await sql`select id, color_hex from design_assets
                            where is_active and color_hex is not null and file_url is null`) as { id: string; color_hex: string }[]
  const measured = solids
    .map((s) => ({ id: s.id, hex: s.color_hex, l: relativeLuminance(parseHex(s.color_hex)!) }))
    .sort((a, b) => b.l - a.l)
  const palest = measured[0]!
  const darkest = measured[measured.length - 1]!
  expect(backdropTone(palest.hex, false)).toBe('pale')
  expect(backdropTone(darkest.hex, false)).toBe('dark')

  // A shop gift that has to be posted, next to one of the organizer's own.
  const [product] = await sql`select id, name from products where product_type = 'physical' and deleted_at is null limit 1`
  productName = product!.name
  const giftItems = [
    { name: 'Weekend spa voucher', description: 'Two nights in Lekki', price: 60000 },
    { name: product!.name, price: 1000, productId: product!.id },
  ]
  await sql`insert into group_nods (id, organizer_id, title, description, invite_code, status, is_open, gift_mode,
                                    custom_gift_items, collective_gift_target, published_at)
            values (${groupId}, ${organizerId}, 'Phase 6 e2e', 'Thank you for every Friday', ${`e2e${RUN}r`}, 'published', false,
                    'collective', ${JSON.stringify(giftItems)}::jsonb,
                    60000, now())`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${groupId}, ${RECIPIENT})`
  await signedRow(nodIds.tunde, 'Tunde Bakare', 0, palest.id, organizerId)
  await signedRow(nodIds.chioma, 'Chioma Eze', 1, darkest.id)
  await signedRow(nodIds.bola, 'Bola Ade', 2, null)

  // Two people and no gift.
  await sql`insert into group_nods (id, organizer_id, title, invite_code, status, is_open, gift_mode, published_at)
            values (${pairId}, ${organizerId}, 'Phase 6 pair', ${`e2e${RUN}p`}, 'published', false, 'none', now())`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${pairId}, ${RECIPIENT})`
  await signedRow(randomUUID(), 'Tobi', 0, null, null, pairId)
  await signedRow(randomUUID(), 'Kemi', 1, null, null, pairId)
})

test.afterAll(async () => {
  await sql`delete from nod_reactions where nod_id = any(${Object.values(nodIds)})`
  for (const id of [groupId, pairId]) {
    await sql`delete from group_nod_contributors where group_nod_id = ${id}`
    await sql`delete from nods where group_nod_id = ${id}`
    await sql`delete from nod_recipients where group_nod_id = ${id}`
    await sql`delete from group_nods where id = ${id}`
  }
  await sql`delete from users where id = ${organizerId}`
})

async function signIn(page: Page, baseURL: string) {
  await apiSignIn(page, baseURL, organizer)
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 })
const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' })
const recipientUrl = (id: string) => `/n/group/${id}?for=${recipientKey(id)}`

/** Opens the envelope, retrying until React has hydrated and the click takes. */
async function openEnvelope(page: Page, url: string) {
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await expect(async () => {
    await button(page, 'Open it').click({ timeout: 1_000 })
    await expect(button(page, 'Read the first one')).toBeVisible({ timeout: 1_000 })
  }).toPass({ timeout: 45_000 })
}

/** Jumps from the opened envelope to the last screen. */
async function skipToEnd(page: Page) {
  await button(page, /^See all \d+$/).click()
  await button(page, 'Skip to the end').click()
}

const contrast = async (page: Page) => {
  // Buttons fade between colours even with reduced motion, and half-way colours aren't what people read.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => null))),
  )
  const results = await new AxeBuilder({ page }).withRules(['color-contrast', 'scrollable-region-focusable', 'button-name', 'label']).analyze()
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`))
}

test('a visitor reads every nod, then reacts and comments without an account', async ({ page }) => {
  await openEnvelope(page, `/n/group/${groupId}`)
  await expect(heading(page)).toHaveText(`For ${RECIPIENT}`)
  await expect(page.getByText('Thank you for every Friday')).toBeVisible()
  // The page is public: it says there is a gift, never what it is.
  await expect(page.getByLabel('Gift attached')).toBeVisible()
  const source = await (await page.request.get(`/n/group/${groupId}`)).text()
  expect(source).toContain('A card from Bola Ade')
  expect(source).not.toContain('Weekend spa voucher')

  await button(page, 'Read the first one').click()
  for (const [name, next] of [
    ['Tunde Bakare', 'Next: Chioma Eze'],
    ['Chioma Eze', 'Next: Bola Ade'],
    ['Bola Ade', 'Leave a comment'],
  ] as const) {
    await expect(heading(page)).toHaveText(name)
    await expect(page.getByText(`A card from ${name}`)).toBeVisible()
    await button(page, next).click()
  }
  await expect(button(page, 'Thank everyone')).toHaveCount(0)

  const reactions = page.getByRole('region', { name: 'Reactions' })
  const love = reactions.locator('button[aria-pressed]').first()
  const saved = async () => (await sql`select count(*)::int as n from group_nod_reactions where group_nod_id = ${groupId}`)[0]!.n
  await expect(love).toBeEnabled({ timeout: 30_000 })
  await love.click()
  await expect(love).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(saved).toBe(1)

  const comments = page.getByRole('region', { name: /comment/ })
  await comments.getByLabel('Your name (optional)').fill('Ngozi')
  await comments.getByLabel('Write a comment').fill('Lovely words, all of you.')
  await comments.getByRole('button', { name: 'Comment', exact: true }).click()
  await expect(comments.getByText('Lovely words, all of you.')).toBeVisible()
  await expect(comments.getByText('Guest', { exact: true })).toBeVisible()

  // The same browser gets both back after a reload, and can take them back.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(heading(page)).toHaveText('You’ve read all 3', { timeout: 30_000 })
  await skipToEnd(page)
  await expect(love).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 })
  await comments.getByRole('button', { name: 'Delete your comment' }).click()
  await expect(comments.getByText('Lovely words, all of you.')).toHaveCount(0)
  await love.click()
  await expect.poll(saved).toBe(0)
})

test('two people are enough for See all, and a card with no gift never mentions one', async ({ page }) => {
  await openEnvelope(page, recipientUrl(pairId))
  await expect(heading(page)).toHaveText('2 people wrote to you')
  await button(page, 'See all 2').click()
  await expect(heading(page)).toHaveText('Everyone who signed')
  await expect(page.getByText('You’ve read 0 of 2')).toBeVisible()
  await button(page, 'Kemi, not read yet').click()
  await expect(heading(page)).toHaveText('Kemi')
  await button(page, 'See all 2').click()
  await expect(button(page, 'Kemi, read')).toBeVisible()
  await expect(button(page, 'Skip to the end')).toBeVisible()
  await button(page, 'Close').click()
  await expect(page.getByText(/gift/i)).toHaveCount(0)
  await button(page, 'Say something back').click()
  await expect(heading(page)).toHaveText('Say something back')

  // Coming back picks up at the one not read yet.
  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(heading(page)).toHaveText('You’ve read 1 of 2', { timeout: 30_000 })
  await expect(button(page, 'See all 2')).toBeVisible()
  await button(page, 'Carry on with Tobi').click()
  await expect(heading(page)).toHaveText('Tobi')
})

test('the recipient reacts to a nod, sees the gifts, gives an address and thanks everyone', async ({ page }) => {
  await openEnvelope(page, recipientUrl(groupId))
  await button(page, 'Read the first one').click()
  await button(page, 'Love it').click()
  await expect(button(page, 'Love it')).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await sql`select count(*)::int as n from nod_reactions where nod_id = ${nodIds.tunde}`)[0]!.n).toBe(1)

  await button(page, 'See all 3').click()
  await button(page, 'Skip to the gift').click()
  await expect(heading(page)).toHaveText('And they got you something')
  await expect(page.getByText('Weekend spa voucher')).toBeVisible()
  await expect(page.getByText('Two nights in Lekki')).toBeVisible()
  await expect(page.getByText(productName, { exact: true })).toBeVisible()
  await expect(page.getByText('60000')).toHaveCount(0)
  await button(page, 'Add a delivery address').click()
  await page.getByLabel('Where should it go?').fill('12 Test Close, Yaba, Lagos')
  await button(page, 'Save address').click()
  await expect(page.getByText('Address saved. It’s going to 12 Test Close, Yaba, Lagos')).toBeVisible()
  const [row] = await sql`select delivery_address from nod_recipients where group_nod_id = ${groupId}`
  expect(row!.delivery_address.address).toBe('12 Test Close, Yaba, Lagos')
  // Locked from here: changing it takes the organizer.
  await expect(button(page, 'Ask to change the address')).toBeVisible()
  await expect(button(page, 'Change the address')).toHaveCount(0)

  await button(page, 'Say something back').click()
  await page.getByLabel('Your note to everyone').fill('You lot made my whole year. Thank you!')
  await button(page, 'Thank everyone').click()
  await expect(page.getByText('Sent to all 3')).toBeVisible({ timeout: 30_000 })
})

test('without the key in their link, no one can see the gifts or thank people as the recipient', async ({ page }) => {
  await openEnvelope(page, `/n/group/${groupId}?for=${recipientKey(pairId)}`)
  await expect(heading(page)).toHaveText(`For ${RECIPIENT}`)
  await skipToEnd(page)
  await expect(page.getByText(`${RECIPIENT} says thank you`)).toBeVisible()
  await expect(button(page, 'Thank everyone')).toHaveCount(0)
})

test('the card can be read without JavaScript', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const noJsPage = await context.newPage()
  try {
    await noJsPage.goto(`${baseURL}/n/group/${groupId}`, { waitUntil: 'domcontentloaded' })
    await expect(noJsPage.getByRole('heading', { name: 'Phase 6 e2e' })).toBeVisible()
    // Playwright's text search skips anything inside <noscript>.
    expect(await noJsPage.locator('noscript').innerText()).toContain('A card from Tunde Bakare')
    expect((await noJsPage.locator('noscript p').last().boundingBox())!.height).toBeGreaterThan(0)
    await expect(button(noJsPage, 'Open it')).toBeHidden()
  } finally {
    await context.close()
  }
})

test('every screen stays readable, on the palest and darkest backgrounds too (U6)', async ({ page }) => {
  // Colour fades would be measured half-way.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openEnvelope(page, recipientUrl(groupId))
  expect(await contrast(page), 'opened').toEqual([])
  await button(page, 'Read the first one').click()
  for (const next of ['Next: Chioma Eze', 'Next: Bola Ade', 'One more thing']) {
    await expect(button(page, next)).toBeVisible()
    expect(await contrast(page), next).toEqual([])
    await button(page, next).click()
  }
  expect(await contrast(page), 'gift').toEqual([])
  await button(page, 'Say something back').click()
  await expect(page.getByRole('region', { name: 'Reactions' })).toBeVisible({ timeout: 30_000 })
  expect(await contrast(page), 'end').toEqual([])
  await openEnvelope(page, recipientUrl(pairId))
  await button(page, /^See all 2$/).click()
  expect(await contrast(page), 'everyone').toEqual([])
})

test('someone signed in reacts, takes it back, and comments', async ({ page, baseURL }) => {
  await signIn(page, baseURL!)
  await openEnvelope(page, `/n/group/${groupId}`)
  await skipToEnd(page)
  const reaction = page.getByRole('region', { name: 'Reactions' }).locator('button[aria-pressed]').first()
  const saved = async () => (await sql`select count(*)::int as n from group_nod_reactions where group_nod_id = ${groupId}`)[0]!.n

  await expect(reaction).toBeEnabled({ timeout: 30_000 })
  // A tap is ignored while the last one is still saving, so wait for the reply.
  await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('_serverFn')), reaction.click()])
  await expect(reaction).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(saved).toBe(1)
  await reaction.click()
  await expect(reaction).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(saved).toBe(0)

  await page.getByLabel('Write a comment').fill('What a lovely card')
  await page.getByRole('button', { name: 'Comment', exact: true }).click()
  await expect(page.getByRole('heading', { name: '1 comment' })).toBeVisible()
  await expect(page.getByRole('paragraph').filter({ hasText: 'What a lovely card' })).toBeVisible()
  const [row] = await sql`select response_body, user_id from group_nod_responses where group_nod_id = ${groupId}`
  expect(row).toMatchObject({ response_body: 'What a lovely card', user_id: organizerId })
})

test('the organizer sees the thank-you, the address and card reactions on the dashboard', async ({ page, baseURL }) => {
  await sql`insert into nod_reactions (nod_id, emoji, guest_key) values (${nodIds.tunde}, '😢', ${'a'.repeat(64)})`
  await signIn(page, baseURL!)

  await page.goto(`/groups/${groupId}`, { waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('thank-you-note')).toContainText('You lot made my whole year. Thank you!')
  await expect(page.getByTestId('thank-you-note')).toContainText(`${RECIPIENT} says thank you`)
  await expect(page.getByTestId('gift-address')).toContainText('12 Test Close, Yaba, Lagos')
  await expect(page.getByRole('link', { name: /See what/ })).toHaveAttribute('href', new RegExp(`${recipientUrl(groupId).replace('?', '\\?')}$`))
  await expect(async () => {
    await button(page, 'Let them change it').click({ timeout: 1_000 })
    await expect(page.getByText('can change it once from their card')).toBeVisible({ timeout: 2_000 })
  }).toPass({ timeout: 45_000 })
  const reactions = page.getByTestId('card-thumb').filter({ hasText: 'From Tunde Bakare' }).getByTestId('card-reactions')
  await expect(reactions.getByLabel('Love it: 1')).toBeVisible()
  await expect(reactions.getByLabel('Made me cry: 1')).toBeVisible()
})
