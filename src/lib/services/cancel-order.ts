import { and, eq, inArray, lte, sql } from 'drizzle-orm'
import { db } from '../db'
import {
  discountCodes,
  discountUsage,
  inventoryStockHistory,
  orderItems,
  orders,
  payments,
  productVariants,
  products,
} from '../db/schema'
import { ORDER_HOLD_MS } from '../order-hold'
import { creditWalletInTransaction } from '../store-credit.functions'
import { isStoreCreditLine } from '../store-credit-value'

/**
 * Cancels an order nobody paid for and gives back everything it held: stock, wallet credit and the
 * discount. All of it or none, and once: of two calls, or a call and a payment arriving together,
 * only the first to get there does anything. Returns whether this call cancelled it.
 */
export async function cancelUnpaidOrder(orderId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    // The payment webhook takes these locks in the same order.
    await tx.select({ id: payments.id }).from(payments).where(eq(payments.orderId, orderId)).orderBy(payments.id).for('update')

    const [order] = await tx
      .update(orders)
      .set({ status: 'cancelled', paymentStatus: 'failed', updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.status, 'pending'),
          // 'failed' is an attempt from before failed cards were allowed another try.
          inArray(orders.paymentStatus, ['pending', 'failed']),
          // A minute's grace, in case the database's clock is ahead of the one that scheduled this.
          lte(orders.createdAt, new Date(Date.now() - ORDER_HOLD_MS + 60_000)),
        ),
      )
      .returning({
        userId: orders.userId,
        orderNumber: orders.orderNumber,
        discountCodeId: orders.discountCodeId,
        storeCreditApplied: orders.storeCreditApplied,
      })
    if (!order) return false

    await tx
      .update(payments)
      .set({ status: 'failed', updatedAt: new Date() })
      .where(and(eq(payments.orderId, orderId), eq(payments.status, 'pending')))

    await releaseOrderHolds(tx, { ...order, id: orderId }, {
      returnCredit: true,
      creditDescription: `Refund from expired order #${order.orderNumber}`,
    })
    return true
  })
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/** Gives back what an order held: stock, the discount and, unless told not to, wallet credit. Call it once. */
export async function releaseOrderHolds(
  tx: Tx,
  order: {
    id: string
    userId: string
    orderNumber: string
    discountCodeId: string | null
    storeCreditApplied: string | null
  },
  options: { returnCredit: boolean; creditDescription: string },
) {
  const items = await tx
    .select({
      productId: orderItems.productId,
      variantId: orderItems.variantId,
      quantity: orderItems.quantity,
      itemType: orderItems.itemType,
      productType: products.productType,
    })
    .from(orderItems)
    .leftJoin(products, eq(products.id, orderItems.productId))
    .where(eq(orderItems.orderId, order.id))
    .orderBy(orderItems.productId)

  for (const item of items) {
    // Store credit has no stock to give back.
    if (!item.productId || isStoreCreditLine(item)) continue

    const [updated] = await tx
      .update(products)
      .set({ stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`, updatedAt: new Date() })
      .where(eq(products.id, item.productId))
      .returning({ stockQuantity: products.stockQuantity })

    await tx.insert(inventoryStockHistory).values({
      productId: item.productId,
      variantId: item.variantId,
      quantityChange: item.quantity,
      quantityAfter: updated?.stockQuantity ?? 0,
      reason: 'return',
      referenceId: order.orderNumber,
    })

    if (item.variantId) {
      await tx
        .update(productVariants)
        .set({ stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}`, updatedAt: new Date() })
        .where(eq(productVariants.id, item.variantId))
    }
  }

  if (order.discountCodeId) {
    await tx
      .delete(discountUsage)
      .where(and(eq(discountUsage.discountCodeId, order.discountCodeId), eq(discountUsage.orderId, order.id)))
    await tx
      .update(discountCodes)
      .set({ usageCount: sql`greatest(${discountCodes.usageCount} - 1, 0)` })
      .where(eq(discountCodes.id, order.discountCodeId))
  }

  const credit = Number(order.storeCreditApplied ?? 0)
  if (credit > 0 && options.returnCredit) {
    await creditWalletInTransaction(tx, {
      userId: order.userId,
      amount: credit,
      txType: 'refund',
      referenceType: 'order',
      referenceId: order.id,
      description: options.creditDescription,
    })
  }
}
