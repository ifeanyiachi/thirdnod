import type { ExternalPaymentProviderId } from '../../shared/payments'
import type { PaymentWebhookStatus } from '../domain/payment'

export type CommercePaymentWebhook = {
  provider: ExternalPaymentProviderId
  externalEventId: string
  eventType: string
  providerReference: string
  providerPaymentId?: string
  providerCheckoutId?: string | null
  localPaymentId?: string | null
  localOrderId?: string | null
  status: PaymentWebhookStatus
  amountMinor?: number
  amount?: string
  currency: string
  paidAt: Date | null
  metadata: Record<string, unknown>
  payload: Record<string, unknown>
  requestId?: string | null
}

export type PaymentWebhookResult = {
  duplicate: boolean
  applied: boolean
  paymentId: string | null
  orderId: string | null
  /** `late`: paid after its order was cancelled, so a refund is queued. */
  transition: 'completed' | 'late' | 'ignored' | 'unmatched'
}

export type CommerceReconciliationMismatch = {
  kind: 'unprocessed_webhook' | 'pending_order' | 'payment_order_mismatch' | 'pending_refund' | 'failed_refund'
  id: string
  detail: string
}

export type CommerceReconciliationReport = {
  checkedAt: Date
  mismatches: CommerceReconciliationMismatch[]
}

export interface CommerceRepository {
  applyPaymentWebhook(input: CommercePaymentWebhook): Promise<PaymentWebhookResult>
  reconcilePayments(input?: { olderThan?: Date }): Promise<CommerceReconciliationReport>
  recoverCompletedPayment(paymentId: string): Promise<{ queued: boolean }>
  fulfillCompletedPayment(paymentId: string): Promise<void>
}

export type CommerceApplication = {
  handlePaymentWebhook(input: CommercePaymentWebhook): Promise<PaymentWebhookResult>
  reconcilePayments(input?: { olderThan?: Date }): Promise<CommerceReconciliationReport>
  recoverCompletedPayment(paymentId: string): Promise<{ queued: boolean }>
  fulfillCompletedPayment(paymentId: string): Promise<void>
}

export type CommerceApplicationDependencies = {
  repository: CommerceRepository
}
