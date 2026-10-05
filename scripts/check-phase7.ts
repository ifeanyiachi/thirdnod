import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const requiredFiles = [
  'docs/phase7-test-matrix.md',
  'docs/phase7-exit-report.md',
  'src/lib/cache.ts',
  'src/lib/cache-events.ts',
  'src/lib/cursor-pagination.ts',
  'src/lib/operations-alerts.ts',
  'src/lib/outbox-handlers.ts',
  'src/routes/api/v1/workspaces.$workspaceId.operations.ts',
  'scripts/run-phase7-load.ts',
  'drizzle/0037_phase7_module_telemetry.sql',
]

for (const file of requiredFiles) await access(join(root, file))

const events = await readFile(join(root, 'src/modules/shared/events.ts'), 'utf8')
for (const requirement of ["'cache.invalidated.v1'"]) {
  if (!events.includes(requirement)) {
    throw new Error(`shared event contracts are missing ${requirement}`)
  }
}

const cache = await readFile(join(root, 'src/lib/cache.ts'), 'utf8')
for (const requirement of ['cache_hit', 'cache_miss', 'cache_invalidation_failure', 'publicReadCacheControl']) {
  if (!cache.includes(requirement)) throw new Error(`cache implementation is missing ${requirement}`)
}

const handlers = await readFile(join(root, 'src/lib/outbox-handlers.ts'), 'utf8')
if (!handlers.includes("registerOutboxHandler('cache.invalidated.v1'")) {
  throw new Error('cache invalidation is not wired to the outbox worker')
}

console.log(`Phase 7 control check passed: ${requiredFiles.length} cache, pagination, telemetry, alerting, and load-test artifacts are present.`)
