import { z } from 'zod/v4'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { eq, and, desc, inArray, lt, gt, ne, sql } from 'drizzle-orm'
import { db } from './db'
import {
  giftLinks,
  nodDeliveries,
  orders,
  orderItems,
  products,
  productImages,
  users,
  payments,
  platformSettings,
} from './db/schema'
import { ensureSession, getSession } from './auth.functions'
import { formatGiftPassword, GIFT_PASSWORD_LENGTH, readGiftPassword } from './gift-password'
import { findByLink } from './link-guesses'
import { TOO_MANY_TRIES } from './link-tries'
import { readPhone } from './phone'
import { rateLimit } from './rate-limit'
import { generateCode } from './slug'
import { creditWalletInTransaction } from './store-credit.functions'
import { isStoreCreditLine, storeCreditValue } from './store-credit-value'
import { isRefundUnderway } from './payment-refund'
import { giftStatus } from './gift-status'
import { returnUnclaimedOrder } from './services/unclaimed-order'
import { SAVED_ADDRESS_COUNTRY, UNKNOWN_ADDRESS_COUNTRY } from './unknown-address'

async function getNodeCrypto() {
  return import('node:crypto')
}

// Pages import this file, so its plain server helpers are server-only: otherwise the browser keeps
// everything they import (node:crypto, the payment providers) and its JavaScript fails to start.
export const hashClaimPassword = createServerOnlyFn(async (password: string): Promise<string> => {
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
})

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

export const verifyClaimPassword = createServerOnlyFn(async (
  password: string,
  hash: string,
): Promise<boolean> => {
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
})

async function getExpiryDays(): Promise<number> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'gift_link_expiry_days'))
    .limit(1)
  const val = row?.value as { days?: number } | undefined
  return val?.days ?? 30
}

async function makeClaimPassword() {
  const claimPassword = generateCode(GIFT_PASSWORD_LENGTH)
  return { claimPassword, claimPasswordHash: await hashClaimPassword(claimPassword) }
}

/** As typed for passwords people chose themselves, else read as one we made. */
async function passwordMatches(typed: string, hash: string): Promise<boolean> {
  return (await verifyClaimPassword(typed, hash)) || (await verifyClaimPassword(readGiftPassword(typed), hash))
}

export const createGiftLink = createServerOnlyFn(async (params: {
  orderId: string
  createdByUserId: string
  /** The buyer's own wallet: claimed for them straight away, so nobody needs a password. */
  selfDeposit?: boolean
}) => {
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

  const token = generateCode()
  const expiryDays = await getExpiryDays()
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + expiryDays)

  const [link] = await db
    .insert(giftLinks)
    .values({
      token,
      orderId: params.orderId,
      createdByUserId: params.createdByUserId,
      ...(params.selfDeposit ? {} : await makeClaimPassword()),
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
})

const HOUR_MS = 60 * 60_000

const tokenSchema = z.string().min(1).max(64)

async function findGiftLink(token: string) {
  const link = await findByLink('gift', async () => (await db.select().from(giftLinks).where(eq(giftLinks.token, token)).limit(1))[0])
  if (!link) throw new Error('Gift link not found')
  return link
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
    db.select({ currencyCode: orders.currencyCode, awaitingAddress: orders.awaitingAddress }).from(orders).where(eq(orders.id, orderId)).limit(1),
  ])
  return { items, currencyCode: order?.currencyCode ?? 'NGN', needsAddress: !!order?.awaitingAddress }
}

export const getGiftLink = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => z.object({ token: tokenSchema }).parse(input))
  .handler(async ({ data }) => {
    const link = await findGiftLink(data.token)
    const hasPassword = !!link.claimPasswordHash
    const [order] = await db
      .select({ status: orders.status, awaitingAddress: orders.awaitingAddress })
      .from(orders)
      .where(eq(orders.id, link.orderId))
    const status = giftStatus(link.status, order)

    const session = await getSession()
    const [[sender], contents, [passwordSent], [viewer]] = await Promise.all([
      db.select({ name: users.name }).from(users).where(eq(users.id, link.createdByUserId)).limit(1),
      // What's inside a protected gift comes with the right password (validateClaimPassword).
      status === 'pending' && !hasPassword ? loadGiftContents(link.orderId) : null,
      db
        .select({ channel: nodDeliveries.channel })
        .from(nodDeliveries)
        .where(and(eq(nodDeliveries.giftLinkId, link.id), eq(nodDeliveries.awaitingReply, false), inArray(nodDeliveries.status, ['sent', 'delivered'])))
        .orderBy(desc(nodDeliveries.createdAt))
        .limit(1),
      session
        ? db.select({ address: users.shippingAddress, phone: users.whatsappNumber }).from(users).where(eq(users.id, session.user.id)).limit(1)
        : [],
    ])

    return {
      status,
      expiresAt: link.expiresAt,
      hasPassword,
      senderName: sender?.name ?? 'Someone',
      contents,
      /** How we sent the password, when its sender had us do it. */
      passwordSentBy: passwordSent ? (passwordSent.channel === 'whatsapp' ? ('whatsapp' as const) : ('email' as const)) : null,
      /** The viewer's own, to start the address form with. */
      savedAddress: viewer?.address ?? null,
      savedPhone: viewer?.phone ?? null,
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
      if (!(await passwordMatches(data.password, link.claimPasswordHash))) return { valid: false as const }
    }
    return { valid: true as const, contents: await loadGiftContents(link.orderId) }
  })

/** A new password for a gift nobody has claimed yet. The old one stops working. */
export const resetGiftPassword = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ giftLinkId: z.uuid() }).parse(input))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const password = await makeClaimPassword()
    const [updated] = await db
      .update(giftLinks)
      .set(password)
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
    // Any message with the old one is out of date, so the sender is offered to send this one.
    await db.delete(nodDeliveries).where(eq(nodDeliveries.giftLinkId, updated.id))
    return { password: formatGiftPassword(password.claimPassword) }
  })

/** Sends the password to the nod's recipient, for a sender who'd rather not do it themselves. */
export const sendGiftPasswordForMe = createServerFn({ method: 'POST' })
  .inputValidator((input: unknown) => z.object({ giftLinkId: z.uuid(), via: z.enum(['whatsapp', 'email']) }).parse(input))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const { sendGiftPassword } = await import('./services/gift-password-send')
    return sendGiftPassword(data.giftLinkId, session.user.id, data.via)
  })

export const claimGiftLink = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: unknown) =>
      z
        .object({
          token: tokenSchema,
          password: z.string().max(200).optional(),
          shippingAddress: z
            .object({
              address: z.string().trim().min(5).max(500),
              state: z.string().trim().min(1).max(120),
              phone: z.string().max(40).optional(),
            })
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

      const [order] = await tx
        .select({ status: orders.status, awaitingAddress: orders.awaitingAddress })
        .from(orders)
        .where(eq(orders.id, link.orderId))
        .for('update')
      if (giftStatus(link.status, order) === 'cancelled') throw new Error('This gift was cancelled')

      if (link.claimPasswordHash) {
        if (!data.password) throw new Error('Password required')
        if (!(await passwordMatches(data.password, link.claimPasswordHash))) {
          throw new Error('Invalid password')
        }
      }
      if (order?.awaitingAddress && !data.shippingAddress) throw new Error('Add the address to deliver it to')
      const phone = readPhone(data.shippingAddress?.phone ?? '')
      if (order?.awaitingAddress && !phone) throw new Error('Enter a valid phone number for the courier to call')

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

      // Only when the sender didn't know it: an address they gave isn't the claimer's to change.
      if (order?.awaitingAddress && data.shippingAddress) {
        await tx
          .update(orders)
          .set({
            shippingAddress: { ...data.shippingAddress, phone, country: UNKNOWN_ADDRESS_COUNTRY },
            awaitingAddress: false,
            updatedAt: new Date(),
          })
          .where(eq(orders.id, claimed.orderId))
        // The page tells them it is kept for their next gifts.
        await tx
          .update(users)
          .set({
            shippingAddress: { street: data.shippingAddress.address, state: data.shippingAddress.state, country: SAVED_ADDRESS_COUNTRY },
            updatedAt: new Date(),
          })
          .where(eq(users.id, userId))
      }
    })

    return { success: true }
  })

export const claimGiftLinkInternal = createServerOnlyFn(async (params: {
  token: string
  claimedByUserId: string
  password?: string
  shippingAddress?: { address: string; state: string; country: string }
}) => {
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
})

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
        claimPassword: giftLinks.claimPassword,
        linkEmailedAt: giftLinks.linkEmailedAt,
        orderStatus: orders.status,
        awaitingAddress: orders.awaitingAddress,
        nodId: orders.nodId,
      })
      .from(giftLinks)
      .innerJoin(orders, eq(giftLinks.orderId, orders.id))
      .leftJoin(users, eq(giftLinks.claimedByUserId, users.id))
      .where(eq(giftLinks.createdByUserId, session.user.id))
      .orderBy(desc(giftLinks.createdAt))
      .limit(pageSize)
      .offset(offset)

    const { loadPasswordSends } = await import('./services/gift-password-send')
    const passwordSends = await loadPasswordSends(links)

    return {
      links: links.map(({ claimPassword, linkEmailedAt, orderStatus, awaitingAddress, nodId: _nodId, ...link }) => {
        const status = giftStatus(link.status, { status: orderStatus, awaitingAddress })
        return {
          ...link,
          status,
          password: status === 'pending' && claimPassword ? formatGiftPassword(claimPassword) : null,
          emailed: !!linkEmailedAt,
          needsAddress: awaitingAddress,
          passwordSend: passwordSends.get(link.id) ?? null,
        }
      }),
      total: countResult?.count ?? 0,
      page,
      pageSize,
    }
  })

/**
 * Returns the value of gifts nobody claimed in time: the store credit, or for goods still waiting for
 * an address, everything that was paid. Each link is settled once, however often this runs.
 */
export const expireGiftLinks = createServerOnlyFn(async () => {
  const due = await db
    .select({ id: giftLinks.id, orderId: giftLinks.orderId, awaitingAddress: orders.awaitingAddress })
    .from(giftLinks)
    .innerJoin(orders, eq(orders.id, giftLinks.orderId))
    .where(and(eq(giftLinks.status, 'pending'), lt(giftLinks.expiresAt, new Date())))

  let expiredCount = 0
  for (const { id, orderId, awaitingAddress } of due) {
    await db.transaction(async (tx) => {
      // Refunds take these locks in the same order: payments, link, order.
      const paid = awaitingAddress
        ? await tx.select().from(payments).where(eq(payments.orderId, orderId)).orderBy(payments.id).for('update')
        : []
      // Its money is already moving. The next run settles whatever is left.
      if (paid.some((p) => p.status !== 'refunded' && isRefundUnderway(p))) return

      // Someone may be claiming it right now: whoever changes the status first settles it.
      const [link] = await tx
        .update(giftLinks)
        .set({ status: 'expired' })
        .where(and(eq(giftLinks.id, id), eq(giftLinks.status, 'pending')))
        .returning({ orderId: giftLinks.orderId, createdByUserId: giftLinks.createdByUserId })
      if (!link) return
      expiredCount++

      if (awaitingAddress) {
        await returnUnclaimedOrder(tx, link.orderId, paid)
        return
      }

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
})
