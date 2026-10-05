export type { PaymentProvider, PaymentProviderPort, StoragePort } from '../shared/ports'
export type {
  ExternalPaymentProviderId,
  NormalizedPaymentStatus,
  NormalizedPaymentWebhook,
  PaymentProviderId,
} from '../shared/payments'
export {
  createPaymentProviderConfiguration,
  createPaymentProviderRegistry,
  type PaymentProviderConfiguration,
  type PaymentProviderEnvironmentInput,
  type PaymentProviderFactory,
  type PaymentProviderRegistry,
} from './infrastructure/payment-provider-registry'
export {
  createBachsPaymentProvider,
  verifyBachsSignature,
} from './infrastructure/bachs-provider'
export type { UserId, WorkspaceId } from '../shared/ids'
export type {
  CommerceApplication,
  CommercePaymentWebhook,
  CommerceReconciliationReport,
  PaymentWebhookResult,
} from './application/contracts'

export type CommerceCommandContext = {
  actorUserId: import('../shared/ids').UserId
  workspaceId: import('../shared/ids').WorkspaceId | null
}
