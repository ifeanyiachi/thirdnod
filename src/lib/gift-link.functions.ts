import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, lt, sql } from 'drizzle-orm'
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
import { creditWallet } from './store-credit.functions'

function generateToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function hashClaimPassword(password: string): Promise<string> {
  const { createHash } = await import('node:crypto')
  return createHash('sha256').update(password).digest('hex')
}

async function verifyClaimPassword(password: string, hash: string): Promise<boolean> {
  const { createHash, timingSafeEqual } = await import('node:crypto')
  const candidateHash = createHash('sha256').update(password).digest('hex')
  const a = Buffer.from(candidateHash)
  const b = Buffer.from(hash)
  return a.length === b.length && timingSafeEqual(a, b)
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
  })

  return link!
}

export const getGiftLink = createServerFn({ method: 'GET' })
  .inputValidator((input: unknown) => input as { token: string })
  .handler(async ({ data }) => {
    const [link] = await db
      .select({
        id: giftLinks.id,
        token: giftLinks.token,
        orderId: giftLinks.orderId,
        status: giftLinks.status,
        hasPassword: sql<boolean>`${giftLinks.claimPasswordHash} is not null`,
        createdByUserId: giftLinks.createdByUserId,
        claimedByUserId: giftLinks.claimedByUserId,
        claimedAt: giftLinks.claimedAt,
        expiresAt: giftLinks.expiresAt,
        createdAt: giftLinks.createdAt,
      })
      .from(giftLinks)
      .where(eq(giftLinks.token, data.token))
      .limit(1)

    if (!link) throw new Error('Gift link not found')

    const [sender] = await db
      .select({ name: users.name, image: users.image })
      .from(users)
      .where(eq(users.id, link.createdByUserId))
      .limit(1)

    const items = await db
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
      .where(eq(orderItems.orderId, link.orderId))

    const [order] = await db
      .select({
        currencyCode: orders.currencyCode,
        total: orders.total,
      })
      .from(orders)
      .where(eq(orders.id, link.orderId))
      .limit(1)

    return {
      ...link,
      sender: sender ?? { name: 'Someone', image: null },
      items,
      currencyCode: order?.currencyCode ?? 'NGN',
      orderTotal: order?.total ?? '0',
    }
  })

export const validateClaimPassword = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: unknown) => input as { token: string; password: string },
  )
  .handler(async ({ data }) => {
    const [link] = await db
      .select({ claimPasswordHash: giftLinks.claimPasswordHash })
      .from(giftLinks)
      .where(eq(giftLinks.token, data.token))
      .limit(1)

    if (!link) throw new Error('Gift link not found')
    if (!link.claimPasswordHash) return { valid: true }

    const valid = verifyClaimPassword(data.password, link.claimPasswordHash)
    return { valid }
  })

export const claimGiftLink = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: unknown) =>
      input as {
        token: string
        password?: string
        shippingAddress?: { address: string; state: string; country: string }
      },
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [link] = await db
      .select()
      .from(giftLinks)
      .where(eq(giftLinks.token, data.token))
      .limit(1)

    if (!link) throw new Error('Gift link not found')
    if (link.status !== 'pending') throw new Error('Gift link already claimed or expired')
    if (link.expiresAt < new Date()) throw new Error('Gift link has expired')

    if (link.claimPasswordHash) {
      if (!data.password) throw new Error('Password required')
      if (!verifyClaimPassword(data.password, link.claimPasswordHash)) {
        throw new Error('Invalid password')
      }
    }

    const items = await db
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
      .where(eq(orderItems.orderId, link.orderId))

    const storeCreditItems = items.filter(
      (i) => i.itemType === 'store_credit' || i.productType === 'store_credit',
    )
    const physicalItems = items.filter(
      (i) => i.itemType !== 'store_credit' && i.productType !== 'store_credit',
    )

    for (const item of storeCreditItems) {
      const amount = item.storeCreditAmount
        ? Number(item.storeCreditAmount)
        : Number(item.unitPrice) * item.quantity
      if (amount > 0) {
        await creditWallet({
          userId,
          amount,
          txType: 'gift_claimed',
          referenceType: 'gift_link',
          referenceId: link.id,
          description: `Claimed gift from gift link`,
        })
      }
    }

    if (physicalItems.length > 0 && data.shippingAddress) {
      await db
        .update(orders)
        .set({
          shippingAddress: data.shippingAddress,
          updatedAt: new Date(),
        })
        .where(eq(orders.id, link.orderId))
    }

    await db
      .update(giftLinks)
      .set({
        status: 'claimed',
        claimedByUserId: userId,
        claimedAt: new Date(),
      })
      .where(eq(giftLinks.id, link.id))

    return { success: true }
  })

export async function claimGiftLinkInternal(params: {
  token: string
  claimedByUserId: string
  password?: string
  shippingAddress?: { address: string; state: string; country: string }
}) {
  const [link] = await db
    .select()
    .from(giftLinks)
    .where(eq(giftLinks.token, params.token))
    .limit(1)

  if (!link) throw new Error('Gift link not found')
  if (link.status !== 'pending') throw new Error('Gift link already claimed or expired')

  if (link.claimPasswordHash && params.password) {
    if (!verifyClaimPassword(params.password, link.claimPasswordHash)) {
      throw new Error('Invalid password')
    }
  }

  const items = await db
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
    .where(eq(orderItems.orderId, link.orderId))

  const storeCreditItems = items.filter(
    (i) => i.itemType === 'store_credit' || i.productType === 'store_credit',
  )

  for (const item of storeCreditItems) {
    const amount = item.storeCreditAmount
      ? Number(item.storeCreditAmount)
      : Number(item.unitPrice) * item.quantity
    if (amount > 0) {
      await creditWallet({
        userId: params.claimedByUserId,
        amount,
        txType: 'purchase_self',
        referenceType: 'gift_link',
        referenceId: link.id,
        description: 'Self-deposit to wallet',
      })
    }
  }

  if (items.some((i) => i.itemType !== 'store_credit' && i.productType !== 'store_credit') && params.shippingAddress) {
    await db
      .update(orders)
      .set({ shippingAddress: params.shippingAddress, updatedAt: new Date() })
      .where(eq(orders.id, link.orderId))
  }

  await db
    .update(giftLinks)
    .set({
      status: 'claimed',
      claimedByUserId: params.claimedByUserId,
      claimedAt: new Date(),
    })
    .where(eq(giftLinks.id, link.id))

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

export async function expireGiftLinks() {
  const now = new Date()

  const expired = await db
    .select({
      id: giftLinks.id,
      orderId: giftLinks.orderId,
      createdByUserId: giftLinks.createdByUserId,
    })
    .from(giftLinks)
    .where(and(eq(giftLinks.status, 'pending'), lt(giftLinks.expiresAt, now)))

  for (const link of expired) {
    await db
      .update(giftLinks)
      .set({ status: 'expired' })
      .where(eq(giftLinks.id, link.id))

    const items = await db
      .select({
        itemType: orderItems.itemType,
        storeCreditAmount: orderItems.storeCreditAmount,
        unitPrice: orderItems.unitPrice,
        quantity: orderItems.quantity,
        productType: products.productType,
      })
      .from(orderItems)
      .leftJoin(products, eq(orderItems.productId, products.id))
      .where(eq(orderItems.orderId, link.orderId))

    const storeCreditItems = items.filter(
      (i) => i.itemType === 'store_credit' || i.productType === 'store_credit',
    )

    for (const item of storeCreditItems) {
      const amount = item.storeCreditAmount
        ? Number(item.storeCreditAmount)
        : Number(item.unitPrice) * item.quantity
      if (amount > 0) {
        await creditWallet({
          userId: link.createdByUserId,
          amount,
          txType: 'refund',
          referenceType: 'gift_link_expired',
          referenceId: link.id,
          description: 'Refund from expired gift link',
        })
      }
    }
  }

  return { expiredCount: expired.length }
}
