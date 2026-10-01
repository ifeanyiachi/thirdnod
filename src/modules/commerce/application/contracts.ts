import type { PaymentWebhookStatus } from '../domain/payment'

export type CommercePaymentWebhook = {
  provider: 'paystack' | 'stripe'
  externalEventId: string
  eventType: string
  providerReference: string
  status: PaymentWebhookStatus
  amountMinor: number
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
  transition: 'completed' | 'failed' | 'ignored' | 'unmatched'
}

export type CommerceReconciliationMismatch = {
  kind: 'unprocessed_webhook' | 'pending_order' | 'payment_order_mismatch'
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
