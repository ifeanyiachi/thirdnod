import { and, eq, isNull, lt, sql, type SQL } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
import { enqueueOutboxEvent } from '@/lib/outbox'
import { assertVersionedEventEnvelope, createEventEnvelope } from '../../shared/events'
import { asEventId } from '../../shared/ids'
import {
  orderItems,
  orders,
  payments,
  products,
  outboxEvents,
  webhookEvents,
  wishlistItems,
} from '@/lib/db/schema'
import { createGiftLink, claimGiftLinkInternal } from '@/lib/gift-link.functions'
import { emailGiftLink } from '@/lib/services/gift-link-email'
import { publishNodForPaidOrder } from '@/lib/nod-publish'
import {
  assertPaymentAmount,
  assertPaymentAmountMajor,
  decidePaymentTransition,
  parseMajorAmountToMinor,
  type PaymentLifecycleStatus,
} from '../domain/payment'
import type {
  CommercePaymentWebhook,
  CommerceReconciliationReport,
  CommerceRepository,
  PaymentWebhookResult,
} from '../application/contracts'

type CommerceDatabase = typeof db

/** Handled in outbox-handlers.ts: refund a payment whose order was cancelled before it arrived. */
export const LATE_PAYMENT_EVENT = 'payment.late.v1'

function getStringMetadata(metadata: Record<string, unknown>, key: string) {
  return typeof metadata[key] === 'string' && metadata[key].trim().length > 0
    ? metadata[key] as string
    : undefined
}

function getBooleanMetadata(metadata: Record<string, unknown>, key: string) {
  return metadata[key] === true || metadata[key] === 'true'
}

function mergeProviderResponse(
  existing: unknown,
  payload: Record<string, unknown>,
  metadata: Record<string, unknown>,
) {
  const existingRecord = existing && typeof existing === 'object' && !Array.isArray(existing)
    ? existing as Record<string, unknown>
    : {}
  const existingMetadata = existingRecord.metadata && typeof existingRecord.metadata === 'object'
    && !Array.isArray(existingRecord.metadata)
    ? existingRecord.metadata as Record<string, unknown>
    : {}
  return {
    ...existingRecord,
    ...payload,
    metadata: { ...existingMetadata, ...metadata },
  }
}

function getRefundStatus(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const refund = (value as Record<string, unknown>).refund
  if (!refund || typeof refund !== 'object' || Array.isArray(refund)) return null
  const status = (refund as Record<string, unknown>).status
  return status === 'pending' || status === 'failed' ? status : null
}

export function createDrizzleCommerceRepository(database: CommerceDatabase): CommerceRepository {
  return {
    async applyPaymentWebhook(input: CommercePaymentWebhook): Promise<PaymentWebhookResult> {
      return database.transaction(async (tx) => {
        const [insertedReceipt] = await tx
          .insert(webhookEvents)
          .values({
            provider: input.provider,
            externalEventId: input.externalEventId,
            eventType: input.eventType,
            payload: input.payload,
          })
          .onConflictDoNothing({
            target: [webhookEvents.provider, webhookEvents.externalEventId],
          })
          .returning({ id: webhookEvents.id })

        let receiptId = insertedReceipt?.id
        if (!receiptId) {
          const [existingReceipt] = await tx
            .select({ id: webhookEvents.id, processedAt: webhookEvents.processedAt })
            .from(webhookEvents)
            .where(
              and(
                eq(webhookEvents.provider, input.provider),
                eq(webhookEvents.externalEventId, input.externalEventId),
              ),
            )
            .limit(1)

          if (!existingReceipt) {
            throw new Error('Webhook receipt disappeared during duplicate detection')
          }
          if (existingReceipt.processedAt) {
            return {
              duplicate: true,
              applied: false,
              paymentId: null,
              orderId: null,
              transition: 'ignored',
            }
          }
          receiptId = existingReceipt.id
        }

        const localPaymentId = input.localPaymentId ?? getStringMetadata(input.metadata, 'paymentId')
        const localOrderId = input.localOrderId ?? getStringMetadata(input.metadata, 'orderId')
        const providerPaymentId = input.providerPaymentId ?? input.providerReference
        const paymentProvider = input.provider
        const matchers: SQL[] = []
        if (localPaymentId) matchers.push(eq(payments.id, localPaymentId))
        if (localOrderId) matchers.push(eq(payments.orderId, localOrderId))
        if (input.providerReference) {
          matchers.push(eq(payments.externalPaymentId, input.providerReference))
        }
        if (input.providerCheckoutId) {
          matchers.push(sql`(
            ${payments.providerResponse}->>'providerCheckoutId' = ${input.providerCheckoutId}
            OR
            ${payments.providerResponse}->>'checkout_id' = ${input.providerCheckoutId}
            OR ${payments.providerResponse}->'data'->>'checkout_id' = ${input.providerCheckoutId}
          )`)
        }
        if (providerPaymentId && providerPaymentId !== input.providerReference) {
          matchers.push(eq(payments.externalPaymentId, providerPaymentId))
        }

        if (matchers.length === 0) {
          await tx
            .update(webhookEvents)
            .set({ processedAt: new Date() })
            .where(eq(webhookEvents.id, receiptId))
          return {
            duplicate: false,
            applied: false,
            paymentId: null,
            orderId: null,
            transition: 'unmatched',
          }
        }

        let payment: {
          id: string
          status: string | null
          amount: string
          currencyCode: string
          orderId: string
          providerResponse: unknown
        } | undefined
        for (const matcher of matchers) {
          const [candidate] = await tx
            .select({
              id: payments.id,
              status: payments.status,
              amount: payments.amount,
              currencyCode: payments.currencyCode,
              orderId: payments.orderId,
              providerResponse: payments.providerResponse,
            })
            .from(payments)
            .where(and(eq(payments.provider, paymentProvider), matcher))
            .for('update')
            .limit(1)
          if (candidate) {
            payment = candidate
            break
          }
        }

        if (!payment) {
          await tx
            .update(webhookEvents)
            .set({ processedAt: new Date() })
            .where(eq(webhookEvents.id, receiptId))
          return {
            duplicate: false,
            applied: false,
            paymentId: null,
            orderId: localOrderId ?? null,
            transition: 'unmatched',
          }
        }

        const orderId = payment.orderId
        // Locked after the payment, in the same order as cancelling (cancel-order.ts), so one waits
        // for the other and then sees what it did.
        const [order] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId)).for('update').limit(1)
        const externalPaymentId = input.providerPaymentId ?? input.providerReference
        const amountMinor = input.amountMinor ?? (
          input.amount ? parseMajorAmountToMinor(input.amount, input.currency || payment.currencyCode) : undefined
        )

        const transition = decidePaymentTransition(
          payment.status as PaymentLifecycleStatus,
          input.status,
          order?.status === 'cancelled',
        )

        if (transition.kind === 'complete' || transition.kind === 'late') {
          if (amountMinor === undefined) throw new Error('Payment webhook is missing an amount')
          if (input.amount) {
            assertPaymentAmountMajor({
              expectedAmount: payment.amount,
              expectedCurrency: payment.currencyCode,
              receivedAmount: input.amount,
              receivedCurrency: input.currency || payment.currencyCode,
            })
          } else {
            assertPaymentAmount({
              expectedAmount: payment.amount,
              expectedCurrency: payment.currencyCode,
              receivedAmountMinor: amountMinor,
              receivedCurrency: input.currency,
            })
          }

          await tx
            .update(payments)
            .set({
              status: 'completed',
              externalPaymentId,
              providerResponse: mergeProviderResponse(payment.providerResponse, input.payload, input.metadata),
              paidAt: input.paidAt ?? new Date(),
              updatedAt: new Date(),
            })
            .where(eq(payments.id, payment.id))
        }

        if (transition.kind === 'late') {
          await enqueueOutboxEvent(
            {
              eventType: LATE_PAYMENT_EVENT,
              aggregateType: 'payment',
              aggregateId: payment.id,
              dedupeKey: `payment:${payment.id}:late`,
              payload: { paymentId: payment.id, orderId },
              // The provider may be down for a while, and this is someone's money.
              maxAttempts: 12,
            },
            tx,
          )
        }

        if (transition.kind === 'complete') {
          await tx
            .update(orders)
            .set({
              paymentStatus: 'completed',
              status: 'confirmed',
              updatedAt: new Date(),
            })
            .where(eq(orders.id, orderId))

          const completionEvent = createEventEnvelope(
            {
              eventType: 'payment.completed.v1',
              producer: 'commerce',
              aggregateType: 'payment',
              aggregateId: payment.id,
              workspaceId: null,
              dedupeKey: `payment:${payment.id}:completed`,
              payload: {
                paymentId: payment.id,
                orderId,
                providerReference: input.providerReference,
                amountMinor: amountMinor!,
                currency: input.currency.toUpperCase(),
              },
            },
            {
              nextEventId: () => asEventId(crypto.randomUUID()),
              now: () => new Date(),
            },
          )
          assertVersionedEventEnvelope(completionEvent)
          await enqueueOutboxEvent(
            {
              eventType: completionEvent.eventType,
              aggregateType: completionEvent.aggregateType,
              aggregateId: completionEvent.aggregateId,
              dedupeKey: completionEvent.dedupeKey,
              payload: {
                ...completionEvent.payload,
                eventId: completionEvent.eventId,
                workspaceId: completionEvent.workspaceId,
                occurredAt: completionEvent.occurredAt.toISOString(),
              },
            },
            tx,
          )
        }

        await tx
          .update(webhookEvents)
          .set({ processedAt: new Date() })
          .where(eq(webhookEvents.id, receiptId))

        return {
          duplicate: false,
          applied: transition.kind === 'complete' || transition.kind === 'late',
          paymentId: payment.id,
          orderId,
          transition: transition.kind === 'complete'
            ? 'completed'
            : transition.kind === 'late'
              ? 'late'
              : 'ignored',
        }
      })
    },

    async reconcilePayments(input = {}): Promise<CommerceReconciliationReport> {
      const olderThan = input.olderThan ?? new Date(Date.now() - 30 * 60 * 1000)
      const mismatches: CommerceReconciliationReport['mismatches'] = []

      const unprocessed = await database
        .select({ id: webhookEvents.id, externalEventId: webhookEvents.externalEventId })
        .from(webhookEvents)
        .where(isNull(webhookEvents.processedAt))
        .limit(100)
      for (const row of unprocessed) {
        mismatches.push({
          kind: 'unprocessed_webhook',
          id: row.id,
          detail: `Webhook ${row.externalEventId} has no processed timestamp`,
        })
      }

      const pending = await database
        .select({ id: orders.id, orderNumber: orders.orderNumber })
        .from(orders)
        .where(and(eq(orders.paymentStatus, 'pending'), lt(orders.createdAt, olderThan)))
        .limit(100)
      for (const row of pending) {
        mismatches.push({
          kind: 'pending_order',
          id: row.id,
          detail: `Order ${row.orderNumber} is still pending after the reconciliation window`,
        })
      }

      const refundIssues = await database
        .select({ id: payments.id, providerResponse: payments.providerResponse })
        .from(payments)
        .where(and(
          lt(payments.updatedAt, olderThan),
          sql`${payments.providerResponse}->'refund'->>'status' in ('pending', 'failed')`,
        ))
        .limit(100)
      for (const row of refundIssues) {
        const status = getRefundStatus(row.providerResponse)
        if (status) {
          mismatches.push({
            kind: status === 'pending' ? 'pending_refund' : 'failed_refund',
            id: row.id,
            detail: `Payment ${row.id} has a ${status} provider refund request`,
          })
        }
      }

      const mismatchedOrders = await database
        .select({
          id: payments.id,
          orderId: payments.orderId,
          paymentStatus: payments.status,
          orderPaymentStatus: orders.paymentStatus,
        })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .where(sql`${payments.status} = 'completed' and ${orders.paymentStatus} <> 'completed'`)
        .limit(100)
      for (const row of mismatchedOrders) {
        mismatches.push({
          kind: 'payment_order_mismatch',
          id: row.id,
          detail: `Payment ${row.id} is ${row.paymentStatus} while order ${row.orderId} is ${row.orderPaymentStatus}`,
        })
      }

      return { checkedAt: new Date(), mismatches }
    },

    async recoverCompletedPayment(paymentId: string) {
      return database.transaction(async (tx) => {
        const [payment] = await tx
          .select({
            id: payments.id,
            orderId: payments.orderId,
            status: payments.status,
            externalPaymentId: payments.externalPaymentId,
            amount: payments.amount,
            currencyCode: payments.currencyCode,
          })
          .from(payments)
          .where(eq(payments.id, paymentId))
          .limit(1)

        if (!payment || payment.status !== 'completed' || !payment.externalPaymentId) {
          return { queued: false }
        }

        const dedupeKey = `payment:${payment.id}:completed`
        const [existing] = await tx
          .select({ id: outboxEvents.id })
          .from(outboxEvents)
          .where(and(eq(outboxEvents.eventType, 'payment.completed.v1'), eq(outboxEvents.dedupeKey, dedupeKey)))
          .for('update')
          .limit(1)

        if (existing) {
          await tx
            .update(outboxEvents)
            .set({
              status: 'pending',
              attempts: 0,
              availableAt: new Date(),
              leaseUntil: null,
              lastError: null,
              processedAt: null,
            })
            .where(eq(outboxEvents.id, existing.id))
          return { queued: true }
        }

        const recoveryEvent = createEventEnvelope(
          {
            eventType: 'payment.completed.v1',
            producer: 'commerce.recovery',
            aggregateType: 'payment',
            aggregateId: payment.id,
            workspaceId: null,
            dedupeKey,
            payload: {
              paymentId: payment.id,
              orderId: payment.orderId,
              providerReference: payment.externalPaymentId,
              amountMinor: Math.round(Number(payment.amount) * 100),
              currency: payment.currencyCode.toUpperCase(),
            },
          },
          {
            nextEventId: () => asEventId(crypto.randomUUID()),
            now: () => new Date(),
          },
        )
        assertVersionedEventEnvelope(recoveryEvent)
        await enqueueOutboxEvent(
          {
            eventType: recoveryEvent.eventType,
            aggregateType: recoveryEvent.aggregateType,
            aggregateId: recoveryEvent.aggregateId,
            dedupeKey: recoveryEvent.dedupeKey,
            payload: {
              ...recoveryEvent.payload,
              eventId: recoveryEvent.eventId,
              workspaceId: recoveryEvent.workspaceId,
              occurredAt: recoveryEvent.occurredAt.toISOString(),
            },
          },
          tx,
        )
        return { queued: true }
      })
    },

    async fulfillCompletedPayment(paymentId: string) {
      const [payment] = await database
        .select({
          id: payments.id,
          orderId: payments.orderId,
          userId: payments.userId,
          status: payments.status,
          providerResponse: payments.providerResponse,
          orderStatus: orders.status,
          awaitingAddress: orders.awaitingAddress,
        })
        .from(payments)
        .innerJoin(orders, eq(orders.id, payments.orderId))
        .where(eq(payments.id, paymentId))
        .limit(1)

      if (!payment || payment.status !== 'completed') return
      // Its money is on the way back (see LATE_PAYMENT_EVENT), or an admin stopped it.
      if (payment.orderStatus === 'cancelled' || payment.orderStatus === 'refunded') return

      // Normally already done by the payment webhook; a no-op once published.
      await publishNodForPaidOrder(payment.orderId)

      const items = await database
        .select({ itemType: orderItems.itemType, productType: products.productType })
        .from(orderItems)
        .leftJoin(products, eq(orderItems.productId, products.id))
        .where(eq(orderItems.orderId, payment.orderId))

      // `metadata` is ours, saved at checkout and merged with what the provider sent back.
      const response = payment.providerResponse as { data?: { metadata?: Record<string, unknown> }; metadata?: Record<string, unknown> } | null
      const metadata = { ...response?.data?.metadata, ...response?.metadata }

      const hasStoreCredit = items.some(
        (item) => item.itemType === 'store_credit' || item.productType === 'store_credit',
      )
      if (hasStoreCredit || payment.awaitingAddress) {
        const selfDeposit = getBooleanMetadata(metadata, 'isSelfDeposit')
        const giftLink = await createGiftLink({
          orderId: payment.orderId,
          createdByUserId: payment.userId,
          selfDeposit,
        })

        if (selfDeposit && giftLink.status === 'pending') {
          await claimGiftLinkInternal({
            token: giftLink.token,
            claimedByUserId: payment.userId,
          })
        }
        if (!selfDeposit) await emailGiftLink(giftLink.id)
      }

      const wishlistItemId = getStringMetadata(metadata, 'wishlistItemId')
      if (wishlistItemId) {
        await database
          .update(wishlistItems)
          .set({
            isFulfilled: true,
            fulfilledAt: new Date(),
            fulfilledByUserId: getStringMetadata(metadata, 'fulfilledByUserId') ?? null,
          })
          .where(eq(wishlistItems.id, wishlistItemId))
      }
    },
  }
}

/** Stable event ids for provider replay tests without exposing raw payloads. */
export function deriveWebhookEventId(rawBody: string, event: { data?: { id?: unknown; reference?: unknown }; event?: unknown }) {
  return event.data?.id
    ? String(event.data.id)
    : typeof event.data?.reference === 'string'
      ? `${String(event.event)}:${event.data.reference}`
      : createHash('sha256').update(rawBody).digest('hex')
}
