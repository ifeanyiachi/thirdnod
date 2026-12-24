import { eq, and, lte, sql } from 'drizzle-orm'
import { db } from './db'
import { scheduledEvents } from './db/schema'
import { bookQueueWake } from './queue-wake'

export type EventPayload = Record<string, string | number | boolean | null>

const DEFAULT_MAX_ATTEMPTS = 3
const MAX_BACKOFF_MS = 15 * 60 * 1000
const QUEUE_ALERT_AGE_MS = 15 * 60 * 1000

export async function scheduleEvent(
  type: string,
  runAt: Date,
  payload: EventPayload = {},
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  dedupeKey?: string,
) {
  const [row] = await db
    .insert(scheduledEvents)
    .values({ type, runAt, payload, maxAttempts, dedupeKey: dedupeKey ?? null })
    .returning({ id: scheduledEvents.id })
  await bookQueueWake(`event-${row.id}`, runAt)
  return row.id
}

export async function scheduleEventIfNotExists(
  type: string,
  runAt: Date,
  payload: EventPayload,
  dedupeKey: string,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
) {
  const [row] = await db
    .insert(scheduledEvents)
    .values({
      type,
      runAt,
      payload: { ...payload, dedupeKey },
      dedupeKey,
      maxAttempts,
    })
    .onConflictDoNothing({
      target: [scheduledEvents.type, scheduledEvents.dedupeKey],
    })
    .returning({ id: scheduledEvents.id })

  if (row) {
    await bookQueueWake(`event-${row.id}`, runAt)
    return row.id
  }

  const [existing] = await db
    .select({ id: scheduledEvents.id })
    .from(scheduledEvents)
    .where(and(eq(scheduledEvents.type, type), eq(scheduledEvents.dedupeKey, dedupeKey)))
    .limit(1)

  if (!existing) throw new Error(`Scheduled event ${type}/${dedupeKey} was not created`)
  return existing.id
}

export async function cancelScheduledEvent(
  type: string,
  dedupeKey: string,
) {
  await db
    .update(scheduledEvents)
    .set({ status: 'completed', completedAt: new Date() })
    .where(
      and(
        eq(scheduledEvents.type, type),
        eq(scheduledEvents.status, 'pending'),
        eq(scheduledEvents.dedupeKey, dedupeKey),
      ),
    )
}

type EventHandler = (
  payload: EventPayload,
) => Promise<void>

const handlers = new Map<string, EventHandler>()

export function registerEventHandler(type: string, handler: EventHandler) {
  handlers.set(type, handler)
}

export async function processEventQueue(batchSize = 20): Promise<{
  processed: number
  failed: number
  skipped: number
  deadLettered: number
  recovered: number
  metrics: QueueMetrics
}> {
  const recovery = await recoverAbandonedEvents()
  const dueEvents = await claimScheduledEvents(batchSize)

  let processed = 0
  let failed = 0
  let skipped = 0
  let deadLettered = recovery.deadLettered

  for (const event of dueEvents) {
    const handler = handlers.get(event.type)
    if (!handler) {
      // An unregistered handler is a permanent contract error: retrying cannot
      // make the handler appear, so dead-letter immediately instead of burning
      // the retry budget.
      skipped++
      await markDeadLetter(event.id, `No handler registered for ${event.type}`)
      deadLettered++
      continue
    }

    try {
      await handler(event.payload)
      await markCompleted(event.id)
      processed++
    } catch (error) {
      await markFailed(event, error)
      failed++
      if (event.attempts >= event.maxAttempts) deadLettered++
    }
  }

  const metrics = await getEventQueueMetrics()
  if (metrics.oldestPendingAgeMs > QUEUE_ALERT_AGE_MS || metrics.deadLetter > 0) {
    console.error('[queue.alert]', {
      queue: 'scheduled_events',
      oldestPendingAgeMs: metrics.oldestPendingAgeMs,
      deadLetter: metrics.deadLetter,
      pending: metrics.pending,
    })
  }

  return {
    processed,
    failed,
    skipped,
    deadLettered,
    recovered: recovery.recovered,
    metrics,
  }
}

type ClaimedScheduledEvent = {
  id: string
  type: string
  payload: EventPayload
  attempts: number
  maxAttempts: number
}

async function recoverAbandonedEvents() {
  const now = new Date()
  const recovered = await db
    .update(scheduledEvents)
    .set({
      status: 'pending',
      leaseUntil: null,
      runAt: now,
      lastError: sql`coalesce(${scheduledEvents.lastError}, 'Worker lease expired')`,
    })
    .where(
      and(
        eq(scheduledEvents.status, 'processing'),
        lte(scheduledEvents.leaseUntil, now),
        sql`${scheduledEvents.attempts} < ${scheduledEvents.maxAttempts}`,
      ),
    )
    .returning({ id: scheduledEvents.id })

  const deadLettered = await db
    .update(scheduledEvents)
    .set({
      status: 'dead_letter',
      leaseUntil: null,
      lastError: sql`coalesce(${scheduledEvents.lastError}, 'Worker lease expired after maximum attempts')`,
    })
    .where(
      and(
        eq(scheduledEvents.status, 'processing'),
        lte(scheduledEvents.leaseUntil, now),
        sql`${scheduledEvents.attempts} >= ${scheduledEvents.maxAttempts}`,
      ),
    )
    .returning({ id: scheduledEvents.id })

  return { recovered: recovered.length, deadLettered: deadLettered.length }
}

async function claimScheduledEvents(batchSize: number): Promise<ClaimedScheduledEvent[]> {
  const result = await db.execute(sql`
    WITH candidates AS (
      SELECT id
      FROM scheduled_events
      WHERE status = 'pending'
        AND run_at <= now()
      ORDER BY run_at, id
      FOR UPDATE SKIP LOCKED
      LIMIT ${batchSize}
    )
    UPDATE scheduled_events e
    SET
      status = 'processing',
      attempts = e.attempts + 1,
      lease_until = now() + interval '5 minutes',
      last_started_at = now()
    FROM candidates
    WHERE e.id = candidates.id
    RETURNING e.id, e.type, e.payload, e.attempts, e.max_attempts
  `)

  return toRows(result).map((row) => ({
    id: String(row.id),
    type: String(row.type),
    payload: (row.payload ?? {}) as EventPayload,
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

async function markCompleted(id: string) {
  await db
    .update(scheduledEvents)
    .set({ status: 'completed', completedAt: new Date(), leaseUntil: null })
    .where(and(eq(scheduledEvents.id, id), eq(scheduledEvents.status, 'processing')))
}

async function markDeadLetter(id: string, message: string) {
  await db
    .update(scheduledEvents)
    .set({ status: 'dead_letter', lastError: message, leaseUntil: null })
    .where(and(eq(scheduledEvents.id, id), eq(scheduledEvents.status, 'processing')))
}

async function markFailed(event: ClaimedScheduledEvent, error: unknown) {
  const message = error instanceof Error ? error.message : 'Unknown error'
  const terminal = event.attempts >= event.maxAttempts
  const delay = Math.min(30_000 * 2 ** Math.max(event.attempts - 1, 0), MAX_BACKOFF_MS)

  await db
    .update(scheduledEvents)
    .set({
      status: terminal ? 'dead_letter' : 'pending',
      lastError: message,
      runAt: terminal ? undefined : new Date(Date.now() + delay),
      leaseUntil: null,
    })
    .where(and(eq(scheduledEvents.id, event.id), eq(scheduledEvents.status, 'processing')))
  if (!terminal) await bookQueueWake(`event-${event.id}-retry-${event.attempts}`, new Date(Date.now() + delay))
}

export type QueueMetrics = {
  pending: number
  processing: number
  failed: number
  deadLetter: number
  oldestPendingAt: Date | null
  oldestPendingAgeMs: number
}

export async function getEventQueueMetrics(): Promise<QueueMetrics> {
  const [row] = await db
    .select({
      pending: sql<number>`count(*) filter (where ${scheduledEvents.status} = 'pending')::int`,
      processing: sql<number>`count(*) filter (where ${scheduledEvents.status} = 'processing')::int`,
      failed: sql<number>`count(*) filter (where ${scheduledEvents.status} = 'failed')::int`,
      deadLetter: sql<number>`count(*) filter (where ${scheduledEvents.status} = 'dead_letter')::int`,
      oldestPendingAt: sql<Date | null>`min(${scheduledEvents.runAt}) filter (where ${scheduledEvents.status} = 'pending')`,
    })
    .from(scheduledEvents)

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
