/**
 * Group card redo Phase 4 — the dashboard as a checklist: exactly one next step
 * per stage, real card thumbnails, one Remind button, the settings sheet (B2
 * recipient contact included), Review & send, and the /groups rows.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Signs in as the shared staging test user, seeds its own
 * cards and deletes them afterwards. Sends no email: nobody seeded has an email
 * address, and the card that gets sent has no recipient contact.
 */
import { test, expect, type Locator, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = 'ify950@gmail.com'
const ORGANIZER_PASSWORD = 'password'
const RUN = randomBytes(3).toString('hex')

type Guest = { name: string; signed?: boolean; approved?: boolean; opened?: boolean }
type Seed = { label: string; status?: 'draft' | 'published'; organizerSigned?: boolean; guests?: Guest[]; voice?: boolean; coverDesignId?: string }

const seeded: Record<string, { id: string; recipient: string }> = {}
let organizerId = ''
let organizerName = ''
let bg: { id: string; color_hex: string } | undefined

async function seedGroup({ label, status = 'draft', organizerSigned = false, guests = [], voice = false, coverDesignId }: Seed) {
  const id = randomUUID()
  const recipient = `${label} P4${RUN}`
  const deadline = new Date(Date.now() + 6 * 86_400_000 - 3_600_000)
  await sql`insert into group_nods (id, organizer_id, title, invite_code, status, is_open, submission_deadline, cover_design_id)
            values (${id}, ${organizerId}, ${`Phase 4 ${label}`}, ${`e2e${RUN}${label.toLowerCase()}`}, ${status}, true, ${deadline},
                    ${coverDesignId ?? null})`
  await sql`insert into nod_recipients (group_nod_id, recipient_name) values (${id}, ${recipient})`

  const people = [{ name: organizerName, signed: organizerSigned, approved: true, opened: false, organizer: true }, ...guests]
  for (const [order, p] of people.entries()) {
    let nodId: string | null = null
    if (p.signed) {
      nodId = randomUUID()
      const isOrg = 'organizer' in p
      const cust = isOrg && bg ? JSON.stringify({ backgroundId: bg.id }) : '{}'
      await sql`insert into nods (id, sender_id, group_nod_id, nod_type, message_body, customization, status, audio_url, audio_duration_secs)
                values (${nodId}, ${isOrg ? organizerId : null}, ${id}, 'group', ${`A card from ${p.name}`}, ${cust}::jsonb, 'published',
                        ${isOrg && voice ? 'https://example.com/voice.webm' : null}, ${isOrg && voice ? 24 : null})`
    }
    await sql`insert into group_nod_contributors (group_nod_id, user_id, contributor_name, nod_id, is_approved, opened_at, invite_channel, display_order)
              values (${id}, ${'organizer' in p ? organizerId : null}, ${p.name}, ${nodId}, ${p.approved ?? true},
                      ${p.opened ? new Date() : null}, ${'organizer' in p ? null : 'link'}, ${order})`
  }
  seeded[label] = { id, recipient }
}

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  expect(new URL(databaseUrl).hostname, 'must run against staging or the local CI database').toMatch(TEST_DB_HOSTS)
  const [organizer] = await sql`select id, name from users where email = ${ORGANIZER_EMAIL}`
  expect(organizer, 'staging test user missing').toBeTruthy()
  organizerId = organizer!.id
  organizerName = organizer!.name ?? 'Organizer'
  ;[bg] = (await sql`select id, color_hex from design_assets
                     where color_hex ~ '^#[0-9a-fA-F]{6}$' and file_url is null and is_active limit 1`) as typeof bg[]

  const [grid] = await sql`select id from design_assets where name = 'Cover: Grid'`
  await seedGroup({ label: 'Fresh', coverDesignId: grid!.id })
  await seedGroup({
    label: 'Invited',
    guests: [{ name: 'Bola Waiting', opened: true }, { name: 'Kemi Pending', signed: true, approved: false }],
  })
  await seedGroup({ label: 'Early', organizerSigned: true })
  await seedGroup({ label: 'Ready', organizerSigned: true, voice: true, guests: [{ name: 'Tayo Notyet' }] })
  await seedGroup({ label: 'Sent', status: 'published', organizerSigned: true })
  await seedGroup({ label: 'Send', organizerSigned: true, guests: [{ name: 'Femi Late' }] })
})

test.afterAll(async () => {
  const ids = Object.values(seeded).map((g) => g.id)
  if (!ids.length) return
  await sql`delete from group_nod_contributors where group_nod_id = any(${ids})`
  await sql`delete from nods where group_nod_id = any(${ids})`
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

/** Click until the hydrated handler makes `shown` appear (early clicks are no-ops). */
async function clickUntil(target: Locator, shown: Locator) {
  await expect
    .poll(
      async () => {
        if (!(await shown.isVisible())) await target.click().catch(() => {})
        return shown.isVisible()
      },
      { timeout: 30_000, intervals: [1_500] },
    )
    .toBe(true)
}

async function openDashboard(page: Page, label: string) {
  const url = `/groups/${seeded[label]!.id}`
  // The dev server can abort a navigation while the previous page hydrates; retry once.
  await page.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => page.goto(url, { waitUntil: 'domcontentloaded' }))
  await expect(page.getByRole('heading', { level: 1, name: `${seeded[label]!.recipient}’s card` })).toBeVisible({ timeout: 30_000 })
}

const nextSteps = (page: Page) => page.locator('[data-state="next"]')

test('exactly one next step for each stage of a card', async ({ page }) => {
  const expected: [string, string | null][] = [
    ['Fresh', 'invite'],
    ['Invited', 'sign'],
    ['Early', 'invite'],
    ['Ready', 'send'],
    ['Sent', null],
  ]
  for (const [label, step] of expected) {
    await openDashboard(page, label)
    if (step) {
      await expect(nextSteps(page)).toHaveCount(1)
      await expect(page.getByTestId(`step-${step}`)).toHaveAttribute('data-state', 'next')
      await expect(page.getByTestId(`step-${step}`)).toHaveAttribute('aria-current', 'step')
    } else {
      await expect(page.getByTestId('step-send')).toHaveAttribute('data-state', 'done')
      await expect(nextSteps(page)).toHaveCount(0)
    }
  }
})

test('cards show as thumbnails with style and voice; the +N tile opens the people list', async ({ page }) => {
  await openDashboard(page, 'Ready')
  await expect(page.getByText('1 of 2 signed')).toBeVisible()
  await expect(page.getByText('6 days left')).toBeVisible()

  const thumb = page.getByTestId('card-thumb').first()
  await expect(thumb).toContainText(`A card from ${organizerName}`)
  await expect(thumb).toContainText('Voice note · 0:24')
  if (bg) {
    const color = await thumb.evaluate((el) => getComputedStyle(el).backgroundColor)
    const hex = bg.color_hex.toLowerCase()
    const rgb = `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`
    expect(color).toBe(rgb)
  }

  const tile = page.getByRole('button', { name: /1 still to sign/ })
  await expect(tile).toContainText('+1')
  await expect(tile).toContainText('1 invited')
  const people = page.getByRole('heading', { name: /People on the card/ })
  await clickUntil(tile, people)
  await expect(page.getByTestId('settings-person')).toHaveCount(2)
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Remind Tayo' })).toBeVisible()
  // The dashboard behind the sheet is out of reach while it's open.
  await expect(page.locator('main')).toHaveAttribute('inert', '')
})

test('organizer can preview the cover and approved cards before sending', async ({ page }) => {
  await openDashboard(page, 'Early')
  const dialog = page.getByRole('dialog')
  await clickUntil(page.getByRole('button', { name: 'Preview' }), dialog)

  await expect(dialog.getByRole('heading', { name: /Preview .*’s card/ })).toBeVisible()
  await expect(dialog.getByText('Draft preview')).toBeVisible()
  await expect(dialog.getByTestId('group-cover')).toBeVisible()
  await expect(dialog.getByTestId('preview-card')).toContainText(`A card from ${organizerName}`)
  await expect(dialog).toContainText('Only approved signed cards are included.')

  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('a card waiting for approval can be approved from its thumbnail', async ({ page }) => {
  await openDashboard(page, 'Invited')
  await expect(page.getByText('1 card needs your ok')).toBeVisible()
  const approve = page.getByTestId('card-thumb').getByRole('button', { name: 'Approve' })
  await expect
    .poll(
      async () => {
        if (await approve.isVisible()) await approve.click().catch(() => {})
        const [row] = await sql`select is_approved from group_nod_contributors
                                where group_nod_id = ${seeded.Invited!.id} and contributor_name = 'Kemi Pending'`
        return row!.is_approved
      },
      { timeout: 30_000, intervals: [2_000] },
    )
    .toBe(true)
  await expect(page.getByText('Needs your ok')).toHaveCount(0)
  // One Remind button for everyone still to sign (Bola).
  await expect(page.getByRole('button', { name: 'Remind Bola' })).toBeVisible()
})

test('settings sheet saves the recipient contact, who can sign and the deadline', async ({ page }) => {
  const { id, recipient } = seeded.Fresh!
  await openDashboard(page, 'Fresh')
  const title = page.getByRole('heading', { name: 'Card settings' })
  await clickUntil(page.getByRole('button', { name: 'Card settings' }), title)
  // The cover the server resolved is the one the card was given.
  await expect(page.getByRole('dialog').getByTestId('group-cover')).toHaveAttribute('data-cover-pattern', 'grid')

  // B2: where the card goes, editable after create.
  await page.getByLabel('Recipient email').fill(`ada.p4.${RUN}@example.com`)
  await page.getByLabel('Recipient WhatsApp number').fill('+234 803 555 0100')
  await page.getByRole('button', { name: 'Save contact' }).click()
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 20_000 })
  const [r] = await sql`select email from nod_recipients where group_nod_id = ${id}`
  expect(r!.email).toBe(`ada.p4.${RUN}@example.com`)
  await expect(page.getByRole('dialog').getByRole('heading', { name: `Send to ${recipient}` })).toBeVisible()

  await page.getByRole('switch', { name: 'Anyone with the link can sign' }).click()
  await expect.poll(async () => (await sql`select is_open from group_nods where id = ${id}`)[0]!.is_open, { timeout: 20_000 }).toBe(false)

  await page.getByLabel('Sign by').fill('2030-01-15')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect
    .poll(async () => {
      const [g] = await sql`select submission_deadline::date::text as d from group_nods where id = ${id}`
      return g!.d
    }, { timeout: 20_000 })
    .toBe('2030-01-15')

  // Every old dashboard control is still here.
  await expect(page.getByRole('switch', { name: 'Automatic reminders' })).toBeVisible()
  await expect(page.getByRole('link', { name: /Add a gift/ })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change cover' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete this card' })).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(title).toHaveCount(0)
})

test('/groups shows who each card is for, progress and time left', async ({ page }) => {
  await page.goto('/groups', { waitUntil: 'domcontentloaded' })
  const ready = page.getByRole('link', { name: new RegExp(`${seeded.Ready!.recipient}’s card`) })
  await expect(ready).toBeVisible({ timeout: 30_000 })
  await expect(ready).toContainText('1 of 2 signed')
  await expect(ready).toContainText('6 days left')
  await expect(page.getByRole('link', { name: new RegExp(`${seeded.Sent!.recipient}’s card`) })).toContainText('Sent')
})

test('Review & send names who has not signed, needs a contact or the link, then sends', async ({ page }) => {
  const { id, recipient } = seeded.Send!
  await openDashboard(page, 'Send')
  const dialog = page.getByRole('dialog')
  await clickUntil(page.getByRole('banner').getByRole('button', { name: 'Review & send' }), dialog)
  await expect(dialog).toContainText(`Send to ${recipient}?`)
  await expect(dialog).toContainText('1 card')
  await expect(dialog).toContainText('Femi hasn’t signed yet')

  // No contact on file (B2): sending needs one, or the organizer shares the link.
  const send = dialog.getByRole('button', { name: `Send to ${recipient} now` })
  await expect(send).toBeDisabled()
  await dialog.getByLabel('I’ll share the link myself').check()
  await send.click()
  await expect(dialog.getByTestId('reveal-link')).toHaveText(new RegExp(`/n/group/${id}$`), { timeout: 30_000 })
  expect((await sql`select status from group_nods where id = ${id}`)[0]!.status).toBe('published')
})
