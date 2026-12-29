/**
 * One-off: queue group_nudge events for draft group cards that got their
 * deadline before nudges became events (scheduleGroupNudges). Safe to re-run:
 * events are deduplicated by group, nudge type and deadline.
 *
 *   tsx --env-file=.env scripts/backfill-group-nudges.ts
 *
 * Refuses the production database unless ALLOW_PRODUCTION=1, and should only run
 * there after the group_nudge handler is deployed (otherwise process-queue
 * dead-letters the events).
 */
import { and, eq, gt, isNotNull } from 'drizzle-orm'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')
const host = new URL(databaseUrl).hostname
// thirdnodprod, and the production database before it (project thirdnod).
if (/^ep-(hidden-pond|spring-waterfall)/.test(host) && process.env.ALLOW_PRODUCTION !== '1') {
  throw new Error(`Refusing to backfill production (${host}) without ALLOW_PRODUCTION=1`)
}

const { db } = await import('../src/lib/db')
const { groupNods } = await import('../src/lib/db/schema')
const { scheduleGroupNudges } = await import('../src/lib/services/group-nudges')

// The last nudge goes 6 hours after the deadline, so older deadlines have nothing left to queue.
const cutoff = new Date(Date.now() - 6 * 60 * 60 * 1000)
const groups = await db
  .select({ id: groupNods.id, submissionDeadline: groupNods.submissionDeadline })
  .from(groupNods)
  .where(and(eq(groupNods.status, 'draft'), isNotNull(groupNods.submissionDeadline), gt(groupNods.submissionDeadline, cutoff)))

for (const group of groups) await scheduleGroupNudges(group.id, group.submissionDeadline)

console.log(`${host}: queued nudges for ${groups.length} draft group card(s) with an upcoming deadline`)
