import { and, eq, sql } from 'drizzle-orm'
import { db } from '../db'
import { giftLinks, orderItems, orders, payments, products, users } from '../db/schema'
import { formatGiftPassword } from '../gift-password'
import { giftStatus, type GiftStatus } from '../gift-status'
import { isStoreCreditLine } from '../store-credit-value'
import { loadPasswordSends, type PasswordSend } from './gift-password-send'

export type SenderGift = {
  id: string
  token: string
  status: GiftStatus
  expiresAt: Date
  /** Null once it can't be claimed, and on gifts from before passwords were made for them. */
  password: string | null
  claimedByName: string | null
  /** We emailed the recipient the link. */
  emailed: boolean
  /** The recipient adds the delivery address when they claim it. */
  needsAddress: boolean
  /** Null when it wasn't sent with a nod, so we don't know who it is for. */
  passwordSend: PasswordSend | null
}

/**
 * The gift link of an order, for the person who bought it. 'preparing' until the payment is confirmed
 * and the link is made, a moment later. Null when there is nothing to pass on: nothing to claim, a
 * deposit to their own wallet, or an order that fell through.
 */
export async function loadSenderGift(orderId: string, userId: string): Promise<SenderGift | 'preparing' | null> {
  const [[order], items, [deposit], [link]] = await Promise.all([
    db
      .select({ status: orders.status, paymentStatus: orders.paymentStatus, awaitingAddress: orders.awaitingAddress, nodId: orders.nodId })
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
        linkEmailedAt: giftLinks.linkEmailedAt,
        claimedByName: users.name,
      })
      .from(giftLinks)
      .leftJoin(users, eq(users.id, giftLinks.claimedByUserId))
      .where(and(eq(giftLinks.orderId, orderId), eq(giftLinks.createdByUserId, userId)))
      .limit(1),
  ])
  if (!order || deposit) return null

  if (!link) {
    if (!order.awaitingAddress && !items.some(isStoreCreditLine)) return null
    const over = order.status === 'cancelled' || order.status === 'refunded' || order.paymentStatus === 'failed' || order.paymentStatus === 'refunded'
    return over ? null : 'preparing'
  }
  const { claimPassword, linkEmailedAt, ...gift } = link
  const status = giftStatus(link.status, order)
  return {
    ...gift,
    status,
    password: status === 'pending' && claimPassword ? formatGiftPassword(claimPassword) : null,
    emailed: !!linkEmailedAt,
    needsAddress: order.awaitingAddress,
    passwordSend: (await loadPasswordSends([{ id: link.id, nodId: order.nodId }])).get(link.id) ?? null,
  }
}
