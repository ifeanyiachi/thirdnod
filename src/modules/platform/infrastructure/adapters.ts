import { sendEmail } from '@/lib/email'
import { writeAuditLog } from '@/lib/audit'
import { storeInR2 } from '@/lib/services/storage'
import type {
  AuditPort,
  AuthContextPort,
  EmailPort,
  EventPublisher,
  IdGenerator,
  PaymentProviderPort,
  SharedPorts,
  StoragePort,
} from '../../shared/ports'
import { AppError } from '../../shared/errors'
import { asEventId } from '../../shared/ids'
import { systemClock } from '../../shared/clock'
import { createOutboxEventPublisher } from './outbox-event-publisher'

const systemIds: IdGenerator = {
  next: () => crypto.randomUUID(),
}

// Durable, replayable event publication through the transactional outbox.
const outboxEvents: EventPublisher = createOutboxEventPublisher()

const email: EmailPort = {
  send: sendEmail,
}

const storage: StoragePort = {
  async put(input) {
    return { url: await storeInR2(input.key, Buffer.from(input.data), input.contentType) }
  },
}

const audit: AuditPort = {
  async record(input) {
    await writeAuditLog({
      actorUserId: input.actorUserId ?? null,
      workspaceId: input.workspaceId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      requestId: input.requestId ?? null,
      metadata: input.metadata,
    })
  },
}

const unavailableAuth: AuthContextPort = {
  async getCurrentContext() {
    throw new AppError('DEPENDENCY_FAILURE', 'No server authentication adapter has been configured')
  },
}

const unavailablePayments: PaymentProviderPort = {
  id: 'paystack',
  async createCheckout() {
    throw new AppError('DEPENDENCY_FAILURE', 'No payment provider adapter has been configured')
  },
  verifyWebhook() {
    return false
  },
  parseWebhook() {
    throw new AppError('DEPENDENCY_FAILURE', 'No payment provider adapter has been configured')
  },
  async refund() {
    throw new AppError('DEPENDENCY_FAILURE', 'No payment provider adapter has been configured')
  },
}

export type PlatformAdapterOverrides = {
  auth?: AuthContextPort
  payments?: PaymentProviderPort
  events?: EventPublisher
}

export function createPlatformAdapters(overrides: PlatformAdapterOverrides = {}): SharedPorts {
  return {
    clock: systemClock,
    ids: systemIds,
    auth: overrides.auth ?? unavailableAuth,
    email,
    storage,
    payments: overrides.payments ?? unavailablePayments,
    audit,
    events: overrides.events ?? outboxEvents,
  }
}

export function nextEventId() {
  return asEventId(systemIds.next())
}
