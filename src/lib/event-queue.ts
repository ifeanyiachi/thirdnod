import { eq, and, lte, sql } from 'drizzle-orm'
import { db } from './db'
import { scheduledEvents } from './db/schema'

export async function scheduleEvent(
  type: string,
  runAt: Date,
  payload: Record<string, string | number | boolean | null> = {},
  maxAttempts = 3,
) {
  const [row] = await db
    .insert(scheduledEvents)
    .values({ type, runAt, payload, maxAttempts })
    .returning({ id: scheduledEvents.id })
  return row.id
}

export async function scheduleEventIfNotExists(
  type: string,
  runAt: Date,
  payload: Record<string, string | number | boolean | null>,
  dedupeKey: string,
  maxAttempts = 3,
) {
  const existing = await db
    .select({ id: scheduledEvents.id })
    .from(scheduledEvents)
    .where(
      and(
        eq(scheduledEvents.type, type),
        eq(scheduledEvents.status, 'pending'),
        sql`${scheduledEvents.payload}->>'dedupeKey' = ${dedupeKey}`,
      ),
    )
    .limit(1)

  if (existing.length > 0) return existing[0].id

  return scheduleEvent(type, runAt, { ...payload, dedupeKey }, maxAttempts)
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
        sql`${scheduledEvents.payload}->>'dedupeKey' = ${dedupeKey}`,
      ),
    )
}

type EventHandler = (
  payload: Record<string, string | number | boolean | null>,
) => Promise<void>

const handlers = new Map<string, EventHandler>()

export function registerEventHandler(type: string, handler: EventHandler) {
  handlers.set(type, handler)
}

export async function processEventQueue(batchSize = 20): Promise<{
  processed: number
  failed: number
  skipped: number
}> {
  const now = new Date()

  const dueEvents = await db
    .select()
    .from(scheduledEvents)
    .where(
      and(
        eq(scheduledEvents.status, 'pending'),
        lte(scheduledEvents.runAt, now),
      ),
    )
    .limit(batchSize)

  let processed = 0
  let failed = 0
  let skipped = 0

  for (const event of dueEvents) {
    const handler = handlers.get(event.type)
    if (!handler) {
      skipped++
      continue
    }

    await db
      .update(scheduledEvents)
      .set({
        status: 'processing',
        attempts: sql`${scheduledEvents.attempts} + 1`,
      })
      .where(eq(scheduledEvents.id, event.id))

    try {
      await handler(
        (event.payload ?? {}) as Record<string, string | number | boolean | null>,
      )

      await db
        .update(scheduledEvents)
        .set({ status: 'completed', completedAt: new Date() })
        .where(eq(scheduledEvents.id, event.id))

      processed++
    } catch (err: any) {
      const attempts = (event.attempts ?? 0) + 1
      const maxed = attempts >= (event.maxAttempts ?? 3)

      await db
        .update(scheduledEvents)
        .set({
          status: maxed ? 'failed' : 'pending',
          lastError: err.message ?? 'Unknown error',
          runAt: maxed ? event.runAt : new Date(Date.now() + attempts * 60_000),
        })
        .where(eq(scheduledEvents.id, event.id))

      failed++
    }
  }

  return { processed, failed, skipped }
}
