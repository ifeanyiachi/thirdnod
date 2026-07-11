import { createFileRoute } from '@tanstack/react-router'
import { eq, and, sql, lt } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  orders,
  orderItems,
  payments,
  products,
  productVariants,
  inventoryStockHistory,
  discountCodes,
  discountUsage,
} from '@/lib/db/schema'
import { creditWallet } from '@/lib/store-credit.functions'

export const Route = createFileRoute('/api/cron/stale-orders')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await expireStaleOrders()
        return Response.json(result)
      },
    },
  },
})

async function expireStaleOrders() {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000)

  const staleOrders = await db
    .select({
      id: orders.id,
      userId: orders.userId,
      orderNumber: orders.orderNumber,
      discountCodeId: orders.discountCodeId,
      storeCreditApplied: orders.storeCreditApplied,
    })
    .from(orders)
    .innerJoin(
      payments,
      and(eq(payments.orderId, orders.id), eq(payments.status, 'pending')),
    )
    .where(
      and(
        eq(orders.status, 'pending'),
        eq(orders.paymentStatus, 'pending'),
        lt(orders.createdAt, cutoff),
      ),
    )

  let expired = 0

  for (const staleOrder of staleOrders) {
    await db.transaction(async (tx) => {
      const items = await tx
        .select({
          productId: orderItems.productId,
          variantId: orderItems.variantId,
          quantity: orderItems.quantity,
        })
        .from(orderItems)
        .where(eq(orderItems.orderId, staleOrder.id))

      for (const item of items) {
        if (!item.productId) continue

        const [updated] = await tx
          .update(products)
          .set({
            stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(products.id, item.productId))
          .returning({ stockQuantity: products.stockQuantity })

        await tx.insert(inventoryStockHistory).values({
          productId: item.productId,
          variantId: item.variantId,
          quantityChange: item.quantity,
          quantityAfter: updated?.stockQuantity ?? 0,
          reason: 'return',
          referenceId: staleOrder.orderNumber,
        })

        if (item.variantId) {
          await tx
            .update(productVariants)
            .set({
              stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}`,
              updatedAt: new Date(),
            })
            .where(eq(productVariants.id, item.variantId))
        }
      }

      if (staleOrder.discountCodeId) {
        await tx
          .delete(discountUsage)
          .where(
            and(
              eq(discountUsage.discountCodeId, staleOrder.discountCodeId),
              eq(discountUsage.orderId, staleOrder.id),
            ),
          )
        await tx
          .update(discountCodes)
          .set({ usageCount: sql`greatest(${discountCodes.usageCount} - 1, 0)` })
          .where(eq(discountCodes.id, staleOrder.discountCodeId))
      }

      await tx
        .update(payments)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(and(eq(payments.orderId, staleOrder.id), eq(payments.status, 'pending')))

      await tx
        .update(orders)
        .set({
          status: 'cancelled',
          paymentStatus: 'failed',
          updatedAt: new Date(),
        })
        .where(eq(orders.id, staleOrder.id))
    })

    const creditApplied = Number(staleOrder.storeCreditApplied ?? 0)
    if (creditApplied > 0) {
      await creditWallet({
        userId: staleOrder.userId,
        amount: creditApplied,
        txType: 'refund',
        referenceType: 'order',
        referenceId: staleOrder.id,
        description: `Refund from expired order #${staleOrder.orderNumber}`,
      })
    }

    expired++
  }

  return { expired, timestamp: new Date().toISOString() }
}
