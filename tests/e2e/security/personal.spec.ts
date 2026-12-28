/** Who may do what in the personal product, checked against the server and not the UI. */
import { expect, test } from '@playwright/test'
import { and, eq } from 'drizzle-orm'
import sharp from 'sharp'
import { cartItems, carts, orders } from '../../../src/lib/db/schema/orders'
import { nodDeliveries } from '../../../src/lib/db/schema/nods'
import { nodRecipients, nods } from '../../../src/lib/db/schema/nods'
import { userProfileSettings } from '../../../src/lib/db/schema/profiles'
import { products } from '../../../src/lib/db/schema/shop'
import { users } from '../../../src/lib/db/schema/users'
import { wishlistItems, wishlists } from '../../../src/lib/db/schema/wishlist'
import { callServerFn, canRun, createPerson, db, requestHeaders, uuid, type Person } from './call'

test.skip(!canRun, 'needs the local CI database (db.localtest.me)')

let owner: Person
let stranger: Person

test.beforeAll(async () => {
  ;[owner, stranger] = await Promise.all([createPerson('owner'), createPerson('stranger')])
})

const EMPTY_ADDRESS = { address: '', state: '', country: '' }
const recipient = (over: Record<string, unknown> = {}) => ({
  recipientName: 'Ada',
  email: '',
  phoneNumber: '',
  isWhatsApp: false,
  instagramHandle: '',
  twitterHandle: '',
  facebookProfile: '',
  sendPhysicalCopy: false,
  physicalType: null,
  deliveryAddress: EMPTY_ADDRESS,
  ...over,
})

async function insertNod(senderId: string, status: 'draft' | 'published', contact: { email: string; phoneNumber: string }) {
  const [nod] = await db
    .insert(nods)
    .values({ senderId, messageBody: 'Thank you', status, publishedAt: status === 'published' ? new Date() : null, slug: `sec-${uuid()}` })
    .returning({ id: nods.id })
  await db.insert(nodRecipients).values({ nodId: nod!.id, recipientName: 'Ada', ...contact })
  return nod!.id
}

async function insertProduct(productType: 'physical' | 'store_credit') {
  const id = uuid()
  await db.insert(products).values({
    id,
    name: `Security ${productType}`,
    slug: `security-${id}`,
    productType,
    basePrice: '1000.00',
    status: 'active',
    stockQuantity: 5,
  } as typeof products.$inferInsert)
  return id
}

test('the helper reaches the server as the right person', async ({ request }) => {
  const mine = await callServerFn(request, owner, 'auth.functions.ts', 'getSession', { method: 'GET' })
  expect(mine.result?.user?.id).toBe(owner.id)
  const nobody = await callServerFn(request, null, 'auth.functions.ts', 'getSession', { method: 'GET' })
  expect(nobody.ok).toBe(true)
  expect(nobody.result).toBeNull()
})

test.describe('AI settings', () => {
  for (const [name, method] of [['getAiAgentSettings', 'GET'], ['upsertAiAgentSettings', 'POST'], ['testAiConnection', 'POST']] as const) {
    test(`${name} can't be called from this app`, async ({ request }) => {
      const res = await callServerFn(request, stranger, 'ai-agent.functions.ts', name, {
        method,
        data: name === 'upsertAiAgentSettings' ? { greetingMessage: 'changed by a stranger' } : undefined,
      })
      expect(res.ok, res.raw.slice(0, 200)).toBe(false)
    })
  }

  test('what the chat needs is still public', async ({ request }) => {
    const res = await callServerFn(request, null, 'ai-agent.functions.ts', 'getAiAgentVisibility', { method: 'GET' })
    expect(res.ok).toBe(true)
    expect(res.raw).not.toContain('changed by a stranger')
  })
})

test.describe("another person's nod", () => {
  const contact = { email: 'private.recipient@example.com', phoneNumber: '+2348030001111' }

  test("can't be used for a gift cart", async ({ request }) => {
    const [productId, published, draft] = await Promise.all([
      insertProduct('store_credit'),
      insertNod(owner.id, 'published', contact),
      insertNod(owner.id, 'draft', contact),
    ])
    const items = [{ productId, variantId: null, quantity: 1 }]
    for (const nodId of [published, draft]) {
      const res = await callServerFn(request, stranger, 'cart.functions.ts', 'syncNodGiftCart', { data: { nodId, items } })
      expect(res.ok).toBe(false)
      expect(await db.select().from(carts).where(eq(carts.nodId, nodId))).toHaveLength(0)
    }
  })

  test("can't be ordered for, even with a cart left from before", async ({ request }) => {
    const [productId, nodId] = await Promise.all([insertProduct('store_credit'), insertNod(owner.id, 'draft', contact)])
    const [cart] = await db.insert(carts).values({ userId: stranger.id, nodId }).returning({ id: carts.id })
    await db.insert(cartItems).values({ cartId: cart!.id, itemType: 'shop_product', productId, quantity: 1, unitPrice: '1000.00' })

    await callServerFn(request, stranger, 'order.functions.ts', 'createOrder', { data: { nodId } })
    expect(await db.select().from(orders).where(eq(orders.nodId, nodId))).toHaveLength(0)
  })

  test("doesn't give up its recipient through an order", async ({ request }) => {
    const nodId = await insertNod(owner.id, 'published', contact)
    const values = { nodId, subtotal: '1000.00', total: '1000.00', currencyCode: 'NGN', status: 'pending', paymentStatus: 'pending' } as const
    const [theirs] = await db.insert(orders).values({ ...values, userId: stranger.id, orderNumber: `S-${uuid().slice(0, 12)}` }).returning({ id: orders.id })
    const [mine] = await db.insert(orders).values({ ...values, userId: owner.id, orderNumber: `S-${uuid().slice(0, 12)}` }).returning({ id: orders.id })

    const res = await callServerFn(request, stranger, 'nod-order.functions.ts', 'getNodOrder', { method: 'GET', data: theirs!.id })
    expect(res.raw).not.toContain(contact.email)
    expect(res.raw).not.toContain(contact.phoneNumber)

    const own = await callServerFn(request, owner, 'nod-order.functions.ts', 'getNodOrder', { method: 'GET', data: mine!.id })
    expect(own.result?.email).toBe(contact.email)
  })

  test('the sender can still add gifts to their own draft', async ({ request }) => {
    const [productId, nodId] = await Promise.all([insertProduct('store_credit'), insertNod(owner.id, 'draft', contact)])
    const res = await callServerFn(request, owner, 'cart.functions.ts', 'syncNodGiftCart', {
      data: { nodId, items: [{ productId, variantId: null, quantity: 1 }] },
    })
    expect(res.error).toBeNull()
    expect(res.result).toMatchObject({ ok: true, needsDelivery: false })
  })
})

test.describe('finding people by username', () => {
  const search = (request: Parameters<typeof callServerFn>[0], query: string) =>
    callServerFn(request, stranger, 'contacts.functions.ts', 'searchUsersByUsername', { method: 'GET', data: { query } })

  test('never returns an email address', async ({ request }) => {
    const res = await search(request, owner.username)
    expect(res.result).toHaveLength(1)
    expect(res.result[0].id).toBe(owner.id)
    expect(res.raw).not.toContain(owner.email)
  })

  test("can't be used to list everyone", async ({ request }) => {
    for (const query of ['', 'o', 'ow', '%', '___']) expect((await search(request, query)).result ?? [], query).toHaveLength(0)
    // Only the start of a username matches.
    expect((await search(request, owner.username.slice(3))).result ?? []).toHaveLength(0)
  })

  test('a picked person is emailed and sees the nod, and their address stays private', async ({ request }) => {
    const sent = await callServerFn(request, stranger, 'nods.functions.ts', 'saveNod', {
      data: {
        messageBody: 'Thank you for everything',
        summary: 'Picked by username',
        customization: {},
        recipient: recipient({ recipientName: owner.name, recipientUserId: owner.id }),
        publish: true,
      },
    })
    expect(sent.error).toBeNull()
    const nodId = sent.result.nodId as string

    // No mail server here, so the attempt is recorded as failed. That it was made is the point.
    expect(await db.select().from(nodDeliveries).where(and(eq(nodDeliveries.nodId, nodId), eq(nodDeliveries.channel, 'email')))).toHaveLength(1)

    const reopened = await callServerFn(request, stranger, 'nods.functions.ts', 'getNod', { method: 'GET', data: nodId })
    expect(reopened.result?.recipient?.recipientUserId).toBe(owner.id)
    const contacts = await callServerFn(request, stranger, 'contacts.functions.ts', 'getContacts', { method: 'GET', data: {} })
    for (const res of [sent, reopened, contacts]) expect(res.raw).not.toContain(owner.email)

    const received = await callServerFn(request, owner, 'dashboard.functions.ts', 'getDashboardData', { method: 'GET' })
    expect(received.result.receivedNods.map((n: { nodId: string }) => n.nodId)).toContain(nodId)
  })
})

test('picking someone by @username in the composer', async ({ page, context }) => {
  const [name, value] = stranger.cookie.split(/=(.*)/s)
  await context.addCookies([{ name: name!, value: value!, domain: 'localhost', path: '/' }])
  await page.goto('/nods/new')
  const input = page.getByPlaceholder(/@username/).first()
  await input.fill(`@${owner.username}`)
  await page.getByRole('button', { name: new RegExp(`@${owner.username}`) }).click()
  await expect(input).toHaveValue(owner.name)
  await expect(page.locator('#delivery-email').first()).toHaveAttribute('placeholder', "We'll email their account")

  // Typing another name means another person.
  await input.fill('Someone else')
  await expect(page.locator('#delivery-email').first()).toHaveAttribute('placeholder', "We'll email them the nod")
})

test("starting a wishlist checkout doesn't show the owner's address", async ({ request }) => {
  const street = `12 Secret Street ${uuid()}`
  const productId = await insertProduct('physical')
  await db.update(users).set({ shippingAddress: { street, state: 'Lagos', country: 'Nigeria' } }).where(eq(users.id, owner.id))
  await db.insert(userProfileSettings).values({ userId: owner.id, wishlistEnabled: true })
  const [list] = await db.insert(wishlists).values({ userId: owner.id, title: 'Mine', isActive: true }).returning({ id: wishlists.id })
  const [item] = await db
    .insert(wishlistItems)
    .values({ wishlistId: list!.id, itemType: 'store', name: 'Lamp', price: '1000.00', productId })
    .returning({ id: wishlistItems.id })

  // The payment provider can't be reached here; the order is made before it is called.
  await callServerFn(request, stranger, 'wishlist.functions.ts', 'initializeWishlistPurchase', {
    data: { itemId: item!.id, callbackUrl: 'http://localhost:3100/wallet' },
  })
  const [made] = (await db.select().from(orders).where(eq(orders.userId, stranger.id))).filter((o) => JSON.stringify(o.shippingAddress ?? {}).includes(street))
  expect(made, 'the order must exist and keep the address for delivery').toBeTruthy()

  const res = await callServerFn(request, stranger, 'order.functions.ts', 'getOrder', { method: 'GET', data: made!.id })
  expect(res.error).toBeNull()
  expect(res.raw).not.toContain(street)
})

test.describe('profile photos', () => {
  const upload = (request: Parameters<typeof callServerFn>[0], buffer: Buffer, mimeType = 'image/png') =>
    callServerFn(request, stranger, 'settings.functions.ts', 'uploadProfileImage', { form: { file: { name: 'me.png', mimeType, buffer } } })

  test('files that only claim to be a PNG are refused', async ({ request }) => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>')
    const avif = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#c2553a' } }).avif().toBuffer()
    for (const file of [svg, avif]) expect((await upload(request, file)).ok).toBe(false)
  })

  test('real photos still work', async ({ request }) => {
    const image = sharp({ create: { width: 64, height: 64, channels: 3, background: '#c2553a' } })
    for (const [mimeType, buffer] of [
      ['image/png', await image.clone().png().toBuffer()],
      ['image/jpeg', await image.clone().jpeg().toBuffer()],
      ['image/webp', await image.clone().webp().toBuffer()],
    ] as const) {
      const res = await upload(request, buffer, mimeType)
      expect(res.error, mimeType).toBeNull()
      expect(res.result.publicUrl).toMatch(/\/avatars\/.+\.webp$/)
    }
  })
})

test.describe('sign-in codes', () => {
  // Password resets and email changes by code aren't offered, so guessing one must not be possible.
  for (const [path, body] of [
    ['request-password-reset', {}],
    ['reset-password', { otp: '000000', password: 'Password1' }],
    ['check-verification-otp', { otp: '000000', type: 'forget-password' }],
    ['verify-email', { otp: '000000' }],
    ['request-email-change', { newEmail: 'x@example.com' }],
    ['change-email', { newEmail: 'x@example.com', otp: '000000' }],
  ] as const) {
    test(`/email-otp/${path} is off`, async ({ request }) => {
      const res = await request.post(`/api/auth/email-otp/${path}`, { headers: requestHeaders(null), data: { email: owner.email, ...body } })
      expect(res.status()).toBe(404)
    })
  }

  test('/forget-password/email-otp is off', async ({ request }) => {
    const res = await request.post('/api/auth/forget-password/email-otp', { headers: requestHeaders(null), data: { email: owner.email } })
    expect(res.status()).toBe(404)
  })

  test("guesses at one person's code run out, whatever address they come from", async ({ request }) => {
    const target = await createPerson('otp')
    const guess = () =>
      request.post('/api/auth/sign-in/email-otp', { headers: requestHeaders(null), data: { email: target.email, otp: '000000' } })
    const statuses: number[] = []
    for (let i = 0; i < 25; i++) statuses.push((await guess()).status())
    expect(statuses[0]).not.toBe(429)
    expect(statuses.at(-1)).toBe(429)
  })
})

test("a new nod's link is short and says nothing of the message, and older links still open", async ({ request, page, context }) => {
  const message = 'Congratulations on beating your illness'
  const sent = await callServerFn(request, owner, 'nods.functions.ts', 'saveNod', {
    data: { messageBody: message, summary: '', customization: {}, publish: true, recipient: recipient() },
  })
  expect(sent.error).toBeNull()
  const { nodId, slug } = sent.result
  expect(slug).toMatch(/^[0-9a-z]{10}$/)

  const oldSlug = `congratulations-on-beating-${uuid().slice(0, 8)}`
  const [old] = await db
    .insert(nods)
    .values({ senderId: owner.id, messageBody: message, status: 'published', publishedAt: new Date(), slug: oldSlug })
    .returning({ id: nods.id })
  await db.insert(nodRecipients).values({ nodId: old!.id, recipientName: 'Ada' })

  for (const link of [slug, nodId, oldSlug, old!.id]) {
    expect(await (await request.get(`/n/${link}`)).text(), link).toContain(message)
    expect((await request.get(`/api/og/${link}`)).headers()['content-type'], link).toContain('image/')
  }

  // Opened by its long address, it is still shared by its short one.
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto(`/n/${nodId}`)
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /copy/i }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(new RegExp(`/n/${slug}$`))
})
