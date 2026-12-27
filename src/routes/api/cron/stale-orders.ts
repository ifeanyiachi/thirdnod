import { createFileRoute } from '@tanstack/react-router'
import { and, eq, inArray, lte } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { orders } from '@/lib/db/schema'
import { ORDER_HOLD_MS } from '@/lib/order-hold'
import { cancelUnpaidOrder } from '@/lib/services/cancel-order'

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

/** Backup for the stale_order_check event each order schedules. */
async function expireStaleOrders() {
  const stale = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.status, 'pending'),
        inArray(orders.paymentStatus, ['pending', 'failed']),
        lte(orders.createdAt, new Date(Date.now() - ORDER_HOLD_MS)),
      ),
    )

  let expired = 0
  let failed = 0
  for (const { id } of stale) {
    try {
      if (await cancelUnpaidOrder(id)) expired++
    } catch (error) {
      // One order that can't be cancelled mustn't keep the rest from it.
      failed++
      console.error('[stale-orders]', id, error)
    }
  }

  return { expired, failed, timestamp: new Date().toISOString() }
}
