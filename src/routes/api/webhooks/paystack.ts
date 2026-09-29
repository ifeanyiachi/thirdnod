import { createFileRoute } from '@tanstack/react-router'
import { createHash, createHmac, timingSafeEqual } from 'crypto'
import { eq, and } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  orders,
  orderItems,
  payments,
  products,
  webhookEvents,
  wishlistItems,
} from '@/lib/db/schema'
import { createGiftLink, claimGiftLinkInternal } from '@/lib/gift-link.functions'
import { writeAuditLog } from '@/lib/audit'
import { getRequestId } from '@/lib/api-v1'
import { recordOperationalMetric } from '@/lib/operational-metrics'

function verifySignature(body: string, signature: string, secret: string): boolean {
  const hash = createHmac('sha512', secret).update(body).digest('hex')
  const a = Buffer.from(hash)
  const b = Buffer.from(signature)
  return a.length === b.length && timingSafeEqual(a, b)
}

async function handleChargeSuccess(data: {
  reference: string
  amount: number
  currency: string
  status: string
  paid_at: string
  metadata?: { orderId?: string; claimPasswordHash?: string; isSelfDeposit?: boolean; wishlistItemId?: string; fulfilledByUserId?: string }
}) {
  const orderId = data.metadata?.orderId
  if (!orderId) return

  await db.transaction(async (tx) => {
    const [payment] = await tx
      .select({
        id: payments.id,
        status: payments.status,
        amount: payments.amount,
        currencyCode: payments.currencyCode,
      })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), eq(payments.provider, 'paystack')))
      .for('update')
      .limit(1)

    if (!payment || payment.status === 'completed') return

    const webhookAmount = String((data.amount / 100).toFixed(2))
    const webhookCurrency = data.currency.toUpperCase()
    if (payment.amount !== webhookAmount || payment.currencyCode.toUpperCase() !== webhookCurrency) {
      console.error(
        `Payment amount mismatch for order ${orderId}: expected ${payment.amount} ${payment.currencyCode}, got ${webhookAmount} ${webhookCurrency}`,
      )
      return
    }

    await tx
      .update(payments)
      .set({
        status: 'completed',
        externalPaymentId: data.reference,
        paidAt: new Date(data.paid_at),
        updatedAt: new Date(),
      })
      .where(eq(payments.id, payment.id))

    await tx
      .update(orders)
      .set({
        paymentStatus: 'completed',
        status: 'confirmed',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId))
  })

  const items = await db
    .select({
      itemType: orderItems.itemType,
      productType: products.productType,
    })
    .from(orderItems)
    .leftJoin(products, eq(orderItems.productId, products.id))
    .where(eq(orderItems.orderId, orderId))

  const hasStoreCredit = items.some(
    (i) => i.itemType === 'store_credit' || i.productType === 'store_credit',
  )

  if (hasStoreCredit) {
    const [order] = await db
      .select({ userId: orders.userId })
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1)

    if (order) {
      const giftLink = await createGiftLink({
        orderId,
        createdByUserId: order.userId,
        claimPasswordHash: data.metadata?.claimPasswordHash,
      })

      if (data.metadata?.isSelfDeposit) {
        await claimGiftLinkInternal({
          token: giftLink.token,
          claimedByUserId: order.userId,
        })
      }
    }
  }

  if (data.metadata?.wishlistItemId) {
    await db
      .update(wishlistItems)
      .set({
        isFulfilled: true,
        fulfilledAt: new Date(),
        fulfilledByUserId: data.metadata.fulfilledByUserId ?? null,
      })
      .where(eq(wishlistItems.id, data.metadata.wishlistItemId))
  }
}

export const Route = createFileRoute('/api/webhooks/paystack')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const requestId = getRequestId(request)
        const startedAt = Date.now()
        const secret = process.env.PAYSTACK_WEBHOOK_SECRET
        if (!secret) {
          return new Response('Webhook not configured', { status: 500 })
        }

        const signature = request.headers.get('x-paystack-signature')
        if (!signature) {
          return new Response('Missing signature', { status: 401 })
        }

        const body = await request.text()
        if (!verifySignature(body, signature, secret)) {
          return new Response('Invalid signature', { status: 401 })
        }

        const event = JSON.parse(body) as { event: string; data: Record<string, unknown> & { id?: string } }

        const externalEventId = event.data.id
          ? String(event.data.id)
          : typeof event.data.reference === 'string'
            ? `${event.event}:${event.data.reference}`
            : createHash('sha256').update(body).digest('hex')

        const [receipt] = await db
          .insert(webhookEvents)
          .values({
            provider: 'paystack',
            externalEventId,
            eventType: event.event,
            payload: event,
          })
          .onConflictDoNothing({
            target: [webhookEvents.provider, webhookEvents.externalEventId],
          })
          .returning({ id: webhookEvents.id })

        if (!receipt) {
          await recordOperationalMetric({
            module: 'commerce',
            metric: 'payment_webhook_duration_ms',
            value: Date.now() - startedAt,
            metadata: { duplicate: true },
          })
          return new Response('OK', { status: 200, headers: { 'x-request-id': requestId } })
        }

        if (event.event === 'charge.success') {
          await handleChargeSuccess(event.data as Parameters<typeof handleChargeSuccess>[0])
        }

        await db
          .update(webhookEvents)
          .set({ processedAt: new Date() })
          .where(eq(webhookEvents.id, receipt.id))

        await writeAuditLog({
          action: 'payment.webhook.received',
          resourceType: 'paystack_event',
          resourceId: externalEventId,
          requestId,
          metadata: { eventType: event.event },
        })

        await recordOperationalMetric({
          module: 'commerce',
          metric: 'payment_webhook_duration_ms',
          value: Date.now() - startedAt,
          metadata: { duplicate: false, eventType: event.event },
        })

        return new Response('OK', { status: 200, headers: { 'x-request-id': requestId } })
      },
    },
  },
})
