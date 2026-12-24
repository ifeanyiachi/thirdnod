import { and, eq, lte, sql } from 'drizzle-orm'
import { db } from './db'
import { outboxConsumers, outboxEvents, type OutboxPayload } from './db/schema'
import { bookQueueWake } from './queue-wake'

const MAX_BACKOFF_MS = 30 * 60 * 1000
const OUTBOX_ALERT_AGE_MS = 15 * 60 * 1000

// The single in-process worker that drains the outbox. Recorded in the consumer
// ledger so replay is idempotent per consumer and future fan-out can add more.
const OUTBOX_CONSUMER = 'inprocess-worker'

async function recordConsumerOutcome(outboxEventId: string, status: 'completed' | 'failed', error?: string) {
  await db
    .insert(outboxConsumers)
    .values({ outboxEventId, consumer: OUTBOX_CONSUMER, status, error: error ?? null })
    .onConflictDoNothing({ target: [outboxConsumers.outboxEventId, outboxConsumers.consumer] })
}

export type OutboxEventInput = {
  eventType: string
  aggregateType?: string
  aggregateId?: string
  dedupeKey?: string
  payload: OutboxPayload
  maxAttempts?: number
}

export type OutboxDatabase = Pick<typeof db, 'insert' | 'select'>

/**
 * Add the outbox row with the business transaction. Pass a Drizzle
 * transaction as the second argument so the domain write and the event are
 * committed or rolled back together.
 */
export async function enqueueOutboxEvent(
  input: OutboxEventInput,
  database: OutboxDatabase = db,
) {
  const [event] = await database
    .insert(outboxEvents)
    .values({
      ...input,
      dedupeKey: input.dedupeKey ?? null,
      aggregateType: input.aggregateType ?? null,
      aggregateId: input.aggregateId ?? null,
      maxAttempts: input.maxAttempts ?? 5,
    })
    .onConflictDoNothing({
      target: [outboxEvents.eventType, outboxEvents.dedupeKey],
    })
    .returning({ id: outboxEvents.id })

  if (event) return event.id

  if (!input.dedupeKey) throw new Error('Outbox insert did not return an id')

  const [existing] = await database
    .select({ id: outboxEvents.id })
    .from(outboxEvents)
    .where(
      and(
        eq(outboxEvents.eventType, input.eventType),
        eq(outboxEvents.dedupeKey, input.dedupeKey),
      ),
    )
    .limit(1)

  if (!existing) throw new Error(`Outbox event ${input.eventType}/${input.dedupeKey} was not created`)
  return existing.id
}

type OutboxHandler = (payload: OutboxPayload) => Promise<void>
const handlers = new Map<string, OutboxHandler>()

export function registerOutboxHandler(eventType: string, handler: OutboxHandler) {
  handlers.set(eventType, handler)
}

type ClaimedOutboxEvent = {
  id: string
  eventType: string
  payload: OutboxPayload
  attempts: number
  maxAttempts: number
}

async function recoverAbandonedOutbox() {
  const now = new Date()
  const recovered = await db
    .update(outboxEvents)
    .set({
      status: 'pending',
      leaseUntil: null,
      availableAt: now,
      lastError: sql`coalesce(${outboxEvents.lastError}, 'Outbox worker lease expired')`,
    })
    .where(
      and(
        eq(outboxEvents.status, 'processing'),
        lte(outboxEvents.leaseUntil, now),
        sql`${outboxEvents.attempts} < ${outboxEvents.maxAttempts}`,
      ),
    )
    .returning({ id: outboxEvents.id })

  const deadLettered = await db
    .update(outboxEvents)
    .set({
      status: 'dead_letter',
      leaseUntil: null,
      lastError: sql`coalesce(${outboxEvents.lastError}, 'Outbox worker lease expired after maximum attempts')`,
    })
    .where(
      and(
        eq(outboxEvents.status, 'processing'),
        lte(outboxEvents.leaseUntil, now),
        sql`${outboxEvents.attempts} >= ${outboxEvents.maxAttempts}`,
      ),
    )
    .returning({ id: outboxEvents.id })

  return { recovered: recovered.length, deadLettered: deadLettered.length }
}

async function claimOutboxEvents(batchSize: number): Promise<ClaimedOutboxEvent[]> {
  const result = await db.execute(sql`
    WITH candidates AS (
      SELECT id
      FROM outbox_events
      WHERE status = 'pending'
        AND available_at <= now()
      ORDER BY available_at, id
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    )
    UPDATE outbox_events e
    SET
      status = 'processing',
      attempts = e.attempts + 1,
      lease_until = now() + interval '5 minutes',
      last_started_at = now()
    FROM candidates
    WHERE e.id = candidates.id
    RETURNING e.id, e.event_type, e.payload, e.attempts, e.max_attempts
  `)

  return toRows(result).map((row) => ({
    id: String(row.id),
    eventType: String(row.event_type),
    payload: (row.payload ?? {}) as OutboxPayload,
    attempts: Number(row.attempts),
    maxAttempts: Number(row.max_attempts),
  }))
}

// The neon-http driver returns a pg-style result object ({ rows, rowCount, ... })
// from db.execute(), not an iterable. Read .rows (falling back to an array
// result for other drivers) so claimed rows are not silently dropped.
function toRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[]
  const rows = (result as { rows?: unknown }).rows
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []
}

export async function processOutboxQueue(batchSize = 50) {
  const recovery = await recoverAbandonedOutbox()
  const events = await claimOutboxEvents(batchSize)
  let processed = 0
  let failed = 0
  let deadLettered = recovery.deadLettered

  for (const event of events) {
    const handler = handlers.get(event.eventType)
    if (!handler) {
      // Unknown event type is a permanent contract error; retrying cannot
      // register the handler, so dead-letter immediately.
      const message = `No outbox handler registered for ${event.eventType}`
      await db
        .update(outboxEvents)
        .set({ status: 'dead_letter', lastError: message, leaseUntil: null })
        .where(and(eq(outboxEvents.id, event.id), eq(outboxEvents.status, 'processing')))
      await recordConsumerOutcome(event.id, 'failed', message)
      failed++
      deadLettered++
      continue
    }
    try {
      await handler(event.payload)
      await db
        .update(outboxEvents)
        .set({ status: 'completed', processedAt: new Date(), leaseUntil: null })
        .where(and(eq(outboxEvents.id, event.id), eq(outboxEvents.status, 'processing')))
      await recordConsumerOutcome(event.id, 'completed')
      processed++
    } catch (error) {
      const terminal = event.attempts >= event.maxAttempts
      const message = error instanceof Error ? error.message : 'Unknown error'
      const delay = Math.min(30_000 * 2 ** Math.max(event.attempts - 1, 0), MAX_BACKOFF_MS)
      await db
        .update(outboxEvents)
        .set({
          status: terminal ? 'dead_letter' : 'pending',
          availableAt: terminal ? undefined : new Date(Date.now() + delay),
          lastError: message,
          leaseUntil: null,
        })
        .where(and(eq(outboxEvents.id, event.id), eq(outboxEvents.status, 'processing')))
      if (terminal) await recordConsumerOutcome(event.id, 'failed', message)
      else await bookQueueWake(`outbox-${event.id}-retry-${event.attempts}`, new Date(Date.now() + delay))
      failed++
      if (terminal) deadLettered++
    }
  }

  const metrics = await getOutboxMetrics()
  if (metrics.oldestPendingAgeMs > OUTBOX_ALERT_AGE_MS || metrics.deadLetter > 0) {
    console.error('[queue.alert]', {
      queue: 'outbox_events',
      oldestPendingAgeMs: metrics.oldestPendingAgeMs,
      deadLetter: metrics.deadLetter,
      pending: metrics.pending,
    })
  }

  return { processed, failed, deadLettered, recovered: recovery.recovered, metrics }
}

export async function getOutboxMetrics() {
  const [row] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${outboxEvents.status} = 'pending')::int`,
      processing: sql<number>`count(*) filter (where ${outboxEvents.status} = 'processing')::int`,
      failed: sql<number>`count(*) filter (where ${outboxEvents.status} = 'failed')::int`,
      deadLetter: sql<number>`count(*) filter (where ${outboxEvents.status} = 'dead_letter')::int`,
      oldestPendingAt: sql<Date | null>`min(${outboxEvents.availableAt}) filter (where ${outboxEvents.status} = 'pending')`,
    })
    .from(outboxEvents)

  // The Neon HTTP driver returns aggregate timestamps as strings, so normalize
  // to a Date before computing the age (otherwise getTime() throws).
  const oldestPendingAt = row?.oldestPendingAt ? new Date(row.oldestPendingAt) : null
  return {
    pending: Number(row?.pending ?? 0),
    processing: Number(row?.processing ?? 0),
    failed: Number(row?.failed ?? 0),
    deadLetter: Number(row?.deadLetter ?? 0),
    oldestPendingAt,
    oldestPendingAgeMs: oldestPendingAt ? Math.max(0, Date.now() - oldestPendingAt.getTime()) : 0,
  }
}
