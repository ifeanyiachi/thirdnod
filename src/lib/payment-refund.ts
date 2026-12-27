import { and, eq } from 'drizzle-orm'
import { db } from './db'
import { orders, payments } from './db/schema'
import { getPaymentProvider } from './payment-provider'
import {
  orderStoreCreditValue,
  reclaimStoreCredit,
  RefundRefusedError,
  type ReclaimedCredit,
} from './services/reclaim-store-credit'
import {
  currencyExponent,
  parseMajorAmountToMinor,
} from '@/modules/commerce/domain/payment'

type RefundStatus = 'pending' | 'succeeded' | 'failed'

type StoredRefund = {
  status: RefundStatus
  providerRefundId: string | null
  requestedAmount: string
  amount: string | null
  reason: string
  requestedAt: string
  completedAt?: string
  failedAt?: string
  error?: string
  response?: Record<string, unknown>
  reclaimed?: ReclaimedCredit | null
}

export type PaymentRefundResult = {
  paymentId: string
  orderId: string
  provider: string
  providerRefundId: string | null
  status: RefundStatus
  amount: string
  remainingAmount: string
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function readStoredRefund(value: unknown): StoredRefund | null {
  const refund = asRecord(asRecord(value).refund)
  if (
    (refund.status !== 'pending' && refund.status !== 'succeeded' && refund.status !== 'failed')
    || typeof refund.requestedAmount !== 'string'
  ) return null

  return {
    status: refund.status,
    providerRefundId: typeof refund.providerRefundId === 'string' ? refund.providerRefundId : null,
    requestedAmount: refund.requestedAmount,
    amount: typeof refund.amount === 'string' ? refund.amount : null,
    reason: typeof refund.reason === 'string' ? refund.reason : '',
    requestedAt: typeof refund.requestedAt === 'string' ? refund.requestedAt : new Date(0).toISOString(),
    completedAt: typeof refund.completedAt === 'string' ? refund.completedAt : undefined,
    failedAt: typeof refund.failedAt === 'string' ? refund.failedAt : undefined,
    error: typeof refund.error === 'string' ? refund.error : undefined,
    response: asRecord(refund.response),
  }
}

function formatMinorAmount(minor: number, currency: string) {
  const exponent = currencyExponent(currency)
  if (exponent === 0) return String(minor)
  const divisor = 10 ** exponent
  return `${Math.floor(minor / divisor)}.${String(minor % divisor).padStart(exponent, '0')}`
}

function mergeRefundResponse(existing: unknown, refund: StoredRefund) {
  const current = asRecord(existing)
  const history = Array.isArray(current.refunds)
    ? current.refunds.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object' && !Array.isArray(item)))
    : []
  const index = refund.providerRefundId
    ? history.findIndex((item) => item.providerRefundId === refund.providerRefundId)
    : -1
  if (index >= 0) history[index] = refund
  else history.push(refund)
  return { ...current, refund, refunds: history }
}

/**
 * Refunds the provider is known to have made. One that got no answer isn't counted, so trying it
 * again repeats the same request instead of paying twice.
 */
function countProviderRefunds(providerResponse: unknown): number {
  const history = asRecord(providerResponse).refunds
  return Array.isArray(history) ? history.filter((item) => typeof asRecord(item).providerRefundId === 'string').length : 0
}

/** Whether a refund of this payment is done or on its way. */
export function isRefundUnderway(payment: { status: string | null; providerResponse: unknown }): boolean {
  return payment.status === 'refunded' || readStoredRefund(payment.providerResponse)?.status === 'pending'
}

/**
 * Requests a provider refund while keeping the local payment refundable until
 * the provider accepts the request. A pending provider response is recorded
 * so a second admin action cannot issue a duplicate refund.
 */
export async function requestPaymentRefund(input: {
  orderId: string
  paymentId: string
  amount?: string | null
  reason: string
}): Promise<PaymentRefundResult> {
  const reason = input.reason.trim()
  if (!reason) throw new Error('Refund reason is required')

  const result = await db.transaction(async (tx) => {
    const [payment] = await tx
      .select({
        id: payments.id,
        orderId: payments.orderId,
        provider: payments.provider,
        externalPaymentId: payments.externalPaymentId,
        amount: payments.amount,
        currencyCode: payments.currencyCode,
        status: payments.status,
        refundAmount: payments.refundAmount,
        providerResponse: payments.providerResponse,
      })
      .from(payments)
      .where(and(eq(payments.id, input.paymentId), eq(payments.orderId, input.orderId)))
      .for('update')
      .limit(1)

    if (!payment) throw new Error('Payment does not belong to this order')
    if (payment.provider !== 'paystack' && payment.provider !== 'bachs') {
      throw new Error('Internal payments cannot be refunded through a provider')
    }
    if (payment.status !== 'completed' && payment.status !== 'partially_refunded') {
      throw new Error('Only completed payments can be refunded')
    }
    if (!payment.externalPaymentId) throw new Error('Payment is missing its provider reference')

    const storedRefund = readStoredRefund(payment.providerResponse)
    if (storedRefund?.status === 'pending') {
      throw new Error('A refund request is already pending with the provider')
    }

    const totalMinor = parseMajorAmountToMinor(payment.amount, payment.currencyCode)
    const alreadyRefundedMinor = payment.refundAmount
      ? parseMajorAmountToMinor(payment.refundAmount, payment.currencyCode)
      : 0
    const remainingMinor = totalMinor - alreadyRefundedMinor
    if (remainingMinor <= 0) throw new Error('Payment has no refundable balance')

    const requestedMinor = input.amount === null || input.amount === undefined || input.amount.trim() === ''
      ? remainingMinor
      : parseMajorAmountToMinor(input.amount, payment.currencyCode)
    if (requestedMinor <= 0 || requestedMinor > remainingMinor) {
      throw new Error('Refund amount exceeds the remaining refundable balance')
    }

    const requestedAmount = formatMinorAmount(requestedMinor, payment.currencyCode)
    const provider = await getPaymentProvider(payment.provider)
    const requestedAt = new Date().toISOString()

    // Goods can be refunded freely. Anything past their share is money paid for store credit.
    const storeCredit = await orderStoreCreditValue(tx, payment.orderId)
    const goodsMinor = totalMinor - Math.round(storeCredit * 10 ** currencyExponent(payment.currencyCode))
    const includesStoreCredit = storeCredit > 0 && alreadyRefundedMinor + requestedMinor > goodsMinor

    let providerResult: Awaited<ReturnType<typeof provider.refund>>
    let reclaimed: ReclaimedCredit | null
    try {
      // Its own step, so a refund the provider turns down also undoes taking the credit back.
      ;({ providerResult, reclaimed } = await tx.transaction(async (step) => ({
        reclaimed: includesStoreCredit ? await reclaimStoreCredit(step, payment.orderId, storeCredit) : null,
        providerResult: await provider.refund({
          providerPaymentId: payment.externalPaymentId!,
          amount: requestedAmount,
          currency: payment.currencyCode,
          reason,
          idempotencyKey: `refund:${payment.id}:${countProviderRefunds(payment.providerResponse)}`,
        }),
      })))
    } catch (error) {
      if (error instanceof RefundRefusedError) throw error
      const message = error instanceof Error ? error.message : 'Provider refund failed'
      const now = new Date()
      const refund: StoredRefund = {
        status: 'failed',
        providerRefundId: null,
        requestedAmount,
        amount: null,
        reason,
        requestedAt,
        failedAt: now.toISOString(),
        error: message,
      }
      await tx
        .update(payments)
        .set({
          providerResponse: mergeRefundResponse(payment.providerResponse, refund),
          updatedAt: now,
        })
        .where(eq(payments.id, payment.id))
      return { failed: true as const, error: message }
    }

    const now = new Date()
    const refund: StoredRefund = {
      status: providerResult.status,
      providerRefundId: providerResult.providerRefundId,
      requestedAmount,
      amount: providerResult.status === 'succeeded' ? requestedAmount : null,
      reason,
      requestedAt,
      ...(providerResult.status === 'succeeded' ? { completedAt: now.toISOString() } : {}),
      response: { status: providerResult.status, providerRefundId: providerResult.providerRefundId },
      reclaimed,
    }

    if (providerResult.status === 'succeeded') {
        const refundedMinor = alreadyRefundedMinor + requestedMinor
        const fullyRefunded = refundedMinor === totalMinor
        await tx
          .update(payments)
          .set({
            refundAmount: formatMinorAmount(refundedMinor, payment.currencyCode),
            refundReason: reason,
            refundedAt: fullyRefunded ? now : payment.status === 'partially_refunded' ? undefined : null,
            status: fullyRefunded ? 'refunded' : 'partially_refunded',
            providerResponse: mergeRefundResponse(payment.providerResponse, refund),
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

        return {
          paymentId: payment.id,
          orderId: payment.orderId,
          provider: payment.provider,
          providerRefundId: providerResult.providerRefundId,
          status: providerResult.status,
          amount: requestedAmount,
          remainingAmount: formatMinorAmount(remainingMinor - requestedMinor, payment.currencyCode),
        }
    }

      await tx
        .update(payments)
        .set({
          providerResponse: mergeRefundResponse(payment.providerResponse, refund),
          updatedAt: now,
        })
        .where(eq(payments.id, payment.id))

    return {
      paymentId: payment.id,
      orderId: payment.orderId,
      provider: payment.provider,
      providerRefundId: providerResult.providerRefundId,
      status: providerResult.status,
      amount: requestedAmount,
      remainingAmount: formatMinorAmount(remainingMinor, payment.currencyCode),
    }
  })

  if ('failed' in result) throw new Error(result.error)
  return result
}

export function getPaymentRefundVisibility(providerResponse: unknown) {
  const refund = readStoredRefund(providerResponse)
  return {
    refundStatus: refund?.status ?? null,
    refundProviderId: refund?.providerRefundId ?? null,
    lastProviderError: refund?.error ?? null,
  }
}
