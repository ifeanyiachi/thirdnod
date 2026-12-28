import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, desc, lt, gt, ne, sql } from 'drizzle-orm'
import { db } from './db'
import {
  giftLinks,
  orders,
  orderItems,
  products,
  productImages,
  users,
  platformSettings,
} from './db/schema'
import { ensureSession } from './auth.functions'
import { getClientIp, isRateLimited, rateLimit } from './rate-limit'
import { creditWalletInTransaction } from './store-credit.functions'
import { isStoreCreditLine, storeCreditValue } from './store-credit-value'

function generateToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function getNodeCrypto() {
  return import('node:crypto')
}

export async function hashClaimPassword(password: string): Promise<string> {
  const { randomBytes } = await getNodeCrypto()
  const salt = randomBytes(16)
  const derivedKey = await deriveClaimPassword(password, salt, 16384, 8, 1)
  return [
    'scrypt',
    '16384',
    '8',
    '1',
    salt.toString('base64url'),
    derivedKey.toString('base64url'),
  ].join('$')
}

async function deriveClaimPassword(
  password: string,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
): Promise<Buffer> {
  const { scrypt: nodeScrypt } = await getNodeCrypto()
  return new Promise((resolve, reject) => {
    nodeScrypt(password, salt, 32, { N, r, p, maxmem: 32 * 1024 * 1024 }, (error, derivedKey) => {
      if (error) reject(error)
      else resolve(derivedKey)
    })
  })
}

export async function verifyClaimPassword(
  password: string,
  hash: string,
): Promise<boolean> {
  const { createHash, timingSafeEqual } = await getNodeCrypto()
  const parts = hash.split('$')
  if (parts.length === 6 && parts[0] === 'scrypt') {
    const [, n, r, p, encodedSalt, encodedHash] = parts
    const salt = Buffer.from(encodedSalt!, 'base64url')
    const expected = Buffer.from(encodedHash!, 'base64url')
    const actual = await deriveClaimPassword(
      password,
      salt,
      Number(n),
      Number(r),
      Number(p),
    )
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  }

  // Existing links use the original SHA-256 format. Keep them claimable while
  // all newly-created links use scrypt above.
  const legacyHash = createHash('sha256').update(password).digest('hex')
  const expected = Buffer.from(hash)
  const actual = Buffer.from(legacyHash)
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

async function getExpiryDays(): Promise<number> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_link_expiry_days'))
    .limit(1)
  const val = row?.value as { days?: number } | undefined
  return val?.days ?? 90
}

export async function createGiftLink(params: {
  orderId: string
  createdByUserId: string
  claimPasswordHash?: string
}) {
  // Fulfillment is an outbox consumer and may be replayed after a crash. A
  // single order must therefore resolve to the same gift link on every run.
  const [existing] = await db
    .select({
      id: giftLinks.id,
      token: giftLinks.token,
      status: giftLinks.status,
      expiresAt: giftLinks.expiresAt,
      createdAt: giftLinks.createdAt,
    })
    .from(giftLinks)
    .where(eq(giftLinks.orderId, params.orderId))
    .limit(1)
  if (existing) return existing

  const token = generateToken()
  const expiryDays = await getExpiryDays()
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + expiryDays)

  const [link] = await db
    .insert(giftLinks)
    .values({
      token,
      orderId: params.orderId,
      createdByUserId: params.createdByUserId,
      claimPasswordHash: params.claimPasswordHash ?? null,
      expiresAt,
    })
    .returning({
      id: giftLinks.id,
      token: giftLinks.token,
      status: giftLinks.status,
      expiresAt: giftLinks.expiresAt,
      createdAt: giftLinks.createdAt,
    })

  const { scheduleEvent } = await import('./event-queue')
  await scheduleEvent('gift_link_expiry', expiresAt, {
    giftLinkId: link!.id,
    dedupeKey: link!.id,
  }, 3, link!.id)

  return link!
}

const TOO_MANY_TRIES = 'Too many tries. Please try again later.'
const HOUR_MS = 60 * 60_000

const tokenSchema = z.string().min(1).max(64)

/**
 * The gift a link opens. Wrong links are counted per visitor, and past the limit even a right one is
 * refused, so links can't be found by trying them. Opening a real gift never counts: many people
 * can share one address.
 */
async function findGiftLink(token: string) {
  const wrongLinks = { name: 'gift-link-wrong', key: getClientIp(getRequestHeaders()), limit: 30, windowMs: HOUR_MS }
  if (await isRateLimited(wrongLinks)) throw new Error(TOO_MANY_TRIES)

  const [link] = await db.select().from(giftLinks).where(eq(giftLinks.token, token)).limit(1)
  if (link) return link

  // Someone guessing from many addresses only shows in the total. It is reported, not blocked:
  // blocking would let them stop everyone from claiming.
  const [, everyone] = await Promise.all([
    rateLimit(wrongLinks),
    rateLimit({ name: 'gift-link-wrong-total', key: 'all', limit: 500, windowMs: HOUR_MS }),
  ])
  if (everyone.ok && everyone.remaining === 0) {
    console.error('[gift-links] 500 wrong gift links in an hour: someone may be guessing them')
  }
  throw new Error('Gift link not found')
}

async function loadGiftContents(orderId: string) {
  const [items, [order]] = await Promise.all([
    db
      .select({
        id: orderItems.id,
        itemType: orderItems.itemType,
        productId: orderItems.productId,
        productName: products.name,
        productSlug: products.slug,
        imageUrl: productImages.imageUrl,
        quantity: orderItems.quantity,
        unitPrice: orderItems.unitPrice,
        totalPrice: orderItems.totalPrice,
        storeCreditAmount: orderItems.storeCreditAmount,
        fulfillmentStatus: orderItems.fulfillmentStatus,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .leftJoin(
        productImages,
        and(
          eq(productImages.productId, products.id),
          eq(productImages.isPrimary, true),
        ),
      )
      .where(and(eq(orderItems.orderId, orderId), ne(orderItems.itemType, 'physical_nod'))),
    db.select({ currencyCode: orders.currencyCode }).from(orders).where(eq(orders.id, orderId)).limit(1),
  ])
  return { items, currencyCode: order?.currencyCode ?? 'NGN' }
}

export const getGiftLink = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const link = await findGiftLink(data.token)
    const hasPassword = !!link.claimPasswordHash

    const [[sender], contents] = await Promise.all([
      db.select({ name: users.name }).from(users).where(eq(users.id, link.createdByUserId)).limit(1),
      // What's inside a protected gift comes with the right password (validateClaimPassword).
      link.status === 'pending' && !hasPassword ? loadGiftContents(link.orderId) : null,
    ])

    return {
      status: link.status,
      expiresAt: link.expiresAt,
      hasPassword,
      senderName: sender?.name ?? 'Someone',
      contents,
    }
  })

/** Counted per gift, however many people or addresses the guesses come from. */
async function limitPasswordGuesses(token: string) {
  const { createHash } = await getNodeCrypto()
  // The token opens the gift, so it isn't written down here as it is.
  const key = createHash('sha256').update(token).digest('hex')
  const { ok } = await rateLimit({ name: 'gift-password', key, limit: 10, windowMs: HOUR_MS })
  if (!ok) throw new Error('Too many attempts. Please try again in an hour.')
}

export const validateClaimPassword = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ token: tokenSchema, password: z.string().max(200) }).parse(input))
  .handler(async ({ data }) => {
    const link = await findGiftLink(data.token)
    if (link.status !== 'pending') throw new Error('Gift link already claimed or expired')

    if (link.claimPasswordHash) {
      await limitPasswordGuesses(data.token)
      if (!(await verifyClaimPassword(data.password, link.claimPasswordHash))) return { valid: false as const }
    }
    return { valid: true as const, contents: await loadGiftContents(link.orderId) }
  })

/** The sender adds, changes or (with null) removes the password on a gift nobody has claimed yet. */
export const setGiftPassword = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) =>
    z.object({ giftLinkId: z.uuid(), password: z.string().trim().min(4).max(100).nullable() }).parse(input),
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const claimPasswordHash = data.password === null ? null : await hashClaimPassword(data.password)
    const [updated] = await db
      .update(giftLinks)
      .set({ claimPasswordHash })
      .where(
        and(
          eq(giftLinks.id, data.giftLinkId),
          eq(giftLinks.createdByUserId, session.user.id),
          eq(giftLinks.status, 'pending'),
          gt(giftLinks.expiresAt, new Date()),
        ),
      )
      .returning({ id: giftLinks.id })
    if (!updated) throw new Error('This gift has already been claimed or has expired')
    return { hasPassword: claimPasswordHash !== null }
  })

export const claimGiftLink = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: unknown) =>
      z
        .object({
          token: tokenSchema,
          password: z.string().max(200).optional(),
          shippingAddress: z
            .object({ address: z.string().max(500), state: z.string().max(120), country: z.string().max(120) })
            .optional(),
        })
        .parse(input),
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id
    const { ok } = await rateLimit({ name: 'gift-claim', key: userId, limit: 20, windowMs: HOUR_MS })
    if (!ok) throw new Error(TOO_MANY_TRIES)
    await findGiftLink(data.token)
    if (data.password) await limitPasswordGuesses(data.token)

    await db.transaction(async (tx) => {
      const [link] = await tx
        .select()
        .from(giftLinks)
        .where(eq(giftLinks.token, data.token))
        .for('update')
        .limit(1)

      if (!link) throw new Error('Gift link not found')
      if (link.status !== 'pending') throw new Error('Gift link already claimed or expired')
      if (link.expiresAt < new Date()) throw new Error('Gift link has expired')

      if (link.claimPasswordHash) {
        if (!data.password) throw new Error('Password required')
        if (!(await verifyClaimPassword(data.password, link.claimPasswordHash))) {
          throw new Error('Invalid password')
        }
      }

      const [claimed] = await tx
        .update(giftLinks)
        .set({
          status: 'claimed',
          claimedByUserId: userId,
          claimedAt: new Date(),
        })
        .where(
          and(
            eq(giftLinks.id, link.id),
            eq(giftLinks.status, 'pending'),
            gt(giftLinks.expiresAt, new Date()),
          ),
        )
        .returning({ id: giftLinks.id, orderId: giftLinks.orderId })

      if (!claimed) throw new Error('Gift link already claimed or expired')

      const items = await tx
        .select({
          id: orderItems.id,
          itemType: orderItems.itemType,
          productId: orderItems.productId,
          storeCreditAmount: orderItems.storeCreditAmount,
          unitPrice: orderItems.unitPrice,
          quantity: orderItems.quantity,
          productType: products.productType,
        })
        .from(orderItems)
        .leftJoin(products, eq(orderItems.productId, products.id))
        .where(eq(orderItems.orderId, claimed.orderId))

      const storeCreditItems = items.filter(
        (i) => i.itemType === 'store_credit' || i.productType === 'store_credit',
      )
      const physicalItems = items.filter(
        // The copy of the nod goes to its own address; it isn't part of the gift.
        (i) => i.itemType !== 'store_credit' && i.itemType !== 'physical_nod' && i.productType !== 'store_credit',
      )

      for (const item of storeCreditItems) {
        const amount = storeCreditValue(item)
        if (amount > 0) {
          await creditWalletInTransaction(tx, {
            userId,
            amount,
            txType: 'gift_claimed',
            referenceType: 'gift_link_item',
            referenceId: item.id,
            description: `Claimed gift from gift link`,
          })
        }
      }

      if (physicalItems.length > 0 && data.shippingAddress) {
        await tx
          .update(orders)
          .set({ shippingAddress: data.shippingAddress, updatedAt: new Date() })
          .where(eq(orders.id, claimed.orderId))
      }
    })

    return { success: true }
  })

export async function claimGiftLinkInternal(params: {
  token: string
  claimedByUserId: string
  password?: string
  shippingAddress?: { address: string; state: string; country: string }
}) {
  await db.transaction(async (tx) => {
    const [link] = await tx
      .select()
      .from(giftLinks)
      .where(eq(giftLinks.token, params.token))
      .for('update')
      .limit(1)

    if (!link) throw new Error('Gift link not found')
    if (link.status !== 'pending') throw new Error('Gift link already claimed or expired')
    if (link.expiresAt < new Date()) throw new Error('Gift link has expired')

    if (link.claimPasswordHash) {
      if (!params.password) throw new Error('Password required')
      if (!(await verifyClaimPassword(params.password, link.claimPasswordHash))) {
        throw new Error('Invalid password')
      }
    }

    const [claimed] = await tx
      .update(giftLinks)
      .set({
        status: 'claimed',
        claimedByUserId: params.claimedByUserId,
        claimedAt: new Date(),
      })
      .where(
        and(
          eq(giftLinks.id, link.id),
          eq(giftLinks.status, 'pending'),
          gt(giftLinks.expiresAt, new Date()),
        ),
      )
      .returning({ id: giftLinks.id, orderId: giftLinks.orderId })

    if (!claimed) throw new Error('Gift link already claimed or expired')

    const items = await tx
      .select({
        id: orderItems.id,
        itemType: orderItems.itemType,
        productId: orderItems.productId,
        storeCreditAmount: orderItems.storeCreditAmount,
        unitPrice: orderItems.unitPrice,
        quantity: orderItems.quantity,
        productType: products.productType,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .where(eq(orderItems.orderId, claimed.orderId))

    const storeCreditItems = items.filter(
      (i) => i.itemType === 'store_credit' || i.productType === 'store_credit',
    )

    for (const item of storeCreditItems) {
      const amount = storeCreditValue(item)
      if (amount > 0) {
        await creditWalletInTransaction(tx, {
          userId: params.claimedByUserId,
          amount,
          txType: 'purchase_self',
          referenceType: 'gift_link_item',
          referenceId: item.id,
          description: 'Self-deposit to wallet',
        })
      }
    }

    if (items.some((i) => i.itemType !== 'store_credit' && i.itemType !== 'physical_nod' && i.productType !== 'store_credit') && params.shippingAddress) {
      await tx
        .update(orders)
        .set({ shippingAddress: params.shippingAddress, updatedAt: new Date() })
        .where(eq(orders.id, claimed.orderId))
    }
  })

  return { success: true }
}

export const getUserGiftLinks = createServerFn({ method: 'GET' })
  .inputValidator(
    (input: unknown) => input as { page?: number; pageSize?: number },
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const page = data.page ?? 1
    const pageSize = Math.min(data.pageSize ?? 20, 50)
    const offset = (page - 1) * pageSize

    const [countResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(giftLinks)
      .where(eq(giftLinks.createdByUserId, session.user.id))

    const links = await db
      .select({
        id: giftLinks.id,
        token: giftLinks.token,
        status: giftLinks.status,
        expiresAt: giftLinks.expiresAt,
        claimedAt: giftLinks.claimedAt,
        createdAt: giftLinks.createdAt,
        orderTotal: orders.total,
        currencyCode: orders.currencyCode,
        claimedByName: users.name,
        hasPassword: sql<boolean>`${giftLinks.claimPasswordHash} is not null`,
      })
      .from(giftLinks)
      .innerJoin(orders, eq(giftLinks.orderId, orders.id))
      .leftJoin(users, eq(giftLinks.claimedByUserId, users.id))
      .where(eq(giftLinks.createdByUserId, session.user.id))
      .orderBy(desc(giftLinks.createdAt))
      .limit(pageSize)
      .offset(offset)

    return {
      links,
      total: countResult?.count ?? 0,
      page,
      pageSize,
    }
  })

/** Returns the credit of gifts nobody claimed in time. Each link is settled once, however often this runs. */
export async function expireGiftLinks() {
  const due = await db
    .select({ id: giftLinks.id })
    .from(giftLinks)
    .where(and(eq(giftLinks.status, 'pending'), lt(giftLinks.expiresAt, new Date())))

  let expiredCount = 0
  for (const { id } of due) {
    await db.transaction(async (tx) => {
      // Someone may be claiming it right now: whoever changes the status first settles it.
      const [link] = await tx
        .update(giftLinks)
        .set({ status: 'expired' })
        .where(and(eq(giftLinks.id, id), eq(giftLinks.status, 'pending')))
        .returning({ orderId: giftLinks.orderId, createdByUserId: giftLinks.createdByUserId })
      if (!link) return
      expiredCount++

      const items = await tx
        .select({
          id: orderItems.id,
          itemType: orderItems.itemType,
          storeCreditAmount: orderItems.storeCreditAmount,
          unitPrice: orderItems.unitPrice,
          quantity: orderItems.quantity,
          productType: products.productType,
        })
        .from(orderItems)
        .leftJoin(products, eq(orderItems.productId, products.id))
        .where(eq(orderItems.orderId, link.orderId))

      for (const item of items.filter(isStoreCreditLine)) {
        const amount = storeCreditValue(item)
        if (amount <= 0) continue
        await creditWalletInTransaction(tx, {
          userId: link.createdByUserId,
          amount,
          txType: 'refund',
          referenceType: 'gift_link_expired_item',
          referenceId: item.id,
          description: 'Refund from expired gift link',
        })
      }
    })
  }

  return { expiredCount }
}
