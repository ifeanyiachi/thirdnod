/**
 * Nobody can run up the email or AI bill, use our domain for spam, or keep using an account
 * that was suspended or signed out. Runs its own server against a stand-in mail server and AI.
 */
import { createHash } from 'node:crypto'
import type { ChildProcess } from 'node:child_process'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test, type APIRequestContext, type Page } from '@playwright/test'
import { eq } from 'drizzle-orm'
import { encrypt } from '../../../src/lib/crypto'
import { aiAgentSettings, aiAgentUsage } from '../../../src/lib/db/schema/ai-agent'
import { contacts } from '../../../src/lib/db/schema/contacts'
import { groupNodContributors, groupNods } from '../../../src/lib/db/schema/group-nods'
import { nodRecipients, nods } from '../../../src/lib/db/schema/nods'
import { orders } from '../../../src/lib/db/schema/orders'
import { platformSettings } from '../../../src/lib/db/schema/platform'
import { sessions, users } from '../../../src/lib/db/schema/users'
import { userBankDetails } from '../../../src/lib/db/schema/wishlist'
import { callServerFn, canRun, createPerson, db, randomIp, requestHeaders, uuid, type Person } from './call'
import { startServer, waitUntilUp } from './server'
import { startAiServer, startMailServer } from './stand-ins'

test.skip(!canRun, 'needs the local CI database (db.localtest.me)')
// They share the mail and AI settings.
test.describe.configure({ mode: 'default' })

const PORT = 3193
const AI_PORT = 3195
const origin = `http://localhost:${PORT}`
const DAY = 24 * 60 * 60_000

let mail: Awaited<ReturnType<typeof startMailServer>>
let ai: Awaited<ReturnType<typeof startAiServer>>
let server: ChildProcess
let api: APIRequestContext

test.beforeAll(async ({ playwright }) => {
  mail = await startMailServer()
  ai = await startAiServer(AI_PORT)
  const smtp = { host: '127.0.0.1', port: mail.port, username: 'u', passwordEncrypted: encrypt('p'), fromEmail: 'hello@thirdnod.example', fromName: 'Thirdnod', encryption: 'none' }
  await db.insert(platformSettings).values({ key: 'smtp_config', value: smtp }).onConflictDoUpdate({ target: platformSettings.key, set: { value: smtp } })
  const settings = { openrouterApiKey: 'sk-stand-in', modelSlotA: 'stand-in', activeModelSlot: 'a', visibility: { nodCreation: { enabled: true, requireAuth: false } } }
  await db.insert(aiAgentSettings).values(settings).onConflictDoUpdate({ target: aiAgentSettings.id, set: settings })
  server = startServer(PORT, { NODE_ENV: 'test', OPENROUTER_BASE_URL: `http://127.0.0.1:${AI_PORT}/v1` })
  api = await playwright.request.newContext({ baseURL: origin })
  await waitUntilUp(api)
})

test.beforeEach(() => {
  mail.inbox.length = 0
  ai.state.requests.length = 0
  ai.state.failWith = null
})

test.afterAll(async () => {
  await db.delete(platformSettings).where(eq(platformSettings.key, 'smtp_config'))
  await db.delete(aiAgentSettings).where(eq(aiAgentSettings.id, 'default'))
  await api?.dispose()
  server?.kill()
  mail?.close()
  ai?.close()
})

const call = (who: Person | null, file: string, name: string, options: Parameters<typeof callServerFn>[4] = {}) =>
  callServerFn(api, who, file, name, { ...options, origin })

/** Past the lower limits of an account's first day. */
async function createRegular(label: string) {
  const person = await createPerson(label)
  await db.update(users).set({ createdAt: new Date(Date.now() - 3 * DAY) }).where(eq(users.id, person.id))
  return person
}

const address = () => `to.${uuid().slice(0, 8)}@inbox.example`
/** Mail this test caused: specs running alongside use the same mail settings. */
const mailTo = (addresses: string[]) => mail.inbox.filter((m) => addresses.includes(m.to.toLowerCase()))

const sendNod = (who: Person, email: string, recipientName = 'Ada') =>
  call(who, 'nods.functions.ts', 'saveNod', {
    data: {
      messageBody: 'Thank you for everything',
      summary: '',
      customization: {},
      publish: true,
      recipient: {
        recipientName, email, phoneNumber: '', isWhatsApp: false, instagramHandle: '', twitterHandle: '', facebookProfile: '',
        sendPhysicalCopy: false, physicalType: null, deliveryAddress: { address: '', state: '', country: '' },
      },
    },
  })

async function createGroup(organizer: Person, recipientName = 'Ngozi') {
  const [group] = await db
    .insert(groupNods)
    .values({ organizerId: organizer.id, title: 'Farewell', inviteCode: `abu${uuid().slice(0, 9)}`, status: 'draft', isOpen: true, giftMode: 'none' })
    .returning({ id: groupNods.id, inviteCode: groupNods.inviteCode })
  await db.insert(nodRecipients).values({ groupNodId: group!.id, recipientName })
  return group!
}

const people = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `Guest ${i}`, contact: address() }))

test.describe('group links', () => {
  const SHORT = /^[0-9a-z]{10}$/
  const codeOf = (url: string) => url.split('/').at(-1)!
  const as = (who: Person | null, file: string, name: string, data: unknown, method: 'GET' | 'POST' = 'POST', ip?: string) =>
    call(who, file, name, { data, method, ...(ip ? { ip } : {}) })
  const openCard = (data: unknown, ip?: string) => as(null, 'group-publish.functions.ts', 'getPublishedGroupNod', data, 'GET', ip)

  /** A sent card with a gift, and its two short codes. */
  async function sentCard(organizer: Person, signer: Person) {
    const group = await createGroup(organizer)
    await db.update(groupNods).set({ giftMode: 'individual' }).where(eq(groupNods.id, group.id))
    for (const who of [organizer, signer]) {
      const [nod] = await db.insert(nods).values({ senderId: who.id, groupNodId: group.id, messageBody: 'Bye', status: 'published' }).returning({ id: nods.id })
      await db.insert(groupNodContributors).values({ groupNodId: group.id, userId: who.id, contributorName: who.name, nodId: nod!.id, isApproved: true, ownGiftNote: 'A wool scarf' })
    }
    const sent = await as(organizer, 'group-publish.functions.ts', 'sendGroupCard', { groupId: group.id, when: 'now', delivery: 'link' })
    expect(sent.error).toBeNull()
    const [row] = await db.select().from(groupNods).where(eq(groupNods.id, group.id))
    expect(sent.result.revealUrl).toMatch(new RegExp(`/g/${row!.recipientCode}$`))
    expect(row!.publicCode).toMatch(SHORT)
    expect(row!.recipientCode).toMatch(SHORT)
    return { id: group.id, publicCode: row!.publicCode!, recipientCode: row!.recipientCode! }
  }

  test('each code opens only its own side of its own card', async () => {
    const [organizer, signer] = await Promise.all([createRegular('organizer'), createPerson('signer')])
    const card = await sentCard(organizer, signer)

    const recipient = await openCard({ recipientCode: card.recipientCode })
    expect(recipient.result).toMatchObject({ id: card.id, isRecipient: true })
    expect(recipient.raw).toContain('A wool scarf')
    for (const link of [{ publicCode: card.publicCode }, { groupId: card.id }, { groupId: card.id, recipientKey: card.recipientCode }, { groupId: card.id, recipientKey: card.publicCode }]) {
      const seen = await openCard(link)
      expect(seen.result).toMatchObject({ id: card.id, isRecipient: false, gifts: [] })
      expect(seen.raw).not.toContain('A wool scarf')
      if (!('recipientKey' in link)) expect(seen.raw).not.toContain(card.recipientCode)
    }
    expect((await openCard({ recipientCode: card.publicCode })).result ?? null).toBeNull()
    expect((await openCard({ publicCode: card.recipientCode })).result ?? null).toBeNull()

    // A signer sees the card's page too, but never the recipient's code.
    const signerView = await as(signer, 'group-nods.functions.ts', 'getGroupNod', card.id, 'GET')
    expect(signerView.error).toBeNull()
    expect(signerView.raw).not.toContain(card.recipientCode)
    expect((await as(organizer, 'group-nods.functions.ts', 'getGroupNod', card.id, 'GET')).raw).toContain(card.recipientCode)

    const other = await sentCard(organizer, signer)
    for (const key of [other.recipientCode, card.publicCode]) {
      const thanks = await as(null, 'group-reveal.functions.ts', 'thankEveryone', { groupId: card.id, recipientKey: key, note: 'Not me' })
      expect(thanks.error).toBe('Card not found')
    }
    expect((await as(null, 'group-reveal.functions.ts', 'thankEveryone', { groupId: card.id, recipientKey: card.recipientCode, note: 'Thank you' })).error).toBeNull()
  })

  test('an invited person’s code opens their seat, and nobody else’s', async () => {
    const organizer = await createRegular('organizer')
    const group = await createGroup(organizer)
    const { result } = await as(organizer, 'group-nods.functions.ts', 'inviteContributors', {
      groupId: group.id,
      people: [{ name: 'Bola', contact: '+2348000000001' }, { name: 'Kemi', contact: '+2348000000002' }],
    })
    const [bola, kemi] = result.invited.map((p: { inviteUrl: string }) => codeOf(p.inviteUrl))
    expect(bola).toMatch(SHORT)
    const open = (inviteCode: string) => as(null, 'group-contributions.functions.ts', 'getGroupNodByInviteForContribute', { inviteCode }, 'GET')
    const sign = (inviteCode: string, messageBody: string, replaceExisting?: boolean) =>
      as(null, 'group-contributions.functions.ts', 'contributeToGroupNodViaInvite', { inviteCode, contributorName: 'Bola', messageBody, customization: {}, replaceExisting })

    expect((await sign(bola, 'From Bola')).error).toBeNull()
    expect((await open(bola)).result).toMatchObject({ group: { inviteCode: group.inviteCode }, existingCard: { messageBody: 'From Bola' } })
    expect((await sign(bola, 'Edited', true)).error).toBeNull()
    for (const code of [kemi, group.inviteCode]) {
      const seen = await open(code)
      expect(seen.result.existingCard).toBeNull()
      expect(seen.raw).not.toContain(bola)
      expect((await sign(code, 'Mine now', true)).ok).toBe(false)
    }
    expect((await db.select().from(groupNodContributors).where(eq(groupNodContributors.groupNodId, group.id))).filter((c) => c.nodId)).toHaveLength(1)
  })

  test("codes can't be found by trying them, on any way in", async () => {
    const [organizer, signer] = await Promise.all([createRegular('organizer'), createPerson('signer')])
    const card = await sentCard(organizer, signer)
    const ip = randomIp()
    const guess = () => uuid().replaceAll('-', '').slice(0, 10)
    const tries = []
    for (let i = 0; i < 10; i++) {
      tries.push(await openCard({ recipientCode: guess() }, ip))
      tries.push(await as(null, 'group-nods.functions.ts', 'getGroupNodByInvite', guess(), 'GET', ip))
      tries.push(await as(null, 'group-reveal.functions.ts', 'requestAddressChange', { groupId: card.id, recipientKey: guess() }, 'POST', ip))
    }
    expect(tries.filter((r) => r.error?.includes('Too many tries'))).toHaveLength(0)
    for (const res of [
      await openCard({ recipientCode: card.recipientCode }, ip),
      await openCard({ publicCode: card.publicCode }, ip),
      await as(null, 'group-reveal.functions.ts', 'saveGiftAddress', { groupId: card.id, recipientKey: card.recipientCode, address: '1 Thief Road' }, 'POST', ip),
    ]) expect(res.error).toContain('Too many tries')
    expect((await openCard({ recipientCode: card.recipientCode })).error).toBeNull()
  })

  test('a saved delivery address only changes when the organizer allows it, once', async () => {
    const [organizer, signer] = await Promise.all([createRegular('organizer'), createPerson('signer')])
    const card = await sentCard(organizer, signer)
    const save = (address: string) => as(null, 'group-reveal.functions.ts', 'saveGiftAddress', { groupId: card.id, recipientKey: card.recipientCode, address })
    const ask = () => as(null, 'group-reveal.functions.ts', 'requestAddressChange', { groupId: card.id, recipientKey: card.recipientCode })
    const allow = (who: Person | null) => as(who, 'group-reveal.functions.ts', 'allowAddressChange', card.id)
    const saved = async () => (await db.select().from(nodRecipients).where(eq(nodRecipients.groupNodId, card.id)))[0]!.deliveryAddress as { address: string } | null

    expect((await allow(organizer)).error).toBe('There is no address to change')
    // Two people with the link at the same moment: one wins.
    const first = await Promise.all([save('1 First Street'), save('2 Second Street')])
    expect(first.filter((r) => r.ok)).toHaveLength(1)
    const original = (await saved())!.address
    expect((await save('9 Thief Road')).error).toContain('Ask the organizer')
    expect((await save(original)).error).toBeNull()

    const asked = () => mailTo([organizer.email]).filter((m) => m.subject.includes('asked to change'))
    expect((await ask()).result).toEqual({ allowed: false })
    expect(asked()).toHaveLength(1)
    for (let i = 0; i < 2; i++) await ask()
    expect((await ask()).error).toContain('Too many requests')
    expect(asked()).toHaveLength(3)
    expect((await saved())!.address).toBe(original)

    for (const who of [null, signer]) expect((await allow(who)).ok).toBe(false)
    expect((await save('9 Thief Road')).ok).toBe(false)
    expect((await allow(organizer)).error).toBeNull()
    expect((await save('3 New Street')).error).toBeNull()
    expect((await save('9 Thief Road')).ok).toBe(false)
    expect((await saved())!.address).toBe('3 New Street')
  })
})

test.describe('email', () => {
  test('a new account can email 10 nods a day; the rest are saved and the sender is told', async () => {
    const sender = await createPerson('newcomer')
    const results = []
    const to = Array.from({ length: 12 }, address)
    for (const email of to) results.push(await sendNod(sender, email))
    expect(results.every((r) => r.ok && r.result.status === 'published')).toBe(true)
    expect(results.map((r) => r.result.emailed)).toEqual([...Array(10).fill(true), false, false])
    expect(mailTo(to)).toHaveLength(10)
  })

  test('one person can email the same address 3 times a day, however it is written', async () => {
    const sender = await createRegular('regular')
    const to = address()
    const emailed = []
    for (const email of [to, to.toUpperCase(), to, to, ` ${to}`]) emailed.push((await sendNod(sender, email)).result.emailed)
    expect(emailed).toEqual([true, true, true, false, false])
    expect(mailTo([to])).toHaveLength(3)
  })

  test('one person can email 100 group invites a day; the rest are still added', async () => {
    const organizer = await createRegular('organizer')
    const invited = []
    for (const count of [50, 50, 5]) {
      const group = await createGroup(organizer)
      const res = await call(organizer, 'group-nods.functions.ts', 'inviteContributors', { data: { groupId: group.id, people: people(count) } })
      expect(res.error).toBeNull()
      invited.push(...res.result.invited)
    }
    expect(invited).toHaveLength(105)
    expect(invited.filter((p: { emailSent: boolean }) => p.emailSent)).toHaveLength(100)
    expect(mailTo(invited.map((p: { contact: string }) => p.contact))).toHaveLength(100)
  })

  test("an invite the mail server refused isn't reported as sent", async () => {
    const organizer = await createRegular('organizer')
    const group = await createGroup(organizer)
    const res = await call(organizer, 'group-nods.functions.ts', 'inviteContributors', {
      data: { groupId: group.id, people: [{ name: 'Bad', contact: `refused.${uuid().slice(0, 6)}@inbox.example` }] },
    })
    expect(res.result.invited[0].emailSent).toBe(false)
  })

  test('sending a group card over the limit works, and says the email did not go', async () => {
    const organizer = await createPerson('organizer')
    const to = address()
    expect((await sendNod(organizer, to)).result.emailed).toBe(true)
    const group = await createGroup(organizer)
    const [nod] = await db.insert(nods).values({ senderId: organizer.id, groupNodId: group.id, messageBody: 'Bye', status: 'published' }).returning({ id: nods.id })
    await db.insert(groupNodContributors).values({ groupNodId: group.id, userId: organizer.id, contributorName: organizer.name, nodId: nod!.id, isApproved: true })
    const res = await call(organizer, 'group-publish.functions.ts', 'sendGroupCard', { data: { groupId: group.id, when: 'now', delivery: 'email', recipientEmail: to } })
    expect(res.error).toBeNull()
    expect(res.result.status).toBe('sent')
    expect(res.result.emailed).toBe(false)
    expect(mailTo([to])).toHaveLength(1)
  })

  test("names can't put a link in an email", async () => {
    const sender = await createRegular('phisher')
    await db.update(users).set({ name: 'Payroll: https://evil.example/pay or www.evil.example', displayName: null }).where(eq(users.id, sender.id))
    const to = [address(), address()]
    await sendNod(sender, to[0]!, 'you at evil.example/login')
    const group = await createGroup(sender, 'evil.example')
    await call(sender, 'group-nods.functions.ts', 'inviteContributors', { data: { groupId: group.id, people: [{ name: 'evil.example', contact: to[1] }] } })
    expect(mailTo(to)).toHaveLength(2)
    for (const { subject, body } of mailTo(to)) {
      expect(subject).not.toMatch(/evil\.example/)
      expect(body).not.toMatch(/evil\.example/)
    }
  })
})

test.describe('accounts', () => {
  const PASSWORD = 'First-Password-1'
  const NEW_PASSWORD = 'Second-Password-2'

  /** Someone who signed up with a password, and their signed-in cookies. */
  async function signUp(playwright: { request: { newContext: (o: object) => Promise<APIRequestContext> } }) {
    const email = `account.${uuid().slice(0, 8)}@security.example`
    const browser = await playwright.request.newContext({ baseURL: origin, extraHTTPHeaders: { origin, 'x-forwarded-for': randomIp() } })
    await browser.post('/api/auth/sign-up/email', { data: { email, password: PASSWORD, name: 'Reset Me' } })
    await db.update(users).set({ emailVerified: true }).where(eq(users.email, email))
    const signIn = await browser.post('/api/auth/sign-in/email', { data: { email, password: PASSWORD } })
    expect(signIn.status()).toBe(200)
    return { email, browser }
  }
  const whoAmI = async (browser: APIRequestContext) => (await callServerFn(browser, null, 'auth.functions.ts', 'getSession', { method: 'GET', origin, keptCookies: true })).result?.user?.email ?? null

  async function openResetPage(page: Page, email: string) {
    await page.goto(`${origin}/forgot-password`)
    await expect(async () => {
      await page.getByLabel('Email').fill(email)
      await page.getByRole('button', { name: 'Send reset link' }).click()
      await expect(page.getByText('Check your email')).toBeVisible({ timeout: 3_000 })
    }).toPass({ timeout: 20_000 })
    await expect.poll(() => mail.inbox.filter((m) => m.to === email && /password/i.test(m.subject)).length).toBe(1)
    const link = /href="([^"]*\/reset-password[^"]*)"/.exec(mail.inbox.find((m) => m.to === email && /password/i.test(m.subject))!.body)![1]!
    await page.goto(link.replace(/&amp;/g, '&'))
  }

  test('a forgotten password can be reset, which signs every device out', async ({ page, playwright }) => {
    const { email, browser } = await signUp(playwright)
    expect(await whoAmI(browser)).toBe(email)

    await openResetPage(page, email)
    await expect(async () => {
      await page.getByLabel('New password').fill(NEW_PASSWORD)
      await page.getByRole('button', { name: 'Reset password' }).click()
      await expect(page).toHaveURL(/\/login/, { timeout: 3_000 })
    }).toPass({ timeout: 20_000 })

    expect(await whoAmI(browser), 'the old session').toBeNull()
    const again = (password: string) => api.post('/api/auth/sign-in/email', { headers: requestHeaders(null, undefined, origin), data: { email, password } })
    expect((await again(PASSWORD)).status()).toBe(401)
    expect((await again(NEW_PASSWORD)).status()).toBe(200)
    await browser.dispose()
  })

  test('reset emails are limited per address and per network, and never say who has an account', async () => {
    const person = await createPerson('forgetful')
    const ask = (email: string, ip = randomIp()) =>
      api.post('/api/auth/request-password-reset', { headers: requestHeaders(null, ip, origin), data: { email, redirectTo: '/reset-password' } })
    const known = []
    const unknown = []
    const stranger = `nobody.${uuid().slice(0, 8)}@security.example`
    for (let i = 0; i < 4; i++) {
      known.push((await ask(person.email)).status())
      unknown.push((await ask(stranger)).status())
    }
    expect(known).toEqual([200, 200, 200, 429])
    expect(unknown).toEqual(known)
    expect(mailTo([person.email])).toHaveLength(3)
    expect(mailTo([stranger])).toHaveLength(0)

    const ip = randomIp()
    const fromOneNetwork = []
    for (let i = 0; i < 6; i++) fromOneNetwork.push((await ask(`n${i}.${uuid().slice(0, 8)}@security.example`, ip)).status())
    expect(fromOneNetwork[5]).toBe(429)
  })

  test('a suspended person is refused everywhere', async () => {
    const person = await createPerson('suspended')
    const group = await createGroup(await createPerson('organizer'))
    await db.update(users).set({ status: 'suspended' }).where(eq(users.id, person.id))
    ai.state.requests.length = 0

    expect((await call(person, 'auth.functions.ts', 'getSession', { method: 'GET' })).result).toBeNull()
    expect((await call(person, 'ai-agent.functions.ts', 'enhanceMessage', { data: { message: 'Hi', tone: 'warm' } })).ok).toBe(false)
    const chat = await api.post('/api/ai/chat', { headers: requestHeaders(person, undefined, origin), data: { messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] }], placement: 'nodCreation' } })
    expect(chat.status()).toBe(403)
    expect(ai.state.requests).toHaveLength(0)
    const file = { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }
    expect((await call(person, 'upload.functions.ts', 'uploadContributionPhoto', { form: { file } })).error).toMatch(/Unauthorized|suspended/)
    expect((await call(person, 'nods.functions.ts', 'saveNod', { data: {} })).ok).toBe(false)
    expect((await api.get(`/api/v1/workspaces/${uuid()}/members`, { headers: requestHeaders(person, undefined, origin) })).status()).toBe(401)
    expect(group.id).toBeTruthy()
  })

  test("a suspended person can't sign back in", async ({ playwright }) => {
    const { email, browser } = await signUp(playwright)
    await db.update(users).set({ status: 'suspended' }).where(eq(users.email, email))
    const byPassword = await api.post('/api/auth/sign-in/email', { headers: requestHeaders(null, undefined, origin), data: { email, password: PASSWORD } })
    expect(byPassword.status()).toBe(403)

    await api.post('/api/auth/email-otp/send-verification-otp', { headers: requestHeaders(null, undefined, origin), data: { email, type: 'sign-in' } })
    const { otp } = await (await api.get(`/api/test/last-otp?email=${encodeURIComponent(email)}`)).json()
    const byCode = await api.post('/api/auth/sign-in/email-otp', { headers: requestHeaders(null, undefined, origin), data: { email, otp } })
    expect(byCode.status()).toBe(403)
    await browser.dispose()
  })

  test('ending a session works at once, not when the browser copy runs out', async ({ playwright }) => {
    const { email, browser } = await signUp(playwright)
    expect(await whoAmI(browser)).toBe(email)
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email))
    await db.delete(sessions).where(eq(sessions.userId, user!.id))
    expect(await whoAmI(browser)).toBeNull()
    expect((await callServerFn(browser, null, 'contacts.functions.ts', 'getContacts', { method: 'GET', origin, keptCookies: true })).ok).toBe(false)
    await browser.dispose()
  })
})

test.describe('AI', () => {
  const chat = (who: Person | null, parts: unknown[], ip?: string) =>
    api.post('/api/ai/chat', { headers: requestHeaders(who, ip, origin), data: { messages: [{ id: '1', role: 'user', parts }], placement: 'nodCreation' } })
  const enhance = (who: Person | null, message = 'Thank you', ip?: string) =>
    call(who, 'ai-agent.functions.ts', 'enhanceMessage', { data: { message, tone: 'warm' }, ip })

  test("a file in the chat is never fetched or passed on", async () => {
    const person = await createPerson('chatter')
    const fetched: string[] = []
    const internal: Server = createServer((req, res) => {
      fetched.push(req.url ?? '')
      res.writeHead(200, { 'content-type': 'image/png' }).end('x')
    })
    await new Promise<void>((resolve) => internal.listen(0, '127.0.0.1', resolve))
    const url = `http://internal.localtest.me:${(internal.address() as AddressInfo).port}/private.png`
    const file = { type: 'file', mediaType: 'image/png', url }

    expect((await chat(person, [file])).status()).toBe(400)
    const mixed = await chat(person, [{ type: 'text', text: 'What is this?' }, file])
    expect(mixed.status()).toBe(200)
    expect(await mixed.text()).toContain('Rewritten')
    expect(fetched).toEqual([])
    expect(ai.state.requests.join('')).not.toContain('private.png')
    internal.close()
  })

  test('the assistant still holds a conversation in the browser, and says when the limit is reached', async ({ page }) => {
    const person = await createPerson('chatter')
    const at = person.cookie.indexOf('=')
    await page.context().addCookies([{ name: person.cookie.slice(0, at), value: person.cookie.slice(at + 1), url: origin }])
    await page.goto(`${origin}/nods/new`)
    const box = page.getByPlaceholder('Ask about messages or gifts...')
    await expect(async () => {
      await page.getByRole('button', { name: 'Open chat assistant' }).click({ timeout: 1_000 })
      await expect(box).toBeVisible({ timeout: 1_000 })
    }).toPass({ timeout: 20_000 })
    for (const [i, question] of ['First question', 'Second question'].entries()) {
      await box.fill(question)
      await box.press('Enter')
      await expect(page.getByText('Rewritten')).toHaveCount(i + 1)
    }
    // The second request carries the first question and its answer.
    expect(ai.state.requests.at(-1)).toMatch(/First question.*Rewritten.*Second question/s)

    await db.update(aiAgentUsage).set({ messageCount: 50 }).where(eq(aiAgentUsage.userId, person.id))
    await box.fill('One too many')
    await box.press('Enter')
    await expect(page.getByText('You’ve reached your AI limit. Please try again later.', { exact: true })).toBeVisible()
  })

  test("the AI company's errors aren't shown", async () => {
    const person = await createPerson('chatter')
    ai.state.failWith = 'key sk-or-private is over its limit'
    expect(await (await chat(person, [{ type: 'text', text: 'Hi' }])).text()).not.toContain('sk-or-private')
    const res = await enhance(person)
    expect(res.ok).toBe(false)
    expect(res.raw).not.toContain('sk-or-private')
  })

  test('with no limit set, a person gets 50 a day, even all at once', async () => {
    const person = await createPerson('eager')
    const results = await Promise.all(Array.from({ length: 60 }, () => enhance(person)))
    expect(results.filter((r) => r.ok)).toHaveLength(50)
    expect(ai.state.requests).toHaveLength(50)
    expect((await chat(person, [{ type: 'text', text: 'Hi' }])).status()).toBe(429)
  })

  test('with no limit set, guests on one network get 20 a day', async () => {
    const ip = randomIp()
    const results = await Promise.all(Array.from({ length: 25 }, () => enhance(null, 'Thank you', ip)))
    expect(results.filter((r) => r.ok)).toHaveLength(20)
  })

  test('a message too long to be a nod is refused before the AI sees it', async () => {
    expect((await enhance(await createPerson('wordy'), 'a'.repeat(5001))).ok).toBe(false)
    expect(ai.state.requests).toHaveLength(0)
  })
})

test.describe('other limits', () => {
  test("one guest's uploads can't block another guest", async () => {
    const group = await createGroup(await createPerson('organizer'))
    const file = { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }
    const inviteCode = group.inviteCode
    const upload = async (ip: string) => {
      const id = createHash('sha256').update('src/lib/upload.functions.ts--uploadContributionPhoto_createServerFn_handler').digest('hex')
      const res = await api.post(`/_serverFn/${id}`, { headers: { ...requestHeaders(null, ip, origin), 'x-tsr-serverFn': 'true', accept: 'application/json' }, multipart: { file, inviteCode } })
      return res.text()
    }
    const noisy = randomIp()
    for (let i = 0; i < 20; i++) expect(await upload(noisy)).not.toContain('limit exceeded')
    expect(await upload(noisy)).toContain('limit exceeded')
    expect(await upload(randomIp())).not.toContain('limit exceeded')
  })

  test('the API asks who is calling before it reads what they sent', async () => {
    const url = `/api/v1/workspaces/${uuid()}/recognitions`
    const headers = { 'content-type': 'application/json', 'idempotency-key': uuid() }
    const anonymous = await api.post(url, { headers: { ...requestHeaders(null, undefined, origin), ...headers }, data: 'not json' })
    expect(anonymous.status()).toBe(401)
    const stranger = await api.post(url, { headers: { ...requestHeaders(await createPerson('stranger'), undefined, origin), ...headers }, data: 'not json' })
    expect(stranger.status()).toBe(403)
  })

  test('GIF search is for people with an account', async () => {
    expect((await call(null, 'gif.functions.ts', 'searchGifs', { data: { query: 'cat', limit: 1 }, method: 'GET' })).ok).toBe(false)
    expect((await call(null, 'gif.functions.ts', 'getTrendingGifs', { data: { limit: 1 }, method: 'GET' })).ok).toBe(false)
    expect((await call(await createPerson('fan'), 'gif.functions.ts', 'searchGifs', { data: { query: 'cat', limit: 1 }, method: 'GET' })).ok).toBe(true)
  })

  test("bank details can't be collected in bulk", async () => {
    const person = await createPerson('collector')
    const errors = []
    for (let i = 0; i < 21; i++) errors.push((await call(person, 'wishlist.functions.ts', 'getRecipientBankDetails', { data: { itemId: uuid() } })).error)
    expect(errors[19]).toBe('Item not found')
    expect(errors[20]).toMatch(/Too many/)
  })
})

test.describe('content policy', () => {
  test('only our own scripts run, and every page still works', async ({ page }) => {
    const person = await createPerson('visitor')
    const [name, ...value] = person.cookie.split('=')
    await page.context().addCookies([{ name: name!, value: value.join('='), url: origin }])
    const problems: string[] = []
    page.on('console', (m) => {
      if (/Content Security Policy|hydrat/i.test(m.text())) problems.push(`${page.url()}: ${m.text()}`)
    })
    page.on('pageerror', (e) => problems.push(`${page.url()}: ${e.message}`))
    for (const path of ['/', '/wall', '/privacy', '/nods/new', '/nods', '/settings', '/shop', '/groups', '/wallet', '/not-a-page']) {
      const res = await page.goto(`${origin}${path}`, { waitUntil: 'load' })
      const scripts = /script-src ([^;]*)/.exec(res!.headers()['content-security-policy'] ?? '')?.[1] ?? ''
      expect(scripts, path).toMatch(/'nonce-[^']{16,}'/)
      expect(scripts, path).not.toContain('unsafe-inline')
      await page.waitForTimeout(400)
    }
    expect(problems).toEqual([])

    const ran = await page.evaluate(() => {
      const script = document.createElement('script')
      script.textContent = 'window.injected = true'
      document.body.append(script)
      return 'injected' in window
    })
    expect(ran).toBe(false)
  })
})

test.describe('deleted accounts', () => {
  test('personal data goes 30 days after an account is deleted; orders and sent nods stay', async () => {
    const make = async (daysAgo: number) => {
      const person = await createRegular('leaver')
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
      const avatar = (await call(person, 'settings.functions.ts', 'uploadProfileImage', { form: { file: { name: 'me.png', mimeType: 'image/png', buffer: png } } })).result.publicUrl as string
      await db.insert(contacts).values({ userId: person.id, name: 'My mum', email: 'mum@inbox.example' })
      await db.insert(userBankDetails).values({ userId: person.id, bankName: 'GTB', accountNumber: '0123456789', accountName: 'Leaver' })
      const nod = (await sendNod(person, address())).result.nodId as string
      const [order] = await db
        .insert(orders)
        .values({ userId: person.id, orderNumber: `T${uuid().slice(0, 12)}`, subtotal: '10.00', total: '10.00', currencyCode: 'NGN', status: 'delivered', paymentStatus: 'completed' })
        .returning({ id: orders.id })
      await db.update(users).set({ status: 'banned', deletedAt: new Date(Date.now() - daysAgo * DAY), bio: 'All about me' }).where(eq(users.id, person.id))
      return { person, avatar, nod, orderId: order!.id }
    }
    const old = await make(31)
    const recent = await make(29)
    const res = await api.get('/api/cron/account-cleanup', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })
    expect(res.status()).toBe(200)
    expect((await res.json()).failed).toBe(0)

    const look = async ({ person, avatar, nod, orderId }: Awaited<ReturnType<typeof make>>) => ({
      user: (await db.select({ email: users.email, name: users.name, bio: users.bio, username: users.username, image: users.image }).from(users).where(eq(users.id, person.id)))[0]!,
      contacts: (await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.userId, person.id))).length,
      bank: (await db.select({ id: userBankDetails.id }).from(userBankDetails).where(eq(userBankDetails.userId, person.id))).length,
      nod: (await db.select({ message: nods.messageBody }).from(nods).where(eq(nods.id, nod))).length,
      order: (await db.select({ id: orders.id }).from(orders).where(eq(orders.id, orderId))).length,
      avatar: (await api.get(avatar)).status(),
    })
    const gone = await look(old)
    expect(gone.user).toMatchObject({ name: 'A Thirdnod User', bio: null, username: null, image: null })
    expect(gone.user.email).not.toContain('leaver')
    expect(gone).toMatchObject({ contacts: 0, bank: 0, nod: 1, order: 1, avatar: 404 })
    expect(await look(recent)).toMatchObject({ user: { email: recent.person.email, bio: 'All about me' }, contacts: 2, bank: 1, nod: 1, order: 1, avatar: 200 })

    // Running it again changes nothing.
    const again = await api.get('/api/cron/account-cleanup', { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })
    expect(await again.json()).toMatchObject({ cleaned: 0, failed: 0 })
  })

  test('only the scheduler can start it', async () => {
    expect((await api.get('/api/cron/account-cleanup')).status()).toBe(401)
  })
})
