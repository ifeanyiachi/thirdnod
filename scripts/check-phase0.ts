import { access, readdir, readFile } from 'node:fs/promises'
import { extname, join, relative, resolve } from 'node:path'
import { CRON_JOBS } from './cronjob-jobs'

const root = resolve(import.meta.dirname, '..')
const requiredFiles = [
  'docs/phase0-risk-register.md',
  'docs/phase0-decision-log.md',
  'docs/phase0-cron-inventory.md',
  'docs/phase0-behavior-baseline.md',
  'docs/phase0-staging-fixture.md',
  'docs/phase0-recovery-procedures.md',
  'docs/phase0-exit-report.md',
  'scripts/phase0-fixture.ts',
  'scripts/seed-phase0-fixture.ts',
  'scripts/capture-phase0-baseline.ts',
]

for (const file of requiredFiles) await access(join(root, file))

// Cron scheduling moved off Vercel to cron-job.org, so the provisioned job list
// in scripts/cronjob-jobs.ts is the source of truth (not vercel.json).
const cronInventory = await readFile(join(root, 'docs/phase0-cron-inventory.md'), 'utf8')
const configuredPaths = new Set(CRON_JOBS.map((job) => job.path))
const cronDirectory = join(root, 'src', 'routes', 'api', 'cron')
const entries = await readdir(cronDirectory, { withFileTypes: true })
const routePaths = new Set(
  entries
    .filter((entry) => entry.isFile() && extname(entry.name) === '.ts')
    .map((entry) => `/api/cron/${entry.name.replace(/\.ts$/, '')}`),
)

const missingRoutes = [...configuredPaths].filter((path) => !routePaths.has(path))
const unprovisionedRoutes = [...routePaths].filter((path) => !configuredPaths.has(path))
if (missingRoutes.length || unprovisionedRoutes.length) {
  throw new Error(`Cron inventory mismatch. Provisioned jobs missing route files: ${missingRoutes.join(', ') || 'none'}; route files with no provisioned job: ${unprovisionedRoutes.join(', ') || 'none'}`)
}

for (const job of CRON_JOBS) {
  if (!cronInventory.includes(`| \`${job.path}\` | \`${job.crontab}\` |`)) {
    throw new Error(`Cron documentation is missing the provisioned route or schedule: ${job.path}`)
  }
}

const unauthenticated = [] as string[]
for (const entry of entries.filter((item) => item.isFile() && extname(item.name) === '.ts')) {
  const source = await readFile(join(cronDirectory, entry.name), 'utf8')
  if (!source.includes('verifyCronSecret') && !source.includes('CRON_SECRET')) unauthenticated.push(relative(root, join(cronDirectory, entry.name)))
}
if (unauthenticated.length) throw new Error(`Cron route has no visible secret check: ${unauthenticated.join(', ')}`)

console.log(`Phase 0 control check passed: ${configuredPaths.size} cron routes, ${requiredFiles.length} required artifacts.`)
