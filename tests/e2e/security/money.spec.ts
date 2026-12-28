/**
 * Every payment ends as a delivered order or a refund, and credit can't be made from nothing.
 * Runs its own server against a stand-in for Bachs, so refunds and checkouts can be watched.
 */
import type { ChildProcess } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { and, desc, eq, sql } from 'drizzle-orm'
import { encrypt } from '../../../src/lib/crypto'
import { discountCodes } from '../../../src/lib/db/schema/discounts'
import { giftLinks } from '../../../src/lib/db/schema/gift-links'
import { nodRecipients, nods } from '../../../src/lib/db/schema/nods'
import { cartItems, carts, orderItems, orders, payments } from '../../../src/lib/db/schema/orders'
import { platformSettings } from '../../../src/lib/db/schema/platform'
import { userProfileSettings } from '../../../src/lib/db/schema/profiles'
import { products } from '../../../src/lib/db/schema/shop'
import { storeCreditTransactions, storeCreditWallets } from '../../../src/lib/db/schema/store-credits'
import { users } from '../../../src/lib/db/schema/users'
import { wishlistItems, wishlists } from '../../../src/lib/db/schema/wishlist'
import { callServerFn, canRun, createPerson, db, randomIp, uuid, type Person } from './call'
import { startServer, waitUntilUp } from './server'
import { startMailServer } from './stand-ins'

test.skip(!canRun, 'needs the local CI database (db.localtest.me)')
// The order crons work on every order at once, so these take turns.
test.describe.configure({ mode: 'default' })

const PORT = 3192
const origin = `http://localhost:${PORT}`
const WEBHOOK_SECRET = 'money-spec-webhook-secret'
const LONG_AGO = () => new Date(Date.now() - 2 * 60 * 60_000)

type Sent = { path: string; body: Record<string, unknown>; key: string | undefined }
const bachs = { sent: [] as Sent[], refundStatus: 'success' as 'success' | 'processing' | 'error' }
let bachsServer: Server
let server: ChildProcess
let api: APIRequestContext
let buyer: Person

test.beforeAll(async ({ playwright }) => {
  bachsServer = createServer((req, res) => {
    let raw = ''
    req.on('data', (chunk) => (raw += chunk))
    req.on('end', () => {
      const path = req.url ?? ''
      bachs.sent.push({ path, body: raw ? JSON.parse(raw) : {}, key: req.headers['idempotency-key'] as string | undefined })
      const failed = path === '/v1/refunds' && bachs.refundStatus === 'error'
      res.writeHead(failed ? 409 : 201, { 'content-type': 'application/json' })
      if (failed) res.end(JSON.stringify({ detail: 'Refund refused' }))
      else if (path === '/v1/refunds') res.end(JSON.stringify({ refund_id: `rfnd_${uuid()}`, status: bachs.refundStatus }))
      else res.end(JSON.stringify({ checkout_id: `chk_${uuid()}`, checkout_url: 'https://checkout.example/c/1' }))
    })
  })
  await new Promise<void>((resolve) => bachsServer.listen(0, '127.0.0.1', resolve))
  const address = bachsServer.address() as { port: number }
  server = startServer(PORT, {
    NODE_ENV: 'test',
    PAYMENT_PROVIDER: 'bachs',
    BACHS_API_BASE_URL: `http://127.0.0.1:${address.port}`,
    BACHS_WEBHOOK_SECRET: WEBHOOK_SECRET,
  })
  api = await playwright.request.newContext({ baseURL: origin })
  await waitUntilUp(api)
})

test.beforeEach(async () => {
  bachs.sent = []
  bachs.refundStatus = 'success'
  buyer = await createPerson('buyer')
})

test.afterAll(async () => {
  await api?.dispose()
  server?.kill()
  bachsServer?.close()
})

const refundsSent = () => bachs.sent.filter((s) => s.path === '/v1/refunds')
const call = (who: Person, file: string, name: string, data: unknown, method: 'GET' | 'POST' = 'POST') =>
  callServerFn(api, who, file, name, { data, method, origin })
const cron = async (name: string) => {
  const res = await api.get(`/api/cron/${name}`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })
  expect(res.status(), name).toBe(200)
}

async function webhook(type: string, data: Record<string, unknown>, id = `evt_${uuid()}`) {
  const body = JSON.stringify({ id, type, created_at: new Date().toISOString(), data })
  const at = Math.floor(Date.now() / 1000)
  const signature = createHmac('sha256', WEBHOOK_SECRET).update(`${at}.${body}`).digest('hex')
  return (await api.post('/api/webhooks/bachs', { headers: { 'content-type': 'application/json', 'x-bachs-signature-v2': `t=${at},v1=${signature}` }, data: body })).status()
}

async function insertProduct(productType: 'physical' | 'store_credit', basePrice = '1000.00') {
  const id = uuid()
  await db.insert(products).values({ id, name: `Money ${productType}`, slug: `money-${id}`, productType, basePrice, status: 'active', stockQuantity: 5 })
  return id
}

async function setWallet(person: Person, balance: string) {
  await db.insert(storeCreditWallets).values({ userId: person.id, balance }).onConflictDoUpdate({ target: storeCreditWallets.userId, set: { balance } })
}

/** An order waiting for payment: ₦1,000, of which the wallet already paid `credit`. */
async function insertOrder(options: { type?: 'physical' | 'store_credit'; credit?: number; createdAt?: Date; metadata?: Record<string, string> } = {}) {
  const { type = 'store_credit', credit = 0, createdAt = new Date() } = options
  const productId = await insertProduct(type)
  if (type === 'physical') await db.update(products).set({ stockQuantity: 4 }).where(eq(products.id, productId))
  const [order] = await db
    .insert(orders)
    .values({ userId: buyer.id, orderNumber: `M-${uuid().slice(0, 13)}`, subtotal: '1000.00', total: '1000.00', storeCreditApplied: credit.toFixed(2), currencyCode: 'NGN', status: 'pending', paymentStatus: 'pending', createdAt })
    .returning({ id: orders.id })
  const orderId = order!.id
  await db.insert(orderItems).values({ orderId, itemType: type === 'physical' ? 'shop_product' : 'store_credit', productId, quantity: 1, unitPrice: '1000.00', totalPrice: '1000.00', storeCreditAmount: type === 'physical' ? null : '1000.00' })
  const amount = (1000 - credit).toFixed(2)
  const [payment] = await db
    .insert(payments)
    .values({ orderId, userId: buyer.id, provider: 'bachs', amount, currencyCode: 'NGN', status: 'pending', createdAt, providerResponse: { metadata: { orderId, ...options.metadata } } })
    .returning({ id: payments.id })
  const charge = `ch_${uuid()}`
  return {
    orderId,
    paymentId: payment!.id,
    productId,
    charge,
    data: { charge_id: charge, checkout_id: `chk_${uuid()}`, amount, currency: 'NGN', status: 'SUCCEEDED', metadata: { paymentId: payment!.id, orderId } },
  }
}

const readOrder = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0]!
const readPayment = async (id: string) => (await db.select().from(payments).where(eq(payments.id, id)))[0]!
const readLinks = (orderId: string) => db.select().from(giftLinks).where(eq(giftLinks.orderId, orderId))
const readStock = async (id: string) => (await db.select().from(products).where(eq(products.id, id)))[0]!.stockQuantity
const readBalance = async (person: Person) => Number((await db.select().from(storeCreditWallets).where(eq(storeCreditWallets.userId, person.id)))[0]?.balance ?? 0)
/** Paid orders are delivered by the queue, a moment after the webhook. */
const eventually = (read: () => Promise<unknown>) => expect.poll(read, { timeout: 15_000 })

test.describe('paying', () => {
  test('a card that fails and then works still delivers the order', async () => {
    const order = await insertOrder()
    expect(await webhook('collection.failed', { ...order.data, status: 'FAILED' })).toBe(200)
    expect(await webhook('collection.succeeded', order.data)).toBe(200)
    expect(await readOrder(order.orderId)).toMatchObject({ status: 'confirmed', paymentStatus: 'completed' })
    await eventually(async () => (await readLinks(order.orderId)).length).toBe(1)
  })

  test('a card that fails and is given up on returns the stock and wallet credit', async () => {
    const order = await insertOrder({ type: 'physical', credit: 900, createdAt: LONG_AGO() })
    await webhook('collection.failed', { ...order.data, status: 'FAILED' })
    await cron('stale-orders')
    expect(await readOrder(order.orderId)).toMatchObject({ status: 'cancelled', paymentStatus: 'failed' })
    expect(await readStock(order.productId)).toBe(5)
    expect(await readBalance(buyer)).toBe(900)
  })

  test('a payment that arrives after the order was cancelled is refunded, once', async () => {
    const order = await insertOrder({ type: 'physical', credit: 900, createdAt: LONG_AGO() })
    await cron('stale-orders')
    expect(await webhook('collection.succeeded', order.data)).toBe(200)
    await eventually(async () => (await readPayment(order.paymentId)).status).toBe('refunded')
    expect(refundsSent()).toHaveLength(1)
    expect(refundsSent()[0]!.body).toMatchObject({ charge_id: order.charge, amount: '100.00' })

    // Bachs repeats events, and sends two kinds for one payment.
    await webhook('collection.succeeded', order.data)
    await webhook('checkout.completed', { ...order.data, charge_id: undefined, charge: { id: order.charge }, payment_status: 'paid', status: 'completed' })
    await cron('process-queue')
    expect(refundsSent()).toHaveLength(1)
    expect(await readBalance(buyer)).toBe(900)
    expect(await readStock(order.productId)).toBe(5)
    expect((await readOrder(order.orderId)).status).toBe('refunded')
  })

  test('a late bank transfer that only sends checkout.completed counts as paid', async () => {
    const order = await insertOrder()
    await webhook('checkout.expired', { checkout_id: order.data.checkout_id, metadata: order.data.metadata })
    await webhook('checkout.completed', { ...order.data, charge_id: undefined, charge: { id: order.charge }, payment_status: 'paid', status: 'completed' })
    expect(await readPayment(order.paymentId)).toMatchObject({ status: 'completed', externalPaymentId: order.charge })
  })

  test('paying too much still delivers the order', async () => {
    const order = await insertOrder()
    const over = { ...order.data, status: 'OVERPAID', amount: '1200.00', expected_amount: '1000.00', received_amount: '1200.00', overpaid_amount: '200.00' }
    expect(await webhook('collection.succeeded', over)).toBe(200)
    expect((await readOrder(order.orderId)).paymentStatus).toBe('completed')
  })

  test('cancelling and paying at the same moment has one outcome, never both', async () => {
    for (let round = 0; round < 3; round++) {
      await setWallet(buyer, '0')
      const batch = await Promise.all(Array.from({ length: 5 }, () => insertOrder({ credit: 900, createdAt: LONG_AGO() })))
      await Promise.all([cron('stale-orders'), cron('stale-orders'), ...batch.map((o) => webhook('collection.succeeded', o.data))])
      await cron('process-queue')
      let returned = 0
      for (const order of batch) {
        await eventually(async () => {
          const [{ status }, links] = [await readOrder(order.orderId), await readLinks(order.orderId)]
          return (status === 'confirmed' && links.length === 1) || (status === 'refunded' && links.length === 0)
        }).toBe(true)
        if ((await readOrder(order.orderId)).status === 'refunded') returned++
      }
      expect(await readBalance(buyer)).toBe(returned * 900)
    }
  })

  test('the checkout closes before the order does, and the paid gift gets a password only its buyer sees', async () => {
    const productId = await insertProduct('store_credit')
    const [cart] = await db.insert(carts).values({ userId: buyer.id }).returning({ id: carts.id })
    await db.insert(cartItems).values({ cartId: cart!.id, itemType: 'store_credit', productId, quantity: 1, unitPrice: '1000.00', storeCreditAmount: '1000.00' })
    const made = await call(buyer, 'order.functions.ts', 'createOrder', {})
    expect(made.error).toBeNull()
    const checkout = bachs.sent.find((s) => s.path === '/v1/checkout-sessions')!
    expect(checkout.body.expires_in_minutes).toBe(30)

    const { paymentId, orderId } = made.result
    await webhook('collection.succeeded', { charge_id: `ch_${uuid()}`, amount: '1000.00', currency: 'NGN', metadata: { paymentId, orderId } })
    expect((await call(buyer, 'order.functions.ts', 'getOrder', orderId, 'GET')).result.gift).not.toBeNull()
    await eventually(async () => (await readLinks(orderId))[0]?.claimPasswordHash ?? '').toContain('scrypt')
    const [link] = await readLinks(orderId)
    expect(link!.token).toMatch(/^[0-9a-z]{10}$/)
    expect(link!.claimPassword).toMatch(/^[0-9a-z]{6}$/)
    const raw = await db.execute(sql`select claim_password from gift_links where id = ${link!.id}`)
    expect(raw.rows[0]!.claim_password).toMatch(/^v2:/)

    const seen = await call(buyer, 'order.functions.ts', 'getOrder', orderId, 'GET')
    const { password } = seen.result.gift
    expect(password).toMatch(/^[0-9A-Z]{3}-[0-9A-Z]{3}$/)
    const friend = await createPerson('friend')
    const opened = await call(friend, 'gift-link.functions.ts', 'getGiftLink', { token: link!.token }, 'GET')
    expect(opened.result).toMatchObject({ hasPassword: true, contents: null })
    for (const text of [password, link!.claimPassword!]) expect(opened.raw).not.toContain(text)
    expect((await call(friend, 'order.functions.ts', 'getOrder', orderId, 'GET')).ok).toBe(false)
    expect((await call(friend, 'gift-link.functions.ts', 'claimGiftLink', { token: link!.token })).error).toBe('Password required')
    // However it is typed.
    expect((await call(friend, 'gift-link.functions.ts', 'claimGiftLink', { token: link!.token, password: password.toLowerCase().replace('-', ' ') })).error).toBeNull()
    expect((await call(buyer, 'order.functions.ts', 'getOrder', orderId, 'GET')).result.gift).toMatchObject({ status: 'claimed', password: null, claimedByName: friend.name })
  })
})

test.describe('store credit', () => {
  async function checkout(options: { credit?: boolean; code?: string; goods?: boolean }) {
    const creditId = await insertProduct('store_credit')
    const [cart] = await db.insert(carts).values({ userId: buyer.id }).returning({ id: carts.id })
    await db.insert(cartItems).values({ cartId: cart!.id, itemType: 'store_credit', productId: creditId, quantity: 1, unitPrice: '1000.00', storeCreditAmount: '1000.00' })
    const res = await call(buyer, 'order.functions.ts', 'createOrder', { useStoreCredit: options.credit, discountCode: options.code })
    expect(res.error).toBeNull()
    return readOrder(res.result.orderId)
  }

  test("isn't discounted, and can't be bought with store credit", async () => {
    const code = `SEC${uuid().slice(0, 8)}`.toUpperCase()
    await db.insert(discountCodes).values({ code, discountType: 'percentage', discountValue: '20.00', isActive: true })
    await setWallet(buyer, '5000')
    const order = await checkout({ credit: true, code })
    expect(order).toMatchObject({ discountAmount: '0.00', storeCreditApplied: '0.00', total: '1000.00', status: 'pending' })
    expect(await readBalance(buyer)).toBe(5000)
    const [unused] = await db.select().from(discountCodes).where(eq(discountCodes.code, code))
    expect(unused!.usageCount).toBe(0)
  })

  test('two of the same amount credit twice', async () => {
    const order = await insertOrder()
    await db.update(orderItems).set({ quantity: 2, totalPrice: '2000.00' }).where(eq(orderItems.orderId, order.orderId))
    const token = uuid()
    await db.insert(giftLinks).values({ token, orderId: order.orderId, createdByUserId: buyer.id, expiresAt: new Date(Date.now() + 60_000) })
    expect((await call(buyer, 'gift-link.functions.ts', 'claimGiftLink', { token })).error).toBeNull()
    expect(await readBalance(buyer)).toBe(2000)
  })

  test('an expired gift is returned once, and only if nobody claimed it', async () => {
    const [open, claimed] = [await insertOrder(), await insertOrder()]
    const link = { createdByUserId: buyer.id, expiresAt: LONG_AGO() }
    await db.insert(giftLinks).values([
      { ...link, token: uuid(), orderId: open.orderId },
      { ...link, token: uuid(), orderId: claimed.orderId, status: 'claimed', claimedByUserId: buyer.id },
    ])
    await Promise.all([cron('gift-link-expiry'), cron('gift-link-expiry'), cron('gift-link-expiry')])
    expect(await readBalance(buyer)).toBe(1000)
  })

  test('many claims at once all go through', async () => {
    const people = await Promise.all(Array.from({ length: 24 }, (_, i) => createPerson(`claimer${i}`)))
    const tokens = await Promise.all(
      people.map(async () => {
        const token = uuid()
        await db.insert(giftLinks).values({ token, orderId: (await insertOrder()).orderId, createdByUserId: buyer.id, expiresAt: new Date(Date.now() + 600_000) })
        return token
      }),
    )
    const results = await Promise.all(people.map((p, i) => call(p, 'gift-link.functions.ts', 'claimGiftLink', { token: tokens[i] })))
    expect(results.map((r) => r.error)).toEqual(people.map(() => null))
  })

  test("a gift's password can't be guessed forever", async () => {
    const token = uuid()
    await db.insert(giftLinks).values({ token, orderId: (await insertOrder()).orderId, createdByUserId: buyer.id, claimPasswordHash: 'x'.repeat(64), expiresAt: new Date(Date.now() + 600_000) })
    const guesses = []
    for (let i = 0; i < 12; i++) guesses.push(await call(buyer, 'gift-link.functions.ts', i % 2 ? 'claimGiftLink' : 'validateClaimPassword', { token, password: `guess ${i}` }))
    expect(guesses[0]!.result).toEqual({ valid: false })
    expect(guesses.at(-1)!.error).toContain('Too many')
    expect(guesses.at(-2)!.error).toContain('Too many')
  })

  async function insertGift(values: Partial<typeof giftLinks.$inferInsert> = {}) {
    const [gift] = await db
      .insert(giftLinks)
      .values({ token: uuid(), orderId: (await insertOrder()).orderId, createdByUserId: buyer.id, expiresAt: new Date(Date.now() + 600_000), ...values })
      .returning({ id: giftLinks.id, token: giftLinks.token })
    return gift!
  }

  test("gift links can't be found by trying them", async () => {
    const gift = await insertGift()
    const guesser = await createPerson('guesser')
    const from = (ip: string, name: string, data: unknown, method: 'GET' | 'POST' = 'POST') =>
      callServerFn(api, guesser, 'gift-link.functions.ts', name, { data, method, ip, origin })

    // Opening a real gift never counts, however often.
    const shared = randomIp()
    const opened = await Promise.all(Array.from({ length: 35 }, () => from(shared, 'getGiftLink', { token: gift.token }, 'GET')))
    expect(opened.map((r) => r.error)).toEqual(opened.map(() => null))

    const ip = randomIp()
    const wrong = await Promise.all(Array.from({ length: 30 }, () => from(ip, 'getGiftLink', { token: uuid() }, 'GET')))
    expect(wrong.every((r) => r.error === 'Gift link not found')).toBe(true)
    // Past the limit a right guess is refused as well, on every way in.
    expect((await from(ip, 'getGiftLink', { token: gift.token }, 'GET')).error).toContain('Too many tries')
    expect((await from(ip, 'validateClaimPassword', { token: gift.token, password: '' })).error).toContain('Too many tries')
    expect((await from(ip, 'claimGiftLink', { token: gift.token })).error).toContain('Too many tries')
    expect((await from(randomIp(), 'claimGiftLink', { token: gift.token })).error).toBeNull()
  })

  test('one account can only try to claim so often', async () => {
    const guesser = await createPerson('guesser')
    const attempt = () => call(guesser, 'gift-link.functions.ts', 'claimGiftLink', { token: uuid() })
    for (let i = 0; i < 20; i++) expect((await attempt()).error).toBe('Gift link not found')
    expect((await attempt()).error).toContain('Too many tries')
  })

  test('a new password replaces the old one, and only the sender can get it', async () => {
    const gift = await insertGift()
    const friend = await createPerson('friend')
    const claim = (password?: string) => call(friend, 'gift-link.functions.ts', 'claimGiftLink', { token: gift.token, password })
    const reset = (who: Person) => call(who, 'gift-link.functions.ts', 'resetGiftPassword', { giftLinkId: gift.id })

    // From before gifts were given passwords.
    expect((await call(friend, 'gift-link.functions.ts', 'getGiftLink', { token: gift.token }, 'GET')).result.contents.items).toHaveLength(1)
    expect((await reset(friend)).error).not.toBeNull()
    const first = (await reset(buyer)).result.password as string
    const second = (await reset(buyer)).result.password as string
    expect(second).not.toBe(first)

    const locked = await call(friend, 'gift-link.functions.ts', 'getGiftLink', { token: gift.token }, 'GET')
    expect(locked.result).toMatchObject({ hasPassword: true, contents: null, senderName: buyer.name })
    expect(locked.raw).not.toContain('1000')
    const mine = await call(buyer, 'gift-link.functions.ts', 'getUserGiftLinks', {}, 'GET')
    expect(mine.result.links[0].password).toBe(second)
    expect(mine.raw).not.toContain('scrypt')

    expect((await claim()).error).toBe('Password required')
    expect((await claim(first)).error).toBe('Invalid password')
    const unlocked = await call(friend, 'gift-link.functions.ts', 'validateClaimPassword', { token: gift.token, password: second })
    expect(unlocked.result.contents.items).toHaveLength(1)
    expect((await claim(second)).error).toBeNull()
    expect(await readBalance(friend)).toBe(1000)
    // Claimed: there is nothing left to protect.
    expect((await reset(buyer)).error).not.toBeNull()
  })

  test('a wallet deposit has nothing to pass on', async () => {
    const order = await insertOrder({ metadata: { isSelfDeposit: 'true' } })
    await webhook('collection.succeeded', order.data)
    await eventually(async () => (await readLinks(order.orderId))[0]?.status).toBe('claimed')
    expect((await readLinks(order.orderId))[0]!.claimPassword).toBeNull()
    expect((await call(buyer, 'order.functions.ts', 'getOrder', order.orderId, 'GET')).result.gift).toBeNull()
    expect(await readBalance(buyer)).toBe(1000)
  })

  test('the sender finds the link and password on the nod, and the friend claims with them', async ({ browser }) => {
    const order = await insertOrder()
    const [nod] = await db.insert(nods).values({ senderId: buyer.id, messageBody: 'For you', status: 'published', publishedAt: new Date(), slug: `gift-${uuid()}` }).returning({ id: nods.id })
    await db.insert(nodRecipients).values({ nodId: nod!.id, recipientName: 'Ada' })
    await db.update(orders).set({ nodId: nod!.id }).where(eq(orders.id, order.orderId))
    await webhook('collection.succeeded', order.data)
    await eventually(async () => (await readLinks(order.orderId)).length).toBe(1)
    const friend = await createPerson('friend')
    const pageAs = async (who: Person) => {
      const context = await browser.newContext({ baseURL: origin, permissions: ['clipboard-read', 'clipboard-write'] })
      const at = who.cookie.indexOf('=')
      await context.addCookies([{ name: who.cookie.slice(0, at), value: who.cookie.slice(at + 1), url: origin }])
      return context.newPage()
    }

    const sender = await pageAs(buyer)
    await sender.goto(`/nods/${nod!.id}`)
    await sender.waitForLoadState('networkidle')
    await expect(sender.getByRole('heading', { name: 'Your gift to Ada' })).toBeVisible()
    const clipboard = () => sender.evaluate(() => navigator.clipboard.readText())
    await sender.getByRole('button', { name: 'Copy gift link' }).click()
    const link = await clipboard()
    expect(link).toMatch(/\/gift\/[0-9a-z]{10}$/)
    await sender.getByRole('button', { name: /Get a new password/ }).click()
    await sender.getByRole('button', { name: 'Get a new one' }).click()
    await expect(sender.getByRole('button', { name: /Get a new password/ })).toBeVisible()
    await sender.getByRole('button', { name: 'Copy password' }).click()
    const password = await clipboard()
    expect(password).toMatch(/^[0-9A-Z]{3}-[0-9A-Z]{3}$/)
    // Nobody else's page of the nod says anything about them.
    const publicPage = await (await api.get(`/n/${nod!.id}`)).text()
    expect(publicPage).not.toContain(password)
    expect(publicPage).not.toContain(link.split('/').at(-1)!)

    const claim = await pageAs(friend)
    // Links sent before they were shortened still open.
    await claim.goto(link.replace('/gift/', '/gift/claim/'))
    await expect(claim).toHaveURL(link)
    await claim.waitForLoadState('networkidle')
    await expect(claim.getByText(`This gift is from ${buyer.name}. Enter the password to claim it.`)).toBeVisible()
    await expect(claim.getByText('Gift contents')).toHaveCount(0)
    await claim.getByLabel('Gift password').fill('WRONG1')
    await claim.getByRole('button', { name: 'Verify' }).click()
    await expect(claim.getByText('Incorrect password')).toBeVisible()
    await claim.getByLabel('Gift password').fill(password)
    await claim.getByRole('button', { name: 'Verify' }).click()
    await expect(claim.getByText('Gift contents')).toBeVisible()
    await claim.getByRole('button', { name: 'Claim gift' }).click()
    await expect(claim.getByRole('heading', { name: 'Gift Claimed!' })).toBeVisible()
    expect(await readBalance(friend)).toBe(1000)
    await sender.reload()
    await expect(sender.getByText(`Claimed by ${friend.name}`)).toBeVisible()
  })
})

test.describe('a gift to an address the sender does not know', () => {
  const PRICE_KEY = 'unknown_address_delivery_price'
  const setPrice = (price: string | null) =>
    db.insert(platformSettings).values({ key: PRICE_KEY, value: { price } }).onConflictDoUpdate({ target: platformSettings.key, set: { value: { price } } })
  test.beforeEach(() => setPrice('2500'))
  test.afterAll(async () => void (await db.delete(platformSettings).where(eq(platformSettings.key, PRICE_KEY))))

  async function draftWithGift(email: string | null = null) {
    const productId = await insertProduct('physical')
    const [nod] = await db.insert(nods).values({ senderId: buyer.id, messageBody: 'For you', status: 'draft' }).returning({ id: nods.id })
    await db.insert(nodRecipients).values({ nodId: nod!.id, recipientName: 'Ada', email })
    const [cart] = await db.insert(carts).values({ userId: buyer.id, nodId: nod!.id }).returning({ id: carts.id })
    await db.insert(cartItems).values({ cartId: cart!.id, itemType: 'shop_product', productId, quantity: 1, unitPrice: '1000.00' })
    return { nodId: nod!.id, productId }
  }
  const place = (nodId: string, over: object = {}) => call(buyer, 'order.functions.ts', 'createOrder', { nodId, addressUnknown: true, ...over })

  /** Paid for, with its link and password. */
  async function paidGift(email: string | null = null) {
    const { nodId, productId } = await draftWithGift(email)
    const made = await place(nodId)
    expect(made.error).toBeNull()
    const { orderId, paymentId } = made.result
    const charge = `ch_${uuid()}`
    await webhook('collection.succeeded', { charge_id: charge, amount: '3500.00', currency: 'NGN', status: 'SUCCEEDED', metadata: { paymentId, orderId } })
    await eventually(async () => (await readLinks(orderId)).length).toBe(1)
    const [link] = await readLinks(orderId)
    expect(Math.round((link!.expiresAt.getTime() - Date.now()) / 86_400_000)).toBe(30)
    return { nodId, productId, orderId, paymentId, link: link! }
  }
  const claim = (who: Person, link: typeof giftLinks.$inferSelect, shippingAddress?: object) =>
    call(who, 'gift-link.functions.ts', 'claimGiftLink', { token: link.token, password: link.claimPassword, shippingAddress })

  test('is only offered at the price the admin set', async () => {
    const { nodId } = await draftWithGift()
    await setPrice(null)
    expect((await call(buyer, 'nod-order.functions.ts', 'getUnknownAddressPrice', undefined, 'GET')).result ?? null).toBeNull()
    expect((await place(nodId)).error).toContain('Add the delivery address')
    await setPrice('2500')
    expect((await call(buyer, 'nod-order.functions.ts', 'getUnknownAddressPrice', undefined, 'GET')).result).toBe(2500)
    const made = await place(nodId)
    expect(await readOrder(made.result.orderId)).toMatchObject({ shippingCost: '2500.00', total: '3500.00', awaitingAddress: true, shippingAddress: null })
    // Only for a nod's gifts: anyone else has to say where it goes.
    expect((await call(buyer, 'order.functions.ts', 'createOrder', { addressUnknown: true })).ok).toBe(false)
  })

  test('is delivered where the recipient says, and the sender never sees where', async () => {
    const { orderId, link } = await paidGift()
    const friend = await createPerson('friend')
    expect((await claim(friend, link)).error).toBe('Add the address to deliver it to')
    expect((await readLinks(orderId))[0]!.status).toBe('pending')
    const street = `${uuid()} Allen Avenue`
    for (const phone of [undefined, '+234 0803 123']) {
      expect((await claim(friend, link, { address: street, state: 'Lagos', phone })).error).toBe('Enter a valid phone number for the courier to call')
    }
    expect((await readLinks(orderId))[0]!.status).toBe('pending')
    expect((await claim(friend, link, { address: street, state: 'Lagos', phone: '+234 0803 123 4567' })).error).toBeNull()
    expect(await readOrder(orderId)).toMatchObject({ awaitingAddress: false, shippingAddress: { address: street, state: 'Lagos', phone: '+2348031234567', country: 'NG' } })
    for (const [file, name] of [['order.functions.ts', 'getOrder'], ['nod-order.functions.ts', 'getNodOrder']] as const) {
      const seen = await call(buyer, file, name, orderId, 'GET')
      expect(seen.error).toBeNull()
      expect(seen.raw).not.toContain(street)
      expect(seen.raw).not.toContain('Lagos')
      expect(seen.raw).not.toContain('8031234567')
    }
  })

  test('goes back to the wallet with its delivery when nobody claims it, once', async () => {
    const { orderId, paymentId, productId, link } = await paidGift()
    expect(await readStock(productId)).toBe(4)
    await db.update(giftLinks).set({ expiresAt: LONG_AGO() }).where(eq(giftLinks.id, link.id))
    await Promise.all([cron('gift-link-expiry'), cron('gift-link-expiry')])
    expect(await readBalance(buyer)).toBe(3500)
    expect(await readStock(productId)).toBe(5)
    expect(await readOrder(orderId)).toMatchObject({ status: 'refunded', paymentStatus: 'refunded' })
    // The same money can't also go back to the card.
    const admin = await createPerson('admin')
    await db.update(users).set({ adminRole: 'admin' }).where(eq(users.id, admin.id))
    const again = await api.post('/api/admin/payments/refund', {
      headers: { 'x-thirdnod-admin-secret': process.env.ADMIN_PAYMENT_API_SECRET!, 'x-thirdnod-admin-user-id': admin.id },
      data: { orderId, paymentId, reason: 'Asked for it' },
    })
    expect(again.status()).toBe(400)
    expect((await again.json()).error).toContain('Only completed payments')
    expect((await readPayment(paymentId)).status).toBe('refunded')
    expect(refundsSent()).toHaveLength(0)
    expect((await claim(await createPerson('late'), link, { address: '1 Late Street', state: 'Lagos' })).ok).toBe(false)
  })

  test('returns only what was not refunded already, and waits for a refund in progress', async () => {
    const { orderId, paymentId, link } = await paidGift()
    const payment = await readPayment(paymentId)
    await db.update(payments).set({ status: 'partially_refunded', refundAmount: '1000.00', providerResponse: { ...(payment.providerResponse as object), refund: { status: 'pending', requestedAmount: '500.00' } } }).where(eq(payments.id, paymentId))
    await db.update(giftLinks).set({ expiresAt: LONG_AGO() }).where(eq(giftLinks.id, link.id))
    await cron('gift-link-expiry')
    expect(await readBalance(buyer)).toBe(0)
    expect((await readLinks(orderId))[0]!.status).toBe('pending')
    await db.update(payments).set({ refundAmount: '1500.00', providerResponse: { refund: { status: 'succeeded', requestedAmount: '500.00' } } }).where(eq(payments.id, paymentId))
    await cron('gift-link-expiry')
    expect(await readBalance(buyer)).toBe(2000)
  })

  test("can't be claimed once its order is cancelled or refunded", async () => {
    for (const status of ['cancelled', 'refunded'] as const) {
      const { orderId, link } = await paidGift()
      await db.update(orders).set({ status }).where(eq(orders.id, orderId))
      const friend = await createPerson('friend')
      expect((await claim(friend, link, { address: '1 Quick Street', state: 'Lagos' })).error).toBe('This gift was cancelled')
      expect((await call(friend, 'gift-link.functions.ts', 'getGiftLink', { token: link.token }, 'GET')).result.status).toBe('cancelled')
    }
  })

  test("a claim can't change an address the sender gave", async () => {
    const order = await insertOrder()
    const given = { address: '5 Known Road', state: 'Oyo', country: 'NG' }
    await db.update(orders).set({ shippingAddress: given }).where(eq(orders.id, order.orderId))
    await webhook('collection.succeeded', order.data)
    await eventually(async () => (await readLinks(order.orderId)).length).toBe(1)
    const [link] = await readLinks(order.orderId)
    expect((await claim(await createPerson('friend'), link!, { address: '9 Other Road', state: 'Lagos' })).error).toBeNull()
    expect((await readOrder(order.orderId)).shippingAddress).toEqual(given)
  })

  test('the recipient is emailed the link once, without the password', async () => {
    const mail = await startMailServer()
    const smtp = { host: '127.0.0.1', port: mail.port, username: 'u', passwordEncrypted: encrypt('p'), fromEmail: 'hello@thirdnod.example', fromName: 'Thirdnod', encryption: 'none' }
    await db.insert(platformSettings).values({ key: 'smtp_config', value: smtp }).onConflictDoUpdate({ target: platformSettings.key, set: { value: smtp } })
    try {
      const to = `ada.${uuid().slice(0, 8)}@inbox.example`
      const { orderId, link } = await paidGift(to)
      const gifts = () => mail.inbox.filter((m) => m.to.toLowerCase() === to && m.subject.includes('sent you a gift'))
      await eventually(async () => gifts().length).toBe(1)
      await cron('process-queue')
      expect(gifts()).toHaveLength(1)
      expect(gifts()[0]!.body).toContain(link.token)
      const password = link.claimPassword!
      for (const text of [password, `${password.slice(0, 3)}-${password.slice(3)}`]) expect(gifts()[0]!.body.toLowerCase()).not.toContain(text)
      expect((await call(buyer, 'order.functions.ts', 'getOrder', orderId, 'GET')).result.gift).toMatchObject({ emailed: true, needsAddress: true })
    } finally {
      await db.delete(platformSettings).where(eq(platformSettings.key, 'smtp_config'))
      mail.close()
    }
  })
})

test('a wishlist checkout holds the stock and gives it back', async () => {
  const owner = await createPerson('wisher')
  const productId = await insertProduct('physical')
  await db.insert(userProfileSettings).values({ userId: owner.id, wishlistEnabled: true })
  const [list] = await db.insert(wishlists).values({ userId: owner.id, isActive: true }).returning({ id: wishlists.id })
  const [item] = await db.insert(wishlistItems).values({ wishlistId: list!.id, itemType: 'store', name: 'Lamp', price: '1000.00', productId }).returning({ id: wishlistItems.id })
  const start = (who: Person) => call(who, 'wishlist.functions.ts', 'initializeWishlistPurchase', { itemId: item!.id, callbackUrl: `${origin}/wallet` })

  const made = await start(buyer)
  expect(made.error).toBeNull()
  expect(await readStock(productId)).toBe(4)
  await db.update(orders).set({ createdAt: LONG_AGO() }).where(eq(orders.id, made.result.orderId))
  await db.update(payments).set({ createdAt: LONG_AGO() }).where(eq(payments.orderId, made.result.orderId))
  await cron('stale-orders')
  expect(await readStock(productId)).toBe(5)

  await db.update(products).set({ stockQuantity: 0 }).where(eq(products.id, productId))
  expect((await start(buyer)).error).toContain('out of stock')
})

test.describe('refunds', () => {
  let admin: Person
  test.beforeAll(async () => {
    admin = await createPerson('admin')
    await db.update(users).set({ adminRole: 'admin' }).where(eq(users.id, admin.id))
  })

  const refund = async (order: { orderId: string; paymentId: string }, amount?: string) => {
    const res = await api.post('/api/admin/payments/refund', {
      headers: { 'x-thirdnod-admin-secret': process.env.ADMIN_PAYMENT_API_SECRET!, 'x-thirdnod-admin-user-id': admin.id },
      data: { orderId: order.orderId, paymentId: order.paymentId, amount, reason: 'Asked for it' },
    })
    return { status: res.status(), body: (await res.json()) as { error?: string } }
  }

  async function paidOrder(options: Parameters<typeof insertOrder>[0] = {}) {
    const order = await insertOrder(options)
    await webhook('collection.succeeded', order.data)
    if (options.type !== 'physical') await eventually(async () => (await readLinks(order.orderId)).length).toBe(1)
    return order
  }

  test('of an unclaimed gift close its link', async () => {
    const order = await paidOrder()
    expect((await refund(order)).status).toBe(200)
    const [link] = await readLinks(order.orderId)
    expect(link!.status).toBe('cancelled')
    expect((await call(buyer, 'gift-link.functions.ts', 'claimGiftLink', { token: link!.token })).ok).toBe(false)
    await db.update(giftLinks).set({ expiresAt: LONG_AGO() }).where(eq(giftLinks.id, link!.id))
    await cron('gift-link-expiry')
    expect(await readBalance(buyer)).toBe(0)
  })

  test('of a wallet deposit take the credit back, or are refused once it is spent', async () => {
    const deposit = await paidOrder({ metadata: { isSelfDeposit: 'true' } })
    await eventually(() => readBalance(buyer)).toBe(1000)
    await setWallet(buyer, '999')
    const refused = await refund(deposit)
    expect(refused.status).toBe(400)
    expect(refused.body.error).toContain('spent')
    expect(refundsSent()).toHaveLength(0)

    await setWallet(buyer, '1500')
    expect((await refund(deposit)).status).toBe(200)
    expect(await readBalance(buyer)).toBe(500)
  })

  test("of a gift someone else claimed are refused, and don't touch their wallet", async () => {
    const order = await paidOrder()
    const friend = await createPerson('friend')
    const [link] = await readLinks(order.orderId)
    expect((await call(friend, 'gift-link.functions.ts', 'claimGiftLink', { token: link!.token, password: link!.claimPassword })).error).toBeNull()
    expect((await refund(order)).status).toBe(400)
    expect(refundsSent()).toHaveLength(0)
    expect(await readBalance(friend)).toBe(1000)
  })

  test('that Bachs turns down give the credit back', async () => {
    const [now, later] = [await paidOrder({ metadata: { isSelfDeposit: 'true' } }), await paidOrder()]
    await eventually(() => readBalance(buyer)).toBe(1000)
    bachs.refundStatus = 'error'
    expect((await refund(now)).status).toBe(400)
    expect(await readBalance(buyer)).toBe(1000)

    bachs.refundStatus = 'processing'
    expect((await refund(now)).status).toBe(200)
    expect((await refund(later)).status).toBe(200)
    expect(await readBalance(buyer)).toBe(0)
    for (const order of [now, later]) {
      const stored = (await readPayment(order.paymentId)).providerResponse as { refund: { providerRefundId: string } }
      const failed = { refund_id: stored.refund.providerRefundId, charge_id: order.charge, status: 'failed' }
      await webhook('refund.failed', failed)
      await webhook('refund.failed', failed)
    }
    expect(await readBalance(buyer)).toBe(1000)
    expect((await readLinks(later.orderId))[0]!.status).toBe('pending')
  })

  test('in equal parts are separate requests, and a repeat of one is not', async () => {
    const order = await paidOrder({ type: 'physical' })
    bachs.refundStatus = 'error'
    await refund(order, '100.00')
    bachs.refundStatus = 'success'
    await refund(order, '100.00')
    await refund(order, '100.00')
    const keys = refundsSent().map((r) => r.key)
    expect(keys[1], 'a retry of a request that never got an answer').toBe(keys[0])
    expect(keys[2]).not.toBe(keys[1])
    expect((await readPayment(order.paymentId)).refundAmount).toBe('200.00')
  })

  test('in parts take the credit back once', async () => {
    const deposit = await paidOrder({ metadata: { isSelfDeposit: 'true' } })
    await eventually(() => readBalance(buyer)).toBe(1000)
    await setWallet(buyer, '3000')
    expect((await refund(deposit, '400.00')).status).toBe(200)
    expect((await refund(deposit, '600.00')).status).toBe(200)
    expect(await readBalance(buyer)).toBe(2000)
    expect((await readPayment(deposit.paymentId)).status).toBe('refunded')
  })

  test('need an admin whose account is still active', async () => {
    const order = await paidOrder({ type: 'physical' })
    await db.update(users).set({ status: 'suspended' }).where(eq(users.id, admin.id))
    expect((await refund(order)).status).toBe(403)
    await db.update(users).set({ status: 'active' }).where(eq(users.id, admin.id))
  })
})

test.describe('an admin cancelling an order', () => {
  let admin: Person
  test.beforeAll(async () => {
    admin = await createPerson('canceller')
    await db.update(users).set({ adminRole: 'admin' }).where(eq(users.id, admin.id))
  })

  const cancel = async (orderId: string, refund?: 'full' | 'none', headers: Record<string, string> = {}) => {
    const res = await api.post('/api/admin/orders/cancel', {
      headers: { 'x-thirdnod-admin-secret': process.env.ADMIN_PAYMENT_API_SECRET!, 'x-thirdnod-admin-user-id': admin.id, ...headers },
      data: { orderId, refund, reason: 'Asked for it' },
    })
    return { status: res.status(), body: (await res.json()) as { error?: string; status?: string; refund?: string } }
  }
  const payFor = async (order: Awaited<ReturnType<typeof insertOrder>>) => {
    expect(await webhook('collection.succeeded', order.data)).toBe(200)
    expect((await readOrder(order.orderId)).paymentStatus).toBe('completed')
  }

  test('that is unpaid gives back the stock and wallet credit', async () => {
    const order = await insertOrder({ type: 'physical', credit: 900 })
    expect(await cancel(order.orderId)).toMatchObject({ status: 200, body: { status: 'cancelled', refund: 'none' } })
    expect(await readOrder(order.orderId)).toMatchObject({ status: 'cancelled', paymentStatus: 'failed' })
    expect(await readStock(order.productId)).toBe(5)
    expect(await readBalance(buyer)).toBe(900)
    expect((await cancel(order.orderId)).status).toBe(400)
    expect(await readStock(order.productId)).toBe(5)

    // The customer was still on the payment page.
    await webhook('collection.succeeded', order.data)
    await eventually(async () => (await readPayment(order.paymentId)).status).toBe('refunded')
  })

  test('that is paid needs a choice about the refund', async () => {
    const order = await insertOrder({ type: 'physical', credit: 900 })
    await payFor(order)
    const refused = await cancel(order.orderId)
    expect(refused.status).toBe(400)
    expect(refused.body.error).toContain('Choose whether to refund')
    expect((await readOrder(order.orderId)).status).toBe('confirmed')

    expect(await cancel(order.orderId, 'full')).toMatchObject({ status: 200, body: { refund: 'done' } })
    expect(await readOrder(order.orderId)).toMatchObject({ status: 'refunded', paymentStatus: 'refunded' })
    expect(refundsSent()).toHaveLength(1)
    expect(await readStock(order.productId)).toBe(5)
    expect(await readBalance(buyer)).toBe(900)
  })

  test('without a refund keeps the money, and still gives back the stock', async () => {
    const order = await insertOrder({ type: 'physical', credit: 900 })
    await payFor(order)
    expect((await cancel(order.orderId, 'none')).status).toBe(200)
    expect(await readOrder(order.orderId)).toMatchObject({ status: 'cancelled', paymentStatus: 'completed' })
    expect(refundsSent()).toHaveLength(0)
    expect(await readStock(order.productId)).toBe(5)
    expect(await readBalance(buyer)).toBe(0)
  })

  test('changes nothing when the refund is refused', async () => {
    const order = await insertOrder({ type: 'physical' })
    await payFor(order)
    bachs.refundStatus = 'error'
    expect((await cancel(order.orderId, 'full')).body.error).toContain('Not cancelled')
    expect((await readOrder(order.orderId)).status).toBe('confirmed')
    expect(await readStock(order.productId)).toBe(4)
  })

  test('twice at once gives everything back once', async () => {
    const order = await insertOrder({ type: 'physical', credit: 900 })
    await payFor(order)
    const results = await Promise.all(Array.from({ length: 4 }, () => cancel(order.orderId, 'full')))
    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    expect(refundsSent()).toHaveLength(1)
    expect(await readStock(order.productId)).toBe(5)
    expect(await readBalance(buyer)).toBe(900)
  })

  test('is refused once something has shipped, and for anyone but an admin', async () => {
    const order = await insertOrder({ type: 'physical' })
    await payFor(order)
    expect((await cancel(order.orderId, 'full', { 'x-thirdnod-admin-secret': 'wrong' })).status).toBe(401)
    expect((await cancel(order.orderId, 'full', { 'x-thirdnod-admin-user-id': buyer.id })).status).toBe(403)
    await db.update(orderItems).set({ fulfillmentStatus: 'shipped' }).where(eq(orderItems.orderId, order.orderId))
    expect((await cancel(order.orderId, 'full')).body.error).toContain('shipped')
    expect(refundsSent()).toHaveLength(0)
  })
})

test('the wallet always matches its history', async () => {
  const order = await insertOrder({ credit: 900, createdAt: LONG_AGO() })
  await cron('stale-orders')
  const [last] = await db
    .select()
    .from(storeCreditTransactions)
    .where(and(eq(storeCreditTransactions.referenceId, order.orderId), eq(storeCreditTransactions.type, 'refund')))
    .orderBy(desc(storeCreditTransactions.createdAt))
  expect(Number(last!.balanceAfter)).toBe(await readBalance(buyer))
})
