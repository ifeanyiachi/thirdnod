import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

const requiredFiles = [
  'docs/phase4-test-matrix.md',
  'docs/phase4-exit-report.md',
  'src/modules/platform/infrastructure/outbox-event-publisher.ts',
  'src/modules/platform/infrastructure/outbox-event-publisher.test.ts',
]

for (const file of requiredFiles) await access(join(root, file))

const sourceRequirements: Record<string, string[]> = {
  // The default event publisher must be durable (outbox), not a no-op.
  'src/modules/platform/infrastructure/adapters.ts': [
    'createOutboxEventPublisher',
    'events: overrides.events ?? outboxEvents',
  ],
  'src/modules/platform/infrastructure/outbox-event-publisher.ts': [
    'enqueueOutboxEvent',
    'occurredAt: event.occurredAt.toISOString()',
  ],
  // Recognition emits both durable events after commit.
  'src/modules/recognition/application/recognition-application.ts': [
    'recognition.published.v1',
    'points.transferred.v1',
    'created.pointsTransferred',
  ],
  // Side effects consume the versioned events instead of running inline.
  'src/lib/outbox-handlers.ts': [
    "registerOutboxHandler('recognition.published.v1'",
    "registerOutboxHandler('points.transferred.v1'",
    'refreshDayForEvent',
  ],
}

for (const [file, requirements] of Object.entries(sourceRequirements)) {
  const source = await readFile(join(root, file), 'utf8')
  for (const requirement of requirements) {
    if (!source.includes(requirement)) {
      throw new Error(`${file} is missing the Phase 4 contract: ${requirement}`)
    }
  }
}

// The default publisher must no longer silently drop events.
const adapters = await readFile(join(root, 'src/modules/platform/infrastructure/adapters.ts'), 'utf8')
if (adapters.includes('noOpEvents')) {
  throw new Error('platform adapters still wire a no-op event publisher')
}

// The recognition module must not import notification or analytics schema/services
// directly (side effects belong in event consumers). Inspect import lines only, so
// documentation comments mentioning these words do not trip the check.
const recognitionFiles = [
  'src/modules/recognition/application/recognition-application.ts',
  'src/modules/recognition/infrastructure/drizzle-recognition-repository.ts',
]
for (const file of recognitionFiles) {
  const source = await readFile(join(root, file), 'utf8')
  const importLines = source.split('\n').filter((line) => /^\s*import\b/.test(line))
  for (const line of importLines) {
    if (/notification|analytics/i.test(line)) {
      throw new Error(`${file} imports a notification/analytics dependency directly instead of using an event consumer: ${line.trim()}`)
    }
  }
}

console.log(
  `Phase 4 control check passed: ${requiredFiles.length} evidence files, ${Object.keys(sourceRequirements).length} contracts, durable publisher wired, recognition module free of notification/analytics writes.`,
)
