import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const requiredFiles = [
  'docs/phase2-test-matrix.md',
  'docs/phase2-exit-report.md',
  'scripts/run-phase2-integration.ts',
  'src/lib/db/schema/outbox-consumers.ts',
]

for (const file of requiredFiles) await access(join(root, file))

for (const migration of ['drizzle/0030_phase2_reliable_background_work.sql', 'drizzle/0038_phase2_outbox_consumer_ledger.sql']) {
  const migrationSource = await readFile(join(root, migration), 'utf8')
  if (!migrationSource.includes('CREATE') && !migrationSource.includes('ALTER')) {
    throw new Error(`Phase 2 migration has no executable SQL: ${migration}`)
  }
}

const sourceRequirements: Record<string, string[]> = {
  'src/lib/event-queue.ts': [
    'FOR UPDATE SKIP LOCKED',
    'function toRows',
    'markDeadLetter',
    'recoverAbandonedEvents',
    'new Date(row.oldestPendingAt)',
  ],
  'src/lib/outbox.ts': [
    'FOR UPDATE SKIP LOCKED',
    'function toRows',
    'onConflictDoNothing',
    "status: 'dead_letter'",
    'new Date(row.oldestPendingAt)',
    'recordConsumerOutcome',
    'outboxConsumers',
  ],
  'src/lib/outbox-handlers.ts': [
    'analytics.refresh.requested.v1',
    'parseAnalyticsRefreshPayload',
  ],
}

for (const [file, requirements] of Object.entries(sourceRequirements)) {
  const source = await readFile(join(root, file), 'utf8')
  for (const requirement of requirements) {
    if (!source.includes(requirement)) throw new Error(`${file} is missing the Phase 2 protection: ${requirement}`)
  }
}

console.log(`Phase 2 control check passed: ${requiredFiles.length} evidence files and ${Object.keys(sourceRequirements).length} protected queue surfaces.`)
