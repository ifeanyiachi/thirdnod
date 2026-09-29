import { access, readFile } from 'node:fs/promises'
import { extname, join, relative, resolve } from 'node:path'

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

const vercel = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8')) as {
  crons?: Array<{ path?: string; schedule?: string }>
}
const cronInventory = await readFile(join(root, 'docs/phase0-cron-inventory.md'), 'utf8')
const configuredPaths = new Set((vercel.crons ?? []).map((cron) => cron.path).filter((path): path is string => Boolean(path)))
const cronDirectory = join(root, 'src', 'routes', 'api', 'cron')
const entries = await (await import('node:fs/promises')).readdir(cronDirectory, { withFileTypes: true })
const routePaths = new Set(
  entries
    .filter((entry) => entry.isFile() && extname(entry.name) === '.ts')
    .map((entry) => `/api/cron/${entry.name.replace(/\.ts$/, '')}`),
)

const missingRoutes = [...configuredPaths].filter((path) => !routePaths.has(path))
const undocumentedRoutes = [...routePaths].filter((path) => !configuredPaths.has(path))
if (missingRoutes.length || undocumentedRoutes.length) {
  throw new Error(`Cron inventory mismatch. Missing route files: ${missingRoutes.join(', ') || 'none'}; unconfigured route files: ${undocumentedRoutes.join(', ') || 'none'}`)
}

for (const cron of vercel.crons ?? []) {
  if (!cron.path || !cron.schedule || !cronInventory.includes(`| \`${cron.path}\` | \`${cron.schedule}\` |`)) {
    throw new Error(`Cron documentation is missing the configured route or schedule: ${cron.path ?? 'unknown'}`)
  }
}

const unauthenticated = [] as string[]
for (const entry of entries.filter((item) => item.isFile() && extname(item.name) === '.ts')) {
  const source = await readFile(join(cronDirectory, entry.name), 'utf8')
  if (!source.includes('verifyCronSecret') && !source.includes('CRON_SECRET')) unauthenticated.push(relative(root, join(cronDirectory, entry.name)))
}
if (unauthenticated.length) throw new Error(`Cron route has no visible secret check: ${unauthenticated.join(', ')}`)

console.log(`Phase 0 control check passed: ${configuredPaths.size} cron routes, ${requiredFiles.length} required artifacts.`)
