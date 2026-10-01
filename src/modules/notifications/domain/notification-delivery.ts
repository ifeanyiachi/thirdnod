/**
 * Pure notification delivery rules. No database, provider SDK, or framework, so
 * the retry / dead-letter / replay decisions are proven without infrastructure.
 */

export type NotificationChannelName = 'in_app' | 'email'

export type DeliveryStatus =
  | 'pending'
  | 'processing'
  | 'delivered'
  | 'failed'
  | 'dead_letter'

export type DeliveryOutcome =
  | { ok: true; providerMessageId: string }
  | { ok: false; error: string }

export type DeliveryTransition = {
  status: 'delivered' | 'pending' | 'dead_letter'
  providerMessageId: string | null
  lastError: string | null
  /** When a retry becomes available again; null for terminal states. */
  availableAt: Date | null
  deliveredAt: Date | null
  attemptStatus: 'delivered' | 'failed'
}

const MAX_BACKOFF_MS = 15 * 60 * 1000

export function deliveryBackoffMs(attempts: number): number {
  return Math.min(30_000 * 2 ** Math.max(attempts - 1, 0), MAX_BACKOFF_MS)
}

/**
 * Decides the next intent state after a delivery attempt. `attempts` is the
 * count including the attempt that just ran (incremented at claim time), so a
 * failure at `attempts >= maxAttempts` is terminal.
 */
export function decideDeliveryTransition(input: {
  attempts: number
  maxAttempts: number
  outcome: DeliveryOutcome
  now: Date
}): DeliveryTransition {
  if (input.outcome.ok) {
    return {
      status: 'delivered',
      providerMessageId: input.outcome.providerMessageId,
      lastError: null,
      availableAt: null,
      deliveredAt: input.now,
      attemptStatus: 'delivered',
    }
  }

  const terminal = input.attempts >= input.maxAttempts
  return {
    status: terminal ? 'dead_letter' : 'pending',
    providerMessageId: null,
    lastError: input.outcome.error,
    availableAt: terminal ? null : new Date(input.now.getTime() + deliveryBackoffMs(input.attempts)),
    deliveredAt: null,
    attemptStatus: 'failed',
  }
}
