import type {
  CommerceApplication,
  CommerceApplicationDependencies,
} from './contracts'

export function createCommerceApplication(
  dependencies: CommerceApplicationDependencies,
): CommerceApplication {
  return {
    handlePaymentWebhook(input) {
      return dependencies.repository.applyPaymentWebhook(input)
    },

    reconcilePayments(input) {
      return dependencies.repository.reconcilePayments(input)
    },

    recoverCompletedPayment(paymentId) {
      return dependencies.repository.recoverCompletedPayment(paymentId)
    },

    async fulfillCompletedPayment(paymentId) {
      // Fulfillment is deliberately delegated to the repository boundary. It
      // is called by the payment.completed.v1 consumer and is safe to replay.
      await dependencies.repository.fulfillCompletedPayment(paymentId)
    },
  }
}
