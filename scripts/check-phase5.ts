import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

const requiredFiles = [
  'docs/phase5-test-matrix.md',
  'docs/phase5-exit-report.md',
  'src/lib/db/schema/notification-delivery.ts',
  'src/lib/notification-worker.ts',
  'src/modules/notifications/domain/notification-delivery.ts',
  'src/modules/notifications/domain/notification-delivery.test.ts',
  'src/modules/notifications/application/notification-application.ts',
  'src/modules/notifications/application/notification-application.test.ts',
  'src/modules/notifications/infrastructure/drizzle-notification-repository.ts',
  'src/modules/notifications/infrastructure/in-app-channel.ts',
  'src/modules/analytics/domain/reconciliation.ts',
  'src/modules/analytics/domain/reconciliation.test.ts',
  'src/modules/analytics/infrastructure/drizzle-analytics-ports.ts',
]

for (const file of requiredFiles) await access(join(root, file))

const migration = await readFile(join(root, 'drizzle/0039_phase5_notification_delivery.sql'), 'utf8')
for (const table of ['notification_intents', 'notification_delivery_attempts']) {
  if (!migration.includes(`CREATE TABLE IF NOT EXISTS "${table}"`)) {
    throw new Error(`Phase 5 migration is missing table ${table}`)
  }
}

const sourceRequirements: Record<string, string[]> = {
  'src/modules/notifications/application/notification-application.ts': [
    'notification.delivered.v1',
    'decideDeliveryTransition',
    'recoverAbandoned',
  ],
  'src/modules/notifications/infrastructure/drizzle-notification-repository.ts': [
    'FOR UPDATE SKIP LOCKED',
    'onConflictDoNothing',
    "queue: 'notification_intents'",
  ],
  'src/lib/outbox-handlers.ts': [
    "registerOutboxHandler('notification.requested.v1'",
    "registerOutboxHandler('notification.delivered.v1'",
  ],
  'src/modules/composition-root.ts': [
    'createNotificationApplication',
    'createAnalyticsApplication',
  ],
  'src/routes/api/cron/process-queue.ts': ['processNotificationDeliveries'],
  'src/modules/analytics/application/analytics-application.ts': ['reconcileTotals'],
}

for (const [file, requirements] of Object.entries(sourceRequirements)) {
  const source = await readFile(join(root, file), 'utf8')
  for (const requirement of requirements) {
    if (!source.includes(requirement)) {
      throw new Error(`${file} is missing the Phase 5 contract: ${requirement}`)
    }
  }
}

// The worker entry must not pull in the web route tree.
const worker = await readFile(join(root, 'src/lib/notification-worker.ts'), 'utf8')
if (/from ['"]@?\/?.*routes/.test(worker)) {
  throw new Error('notification-worker.ts imports the route tree; the worker must run standalone')
}

console.log(
  `Phase 5 control check passed: ${requiredFiles.length} evidence/boundary files, notification delivery boundary + analytics reconciliation wired, worker runs without the route tree.`,
)
