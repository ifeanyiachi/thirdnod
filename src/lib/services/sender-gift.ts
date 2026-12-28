import { and, eq, sql } from 'drizzle-orm'
import { db } from '../db'
import { giftLinks, orderItems, orders, payments, products, users } from '../db/schema'
import { formatGiftPassword } from '../gift-password'
import { isStoreCreditLine } from '../store-credit-value'

export type SenderGift = {
  id: string
  token: string
  status: 'pending' | 'claimed' | 'expired' | 'cancelled'
  expiresAt: Date
  /** Null once it can't be claimed, and on gifts from before passwords were made for them. */
  password: string | null
  claimedByName: string | null
}

/**
 * The gift link of an order, for the person who bought it. 'preparing' until the payment is confirmed
 * and the link is made, a moment later. Null when there is nothing to pass on: no store credit, a
 * deposit to their own wallet, or an order that fell through.
 */
export async function loadSenderGift(orderId: string, userId: string): Promise<SenderGift | 'preparing' | null> {
  const [[order], items, [deposit], [link]] = await Promise.all([
    db
      .select({ status: orders.status, paymentStatus: orders.paymentStatus })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, userId))),
    db
      .select({ itemType: orderItems.itemType, productType: products.productType })
      .from(orderItems)
      .leftJoin(products, eq(products.id, orderItems.productId))
      .where(eq(orderItems.orderId, orderId)),
    db
      .select({ id: payments.id })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), sql`${payments.providerResponse}->'metadata'->>'isSelfDeposit' is not null`))
      .limit(1),
    db
      .select({
        id: giftLinks.id,
        token: giftLinks.token,
        status: giftLinks.status,
        expiresAt: giftLinks.expiresAt,
        claimPassword: giftLinks.claimPassword,
        claimedByName: users.name,
      })
      .from(giftLinks)
      .leftJoin(users, eq(users.id, giftLinks.claimedByUserId))
      .where(and(eq(giftLinks.orderId, orderId), eq(giftLinks.createdByUserId, userId)))
      .limit(1),
  ])
  if (!order || deposit || !items.some(isStoreCreditLine)) return null

  if (!link) {
    const over = order.status === 'cancelled' || order.status === 'refunded' || order.paymentStatus === 'failed' || order.paymentStatus === 'refunded'
    return over ? null : 'preparing'
  }
  const { claimPassword, ...gift } = link
  return { ...gift, password: link.status === 'pending' && claimPassword ? formatGiftPassword(claimPassword) : null }
}
