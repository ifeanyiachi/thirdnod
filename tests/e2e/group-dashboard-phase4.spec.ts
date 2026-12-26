/**
 * Group card redo Phase 4 — the dashboard as a checklist: exactly one next step
 * per stage, real card thumbnails, one Remind button, the settings panel (B2
 * recipient contact included), Review & send, and the /groups rows.
 *
 * Writes to the database: run only against STAGING (a dev server started with a
 * staging DATABASE_URL). Signs in as the shared staging test user, seeds its own
 * cards and deletes them afterwards. Sends no email: nobody seeded has an email
 * address, and the card that gets sent has no recipient contact.
 */
import { test, expect, type Locator, type Page } from '@playwright/test'
import { neon, TEST_DB_HOSTS } from './db'
import { apiSignIn } from './sign-in'
import { randomBytes, randomUUID } from 'node:crypto'

const databaseUrl = process.env.DATABASE_URL ?? ''
const sql = neon(databaseUrl)

const ORGANIZER_EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const ORGANIZER_PASSWORD = process.env.E2E_PASSWORD ?? 'password'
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
  await seedGroup({ label: 'People', guests: [{ name: 'Uche Pending', signed: true, approved: false }, { name: 'Ngozi Waiting' }] })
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
  await apiSignIn(page, baseURL!, { email: ORGANIZER_EMAIL, password: ORGANIZER_PASSWORD })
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

test('cards show as thumbnails with style and voice; the +N tile opens the people page', async ({ page }) => {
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
  const people = page.getByRole('heading', { level: 1, name: /^2 people on/ })
  await clickUntil(tile, people)
  await expect(page).toHaveURL(new RegExp(`/groups/${seeded.Ready!.id}/people$`))
  await expect(page.getByTestId('nod-person')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Remind Tayo' })).toBeVisible()
})

test('organizer can preview the envelope before sending, and nothing they do in it is saved', async ({ page }) => {
  await openDashboard(page, 'Early')
  const dialog = page.getByRole('dialog')
  await clickUntil(page.getByRole('button', { name: 'Preview' }), dialog)

  await expect(dialog.getByRole('heading', { name: /^What .* will open$/ })).toBeVisible({ timeout: 30_000 })
  await expect(dialog).toContainText('Approved cards only. Nothing is saved.')
  const writes: string[] = []
  page.on('request', (r) => r.method() === 'POST' && writes.push(r.url()))
  await dialog.getByRole('button', { name: 'Open it' }).click()
  await dialog.getByRole('button', { name: /^Read (it|the first one)$/ }).click()
  await expect(dialog.getByText(`A card from ${organizerName}`)).toBeVisible()
  await dialog.getByRole('button', { name: 'Love it' }).click()
  const end = dialog.getByRole('heading', { name: 'Say something back' })
  for (let i = 0; i < 6 && !(await end.isVisible()); i++) {
    await dialog.getByRole('button', { name: /^(Next: .*|One more thing|Say something back)$/ }).click()
  }
  await expect(end).toBeVisible()
  await expect(dialog.getByRole('button', { name: /^(Thank everyone|Send thanks)$/ })).toBeDisabled()
  await expect(dialog.getByRole('region', { name: 'Reactions' })).toHaveCount(0)
  expect(writes).toEqual([])
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('thirdnod:group-read')))).toEqual([])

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

test('settings save as they change, and the dashboard shows them on the way back', async ({ page }) => {
  const { id } = seeded.Fresh!
  await openDashboard(page, 'Fresh')
  await clickUntil(page.getByRole('button', { name: 'Settings' }), page.getByRole('dialog', { name: 'Settings' }))
  // Only the options: people have their own page.
  await expect(page.getByRole('button', { name: /^Sign by/ })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('dialog').getByText(organizerName)).toHaveCount(0)
  const field = async (column: string) => (await sql.query(`select ${column} as v from group_nods where id = $1`, [id]))[0]!.v

  // B2: where the nod goes, editable after create. A half-typed address isn't saved.
  await clickUntil(page.getByRole('button', { name: /^Send to/ }), page.getByLabel('Email', { exact: true }))
  await page.getByLabel('Email', { exact: true }).fill('ada.p4')
  await expect(page.getByText('Saves once it’s a full email address.')).toBeVisible()
  await page.getByLabel('Email', { exact: true }).fill(`ada.p4.${RUN}@example.com`)
  await page.getByLabel('WhatsApp number', { exact: true }).fill('+234 803 555 0100')
  await expect
    .poll(
      // The number is stored encrypted; it's read back on the page below.
      async () => (await sql`select email, phone_number is not null as has_phone from nod_recipients where group_nod_id = ${id}`)[0],
      { timeout: 20_000 },
    )
    .toEqual({ email: `ada.p4.${RUN}@example.com`, has_phone: true })
  await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 20_000 })

  await page.getByRole('button', { name: /^Who can sign/ }).click()
  await page.getByRole('switch', { name: 'Anyone with the link can sign' }).click()
  await expect.poll(() => field('is_open'), { timeout: 20_000 }).toBe(false)
  await expect(page.getByRole('button', { name: /^Who can sign/ })).toContainText('You approve each card')

  await page.getByRole('button', { name: /^Reminders/ }).click()
  await page.getByRole('switch', { name: 'Automatic reminders' }).click()
  await expect.poll(() => field('auto_nudge_enabled'), { timeout: 20_000 }).toBe(false)

  // A past date is refused; the whole last day counts.
  await page.getByRole('button', { name: /^Sign by/ }).click()
  await page.getByLabel('Last day to sign').fill('2020-01-15')
  await expect(page.getByText('Pick today or a later date.')).toBeVisible()
  await page.getByLabel('Last day to sign').fill('2030-01-15')
  await expect
    .poll(() => field(`to_char(submission_deadline, 'YYYY-MM-DD HH24:MI')`), { timeout: 20_000 })
    .toBe('2030-01-15 23:59')

  // The design the server resolved is the one the nod was given; a new one saves.
  await page.getByRole('button', { name: /^Design/ }).click()
  await expect(page.getByTestId('group-cover')).toHaveAttribute('data-cover-pattern', 'grid')
  await page.getByRole('button', { name: 'Waves' }).click()
  await expect(page.getByTestId('group-cover')).toHaveAttribute('data-cover-pattern', 'waves')
  const [waves] = await sql`select id from design_assets where name = 'Cover: Waves'`
  await expect.poll(() => field('cover_design_id'), { timeout: 20_000 }).toBe(waves!.id)

  // Closing straight after typing still saves, and the dashboard isn't stale.
  await page.getByRole('button', { name: /^Send to/ }).click()
  await page.getByLabel('Email', { exact: true }).fill(`ada2.p4.${RUN}@example.com`)
  await page.getByRole('button', { name: 'Close settings' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 20_000 })
  expect((await sql`select email from nod_recipients where group_nod_id = ${id}`)[0]!.email).toBe(`ada2.p4.${RUN}@example.com`)
  await clickUntil(page.getByRole('button', { name: 'Settings' }), page.getByRole('button', { name: /^Sign by/ }))
  await expect(page.getByRole('button', { name: /^Sign by/ })).toContainText('Tuesday 15 January')
  await expect(page.getByRole('button', { name: /^Send to/ })).toContainText(`ada2.p4.${RUN}@example.com`)
  const phone = page.getByLabel('WhatsApp number', { exact: true })
  await clickUntil(page.getByRole('button', { name: /^Send to/ }), phone)
  await expect(phone).toHaveValue('+234 803 555 0100')
})

test('people: invite, reorder, approve and remove; deleting asks first', async ({ page }) => {
  const { id } = seeded.People!
  await page.goto(`/groups/${id}/people`, { waitUntil: 'domcontentloaded' })
  const names = async () =>
    (await sql`select contributor_name as n from group_nod_contributors where group_nod_id = ${id} order by display_order`).map((r) => r.n)

  await clickUntil(page.getByRole('button', { name: 'Invite', exact: true }), page.getByRole('alert'))
  await page.getByLabel('Name', { exact: true }).fill('Zainab New')
  await page.getByLabel('Email or WhatsApp number').fill('+234 803 555 0111')
  await page.getByRole('button', { name: 'Invite', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Open WhatsApp for Zainab New' })).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('nod-person')).toHaveCount(4)

  await page.getByRole('button', { name: 'Move Zainab New up' }).click()
  await expect.poll(names, { timeout: 20_000 }).toEqual([organizerName, 'Uche Pending', 'Zainab New', 'Ngozi Waiting'])

  await page.getByRole('button', { name: 'Approve' }).click()
  await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Remove Ngozi Waiting' }).click()
  await page.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByTestId('nod-person')).toHaveCount(3)
  expect(await names()).toEqual([organizerName, 'Uche Pending', 'Zainab New'])
  const [uche] = await sql`select is_approved from group_nod_contributors where group_nod_id = ${id} and contributor_name = 'Uche Pending'`
  expect(uche!.is_approved).toBe(true)

  await page.getByRole('link', { name: `${seeded.People!.recipient}’s nod` }).click()
  await clickUntil(page.getByRole('button', { name: 'Settings' }), page.getByRole('button', { name: 'Delete this nod' }))
  await page.getByRole('button', { name: 'Delete this nod' }).click()
  await page.getByRole('button', { name: 'Delete the nod' }).click()
  await expect(page).toHaveURL(/\/groups$/, { timeout: 30_000 })
  expect((await sql`select status from group_nods where id = ${id}`)[0]!.status).toBe('deleted')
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
  await expect(dialog.getByTestId('reveal-link')).toHaveText(new RegExp(`/n/group/${id}\\?for=[\\w-]{24}$`), { timeout: 30_000 })
  expect((await sql`select status from group_nods where id = ${id}`)[0]!.status).toBe('published')
})
