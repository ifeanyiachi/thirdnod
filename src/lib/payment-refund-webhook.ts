import { and, eq, or, sql } from 'drizzle-orm'
import { db } from './db'
import { orders, payments } from './db/schema'
import { currencyExponent, parseMajorAmountToMinor } from '@/modules/commerce/domain/payment'
import { restoreStoreCredit, type ReclaimedCredit } from './services/reclaim-store-credit'
import type { NormalizedPaymentRefundWebhook } from '@/modules/shared/payments'

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function formatMinorAmount(minor: number, currency: string) {
  const exponent = currencyExponent(currency)
  if (exponent === 0) return String(minor)
  const divisor = 10 ** exponent
  return `${Math.floor(minor / divisor)}.${String(minor % divisor).padStart(exponent, '0')}`
}

function getStoredRefund(value: unknown, providerRefundId: string) {
  const response = asRecord(value)
  const history = Array.isArray(response.refunds) ? response.refunds : []
  const refund = history.find((item) => asRecord(item).providerRefundId === providerRefundId)
    ?? response.refund
  const refundRecord = asRecord(refund)
  return {
    status: refundRecord.status,
    // One we had no answer to is recorded as failed, without an id, and may turn out to have worked.
    isThisRefund: refundRecord.providerRefundId === providerRefundId,
    requestedAmount: typeof refundRecord.requestedAmount === 'string' ? refundRecord.requestedAmount : null,
    reason: typeof refundRecord.reason === 'string' ? refundRecord.reason : '',
  }
}

export async function applyPaymentRefundWebhook(input: NormalizedPaymentRefundWebhook) {
  return db.transaction(async (tx) => {
    const matchers = [
      sql`${payments.providerResponse}->'refund'->>'providerRefundId' = ${input.providerRefundId}`,
      sql`${payments.providerResponse}->'refunds' @> ${JSON.stringify([{ providerRefundId: input.providerRefundId }])}::jsonb`,
    ]
    if (input.providerPaymentId) matchers.push(eq(payments.externalPaymentId, input.providerPaymentId))

    const [payment] = await tx
      .select({
        id: payments.id,
        orderId: payments.orderId,
        status: payments.status,
        amount: payments.amount,
        currencyCode: payments.currencyCode,
        refundAmount: payments.refundAmount,
        providerResponse: payments.providerResponse,
      })
      .from(payments)
      .where(and(eq(payments.provider, input.provider), or(...matchers)))
      .for('update')
      .limit(1)

    if (!payment) return { applied: false, paymentId: null }

    const storedRefund = getStoredRefund(payment.providerResponse, input.providerRefundId)
    if (!storedRefund.requestedAmount) return { applied: false, paymentId: payment.id }
    // Both are final. Repeats of a failure must not give credit back twice.
    if (storedRefund.status === 'succeeded' || (storedRefund.status === 'failed' && storedRefund.isThisRefund)) {
      return { applied: false, paymentId: payment.id }
    }

    const currentResponse = asRecord(payment.providerResponse)
    const currentHistory = Array.isArray(currentResponse.refunds)
      ? currentResponse.refunds.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
      : []
    const currentRefund = asRecord(currentHistory.find((item) => item.providerRefundId === input.providerRefundId) ?? currentResponse.refund)
    const nextRefund = {
      ...currentRefund,
      status: input.status,
      providerRefundId: input.providerRefundId,
      ...(input.status === 'succeeded' ? { amount: storedRefund.requestedAmount, completedAt: new Date().toISOString() } : {}),
      ...(input.status === 'failed' ? { error: 'Provider rejected the refund', failedAt: new Date().toISOString() } : {}),
      response: input.payload,
    }

    const historyIndex = currentHistory.findIndex((item) => item.providerRefundId === input.providerRefundId)
    const nextHistory = [...currentHistory]
    if (historyIndex >= 0) nextHistory[historyIndex] = nextRefund
    else nextHistory.push(nextRefund)
    const nextResponse = { ...currentResponse, refund: nextRefund, refunds: nextHistory }

    if (input.status === 'failed' && currentRefund.reclaimed) {
      await restoreStoreCredit(tx, currentRefund.reclaimed as ReclaimedCredit)
    }

    if (input.status !== 'succeeded') {
      await tx
        .update(payments)
        .set({ providerResponse: nextResponse, updatedAt: new Date() })
        .where(eq(payments.id, payment.id))
      return { applied: true, paymentId: payment.id }
    }

    const currency = input.currency ?? payment.currencyCode
    const totalMinor = parseMajorAmountToMinor(payment.amount, payment.currencyCode)
    const alreadyRefundedMinor = payment.refundAmount
      ? parseMajorAmountToMinor(payment.refundAmount, payment.currencyCode)
      : 0
    const refundMinor = parseMajorAmountToMinor(storedRefund.requestedAmount, currency)
    const refundedMinor = Math.min(totalMinor, alreadyRefundedMinor + refundMinor)
    const fullyRefunded = refundedMinor === totalMinor
    const now = new Date()

    await tx
      .update(payments)
      .set({
        refundAmount: formatMinorAmount(refundedMinor, payment.currencyCode),
        refundReason: storedRefund.reason || undefined,
        status: fullyRefunded ? 'refunded' : 'partially_refunded',
        refundedAt: fullyRefunded ? now : null,
        providerResponse: nextResponse,
        updatedAt: now,
      })
      .where(eq(payments.id, payment.id))

    await tx
      .update(orders)
      .set({
        ...(fullyRefunded
          ? { status: 'refunded' as const, paymentStatus: 'refunded' as const }
          : { paymentStatus: 'partially_refunded' as const }),
        updatedAt: now,
      })
      .where(eq(orders.id, payment.orderId))

    return { applied: true, paymentId: payment.id }
  })
}
