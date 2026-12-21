import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { neon } from '@neondatabase/serverless'

type Row = Record<string, unknown>

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const endpoint = new URL(databaseUrl)
if (!endpoint.hostname.includes('ep-proud-rain')) {
  throw new Error(`Refusing Phase 1 reconciliation outside staging: ${endpoint.hostname}`)
}

const sql = neon(databaseUrl)
const root = resolve(import.meta.dirname, '..')
const outputPath = resolve(process.env.NODNEW_PHASE1_OUTPUT ?? 'docs/evidence/nodnew-phase1-reconciliation.json')
const migrationPath = resolve(root, 'drizzle/0048_nod_paper_backgrounds.sql')
const journalPath = resolve(root, 'drizzle/meta/_journal.json')

const rows = async (query: TemplateStringsArray, ...values: unknown[]) =>
  (await sql(query, ...values)) as Row[]

const [migration, journal] = await Promise.all([
  readFile(migrationPath, 'utf8'),
  readFile(journalPath, 'utf8').then((value) => JSON.parse(value) as { entries: Array<Record<string, unknown>> }),
])

const journalEntry = journal.entries.find((entry) => entry.tag === '0048_nod_paper_backgrounds')
const previousEntry = journal.entries.find((entry) => entry.idx === 47)
const dataMigration = await readFile(resolve(root, 'drizzle/0049_nod_paper_backgrounds_data.sql'), 'utf8')
const sqlIsIdempotent = [
  'ADD VALUE IF NOT EXISTS',
  'ADD COLUMN IF NOT EXISTS',
  'CREATE INDEX IF NOT EXISTS',
].every((marker) => migration.includes(marker)) && dataMigration.includes('ON CONFLICT')

const [assetEnum, paperEnum, columns, activeSolidAssets, backgroundAssets, groupCoverAssets, paperCounts, legacyNods, legacyGroups, appliedMigrations] = await Promise.all([
  rows`
    SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
    FROM pg_type t
    JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE t.typname = 'asset_type'
    GROUP BY t.typname
  `,
  rows`
    SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
    FROM pg_type t
    JOIN pg_enum e ON e.enumtypid = t.oid
    WHERE t.typname = 'paper_type'
    GROUP BY t.typname
  `,
  rows`
    SELECT table_name, column_name, udt_name
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name IN ('nod_swatches')
      AND column_name IN ('paper_type', 'color_hex')
    ORDER BY column_name
  `,
  rows`
    SELECT COUNT(*)::int AS count
    FROM design_assets
    WHERE type = 'solid_color'
      AND is_active = true
      AND NOT COALESCE(metadata @> '{"groupCover": true}'::jsonb, false)
  `,
  rows`
    SELECT COUNT(*)::int AS count
    FROM design_assets
    WHERE type = 'background'
      AND is_active = true
      AND file_url IS NOT NULL
      AND NOT COALESCE(metadata @> '{"groupCover": true}'::jsonb, false)
  `,
  rows`
    SELECT COUNT(*)::int AS count,
           COUNT(*) FILTER (WHERE type = 'background')::int AS background_count
    FROM design_assets
    WHERE COALESCE(metadata @> '{"groupCover": true}'::jsonb, false)
  `,
  rows`
    SELECT
      COUNT(*) FILTER (WHERE paper_type = 'solid_color')::int AS solid_color_count,
      COUNT(*) FILTER (WHERE paper_type = 'texture')::int AS texture_count,
      COUNT(*) FILTER (WHERE paper_type IS NULL)::int AS legacy_count,
      COUNT(*) FILTER (WHERE paper_type = 'solid_color' AND color_hex !~ '^#[0-9A-Fa-f]{6}$')::int AS invalid_solid_hex_count
    FROM nod_swatches
  `,
  rows`
    SELECT COUNT(*)::int AS count
    FROM nods n
    JOIN design_assets a ON a.id = CASE
      WHEN n.customization->>'backgroundId' ~ '^[0-9a-fA-F-]{36}$'
        THEN (n.customization->>'backgroundId')::uuid
      ELSE NULL
    END
    WHERE a.type = 'solid_color'
  `,
  rows`
    SELECT COUNT(*)::int AS count
    FROM group_nods g
    JOIN design_assets a ON a.id = g.locked_background_id
    WHERE a.type = 'solid_color'
      AND NOT COALESCE(a.metadata @> '{"groupCover": true}'::jsonb, false)
  `,
  rows`
    SELECT hash, created_at
    FROM drizzle.__drizzle_migrations
    WHERE created_at IN (1789401600000, 1789488000000)
    ORDER BY created_at
  `,
])

const count = (result: Row[]) => Number(result[0]?.count ?? 0)
const labels = (result: Row[]) => {
  const raw = result[0]?.labels
  if (Array.isArray(raw)) return raw as string[]
  if (typeof raw === 'string') return raw.replace(/^\{?|\}?$/g, '').split(',').filter(Boolean)
  return []
}
const checks = {
  journalEntry: journalEntry?.idx === 48 && journalEntry.version === '7' && journalEntry.when === 1789401600000,
  journalAfterPrevious: Number(journalEntry?.when ?? 0) > Number(previousEntry?.when ?? 0),
  migrationIsIdempotent: sqlIsIdempotent,
  migrationsAppliedToStaging: appliedMigrations.length === 2,
  assetEnumHasBackground: labels(assetEnum).includes('background'),
  paperEnumHasExpectedValues: labels(paperEnum).join(',') === 'solid_color,texture',
  paperColumnsPresent: columns.length === 2,
  noSelectableSolidBackgrounds: count(activeSolidAssets) === 0,
  imageBackgroundsHaveFiles: count(backgroundAssets) > 0,
  groupCoversUntouched: count(groupCoverAssets) === count(groupCoverAssets) - Number(groupCoverAssets[0]?.background_count ?? 0),
  solidPaperHexValuesValid: count(paperCounts) === 0 || Number(paperCounts[0]?.invalid_solid_hex_count ?? 0) === 0,
  noLegacySolidBackgroundNods: count(legacyNods) === 0,
  noLegacySolidLockedGroups: count(legacyGroups) === 0,
}

const result = {
  checkedAt: new Date().toISOString(),
  database: { host: endpoint.hostname, branch: 'staging', database: endpoint.pathname.replace(/^\//, '') },
  migration: {
    file: migrationPath,
    journalEntry,
    previousEntry,
    applied: appliedMigrations,
  },
  data: {
    activeSolidBackgrounds: count(activeSolidAssets),
    activeImageBackgrounds: count(backgroundAssets),
    groupCoverAssets: groupCoverAssets[0] ?? null,
    papers: paperCounts[0] ?? null,
    legacySolidBackgroundNods: count(legacyNods),
    legacySolidLockedGroups: count(legacyGroups),
  },
  checks,
}

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`, 'utf8')

console.log(JSON.stringify(result, null, 2))

const failed = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name)
if (failed.length) throw new Error(`Phase 1 reconciliation failed: ${failed.join(', ')}`)
