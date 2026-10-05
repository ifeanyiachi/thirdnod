import { randomUUID } from 'node:crypto'
import { and, eq, inArray, sql } from 'drizzle-orm'

const databaseUrl = process.env.PHASE2_DATABASE_URL
if (!databaseUrl) throw new Error('PHASE2_DATABASE_URL is required; use a disposable staging/ephemeral database')
if (!['development', 'staging'].includes(process.env.NODE_ENV ?? '') || process.env.PHASE2_CONFIRM !== 'I_UNDERSTAND') {
  throw new Error('Refusing to run Phase 2 integration checks. Set NODE_ENV=development and PHASE2_CONFIRM=I_UNDERSTAND.')
}

// The database module reads DATABASE_URL at import; point it at the disposable
// connection before importing anything that touches the database.
process.env.DATABASE_URL = databaseUrl

const [{ db }, schema, eventQueue, outbox] = await Promise.all([
  import('../src/lib/db'),
  import('../src/lib/db/schema'),
  import('../src/lib/event-queue'),
  import('../src/lib/outbox'),
])

const { scheduledEvents, outboxEvents, outboxConsumers } = schema
const { registerEventHandler, scheduleEvent, processEventQueue } = eventQueue
const { registerOutboxHandler, enqueueOutboxEvent, processOutboxQueue } = outbox

const suffix = randomUUID().replaceAll('-', '').slice(0, 12)
const type = {
  ok: `phase2.ok.${suffix}`,
  fail: `phase2.fail.${suffix}`,
  unknown: `phase2.unknown.${suffix}`,
  concurrent: `phase2.concurrent.${suffix}`,
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

// Use a generous offset so the claim (`run_at <= now()`) holds even when this
// runner executes on a machine whose local clock differs from the DB's UTC
// clock. In production (Vercel/UTC) the offset is irrelevant.
const SKEW_MARGIN_MS = 6 * 60 * 60 * 1000
const past = () => new Date(Date.now() - SKEW_MARGIN_MS)

// Isolate the global queue processors: start from an empty queue so counts are
// deterministic. Safe because this runner only ever runs on a disposable DB.
async function resetQueues() {
  await db.delete(scheduledEvents)
  await db.delete(outboxEvents)
}

let okRuns = 0
registerEventHandler(type.ok, async () => { okRuns++ })
registerEventHandler(type.fail, async () => { throw new Error('intentional failure') })
registerEventHandler(type.concurrent, async () => { await new Promise((r) => setTimeout(r, 25)) })
registerOutboxHandler(type.ok, async () => { okRuns++ })
registerOutboxHandler(type.fail, async () => { throw new Error('intentional failure') })
registerOutboxHandler(type.concurrent, async () => { await new Promise((r) => setTimeout(r, 25)) })

async function testScheduledSuccessIsIdempotent() {
  const id = await scheduleEvent(type.ok, past(), { n: 1 })
  const first = await processEventQueue()
  assert(first.processed >= 1, 'scheduled success did not process')
  const [row] = await db.select().from(scheduledEvents).where(eq(scheduledEvents.id, id))
  assert(row?.status === 'completed', 'scheduled event not marked completed')
  const before = okRuns
  const second = await processEventQueue()
  assert(second.processed === 0, 'completed scheduled event was reprocessed')
  assert(okRuns === before, 'scheduled handler ran again on replay')
}

async function testScheduledUnknownDeadLettersImmediately() {
  const id = await scheduleEvent(type.unknown, past(), {}, 3)
  const result = await processEventQueue()
  assert(result.deadLettered >= 1, 'unknown scheduled event was not dead-lettered')
  const [row] = await db.select().from(scheduledEvents).where(eq(scheduledEvents.id, id))
  assert(row?.status === 'dead_letter', `unknown scheduled event status was ${row?.status}, expected dead_letter`)
  assert(row?.attempts === 1, `unknown scheduled event attempted ${row?.attempts} times, expected 1 (no retry)`)
}

async function testScheduledFailureRetriesThenDeadLetters() {
  const retryId = await scheduleEvent(type.fail, past(), {}, 2)
  await processEventQueue()
  const [retryRow] = await db.select().from(scheduledEvents).where(eq(scheduledEvents.id, retryId))
  assert(retryRow?.status === 'pending', `failing event with budget left was ${retryRow?.status}, expected pending`)
  assert(retryRow?.attempts === 1, 'failing event did not record the attempt')

  const terminalId = await scheduleEvent(type.fail, past(), {}, 1)
  await processEventQueue()
  const [terminalRow] = await db.select().from(scheduledEvents).where(eq(scheduledEvents.id, terminalId))
  assert(terminalRow?.status === 'dead_letter', `exhausted event was ${terminalRow?.status}, expected dead_letter`)
}

async function testOutboxUnknownDeadLettersImmediately() {
  const id = await enqueueOutboxEvent({ eventType: type.unknown, payload: { suffix }, maxAttempts: 5 })
  const result = await processOutboxQueue()
  assert(result.deadLettered >= 1, 'unknown outbox event was not dead-lettered')
  const [row] = await db.select().from(outboxEvents).where(eq(outboxEvents.id, id))
  assert(row?.status === 'dead_letter', `unknown outbox event status was ${row?.status}, expected dead_letter`)
  assert(row?.attempts === 1, `unknown outbox event attempted ${row?.attempts} times, expected 1 (no retry)`)
}

async function testOutboxSuccessIsIdempotent() {
  const id = await enqueueOutboxEvent({ eventType: type.ok, dedupeKey: `ok-${suffix}`, payload: {} })
  // Duplicate enqueue with the same dedupe key must return the same row.
  const dup = await enqueueOutboxEvent({ eventType: type.ok, dedupeKey: `ok-${suffix}`, payload: {} })
  assert(id === dup, 'outbox dedupe key did not collapse to one row')
  const first = await processOutboxQueue()
  assert(first.processed >= 1, 'outbox success did not process')
  const [row] = await db.select().from(outboxEvents).where(eq(outboxEvents.id, id))
  assert(row?.status === 'completed', 'outbox event not marked completed')
  const second = await processOutboxQueue()
  assert(second.processed === 0, 'completed outbox event was reprocessed')

  // Consumer ledger records exactly one completed outcome for the event.
  const ledger = await db.select().from(outboxConsumers).where(eq(outboxConsumers.outboxEventId, id))
  assert(ledger.length === 1, `consumer ledger has ${ledger.length} rows for the event, expected 1`)
  assert(ledger[0]?.consumer === 'inprocess-worker' && ledger[0]?.status === 'completed', 'consumer ledger row has wrong consumer/status')
}

async function testConcurrentWorkersProcessEachEventOnce() {
  const total = 12
  for (let i = 0; i < total; i++) {
    await enqueueOutboxEvent({ eventType: type.concurrent, dedupeKey: `c-${suffix}-${i}`, payload: { i } })
  }
  const [a, b] = await Promise.all([processOutboxQueue(total), processOutboxQueue(total)])
  const processed = a.processed + b.processed
  assert(processed === total, `two workers processed ${processed} of ${total} concurrent events (expected exactly ${total}, no double-processing)`)
  const remaining = await db
    .select({ id: outboxEvents.id })
    .from(outboxEvents)
    .where(and(eq(outboxEvents.eventType, type.concurrent), sql`${outboxEvents.status} <> 'completed'`))
  assert(remaining.length === 0, 'some concurrent events were left unprocessed')
}

async function testAbandonedLeaseRecovers() {
  const id = await enqueueOutboxEvent({ eventType: type.ok, dedupeKey: `lease-${suffix}`, payload: {} })
  // Simulate a crashed worker: claimed, lease already expired, budget remaining.
  await db
    .update(outboxEvents)
    .set({ status: 'processing', leaseUntil: new Date(Date.now() - SKEW_MARGIN_MS), attempts: 1 })
    .where(eq(outboxEvents.id, id))
  const result = await processOutboxQueue()
  assert(result.recovered >= 1, 'abandoned outbox lease was not recovered')
  const [row] = await db.select().from(outboxEvents).where(eq(outboxEvents.id, id))
  // Recovery releases the row back to the queue (pending); depending on clock
  // skew it may also be reprocessed to completed in the same cycle. Either way
  // it must no longer be stuck in processing or dead-lettered.
  assert(row?.status === 'pending' || row?.status === 'completed', `recovered event ended as ${row?.status}, expected pending or completed`)
}

async function cleanup() {
  await db.delete(scheduledEvents).where(inArray(scheduledEvents.type, Object.values(type)))
  await db.delete(outboxEvents).where(inArray(outboxEvents.eventType, Object.values(type)))
}

try {
  await resetQueues()
  await testScheduledSuccessIsIdempotent()
  await testScheduledUnknownDeadLettersImmediately()
  await testScheduledFailureRetriesThenDeadLetters()
  await testOutboxUnknownDeadLettersImmediately()
  await testOutboxSuccessIsIdempotent()
  await testConcurrentWorkersProcessEachEventOnce()
  await testAbandonedLeaseRecovers()
  console.log('Phase 2 integration checks passed: idempotent replay, immediate unknown-event dead-letter, retry-then-dead-letter, concurrent single-processing, and lease recovery.')
} finally {
  await cleanup()
}
