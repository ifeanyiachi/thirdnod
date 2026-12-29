import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { neon } from '@neondatabase/serverless'

type Row = Record<string, unknown>

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const endpoint = new URL(databaseUrl)
const sql = neon(databaseUrl)
const outputPath = resolve(process.env.NODNEW_PHASE0_OUTPUT ?? 'docs/evidence/nodnew-phase0-audit.json')

const rows = async (query: TemplateStringsArray, ...values: unknown[]) =>
  (await sql(query, ...values)) as Row[]

const numeric = (value: unknown) => Number(value ?? 0)

const migrationRows = await rows`
  SELECT id, hash, created_at
  FROM drizzle.__drizzle_migrations
  ORDER BY id DESC
  LIMIT 10
`

const enumRows = await rows`
  SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
  FROM pg_type t
  JOIN pg_enum e ON e.enumtypid = t.oid
  WHERE t.typname = 'asset_type'
  GROUP BY t.typname
`

const schemaColumns = await rows`
  SELECT table_name, column_name, data_type, udt_name, is_nullable
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name IN ('design_assets', 'nod_swatches', 'nods', 'group_nods', 'platform_settings')
  ORDER BY table_name, ordinal_position
`

const assetCounts = await rows`
  SELECT
    type,
    is_active,
    COUNT(*)::int AS count,
    COUNT(*) FILTER (WHERE file_url IS NOT NULL)::int AS with_file_url,
    COUNT(*) FILTER (WHERE color_hex IS NOT NULL)::int AS with_color_hex,
    COUNT(*) FILTER (WHERE COALESCE(metadata->>'groupCover', 'false') = 'true')::int AS group_cover_rows
  FROM design_assets
  GROUP BY type, is_active
  ORDER BY type, is_active DESC
`

const swatches = await rows`
  SELECT id, name, preview_url IS NOT NULL AS has_preview_url, is_active, display_order
  FROM nod_swatches
  ORDER BY display_order NULLS LAST, name
`

const defaultSettings = await rows`
  SELECT value
  FROM platform_settings
  WHERE key = 'default_design'
  LIMIT 1
`

const configuredNods = await rows`
  SELECT
    n.id,
    n.group_nod_id,
    n.status,
    n.customization,
    a.id AS background_id,
    a.name AS background_name,
    a.type AS background_type,
    a.color_hex AS background_color_hex,
    s.id AS swatch_id,
    s.name AS swatch_name,
    s.preview_url IS NOT NULL AS swatch_has_preview_url
  FROM nods n
  LEFT JOIN design_assets a ON a.id = CASE
    WHEN n.customization->>'backgroundId' ~ '^[0-9a-fA-F-]{36}$'
      THEN (n.customization->>'backgroundId')::uuid
    ELSE NULL
  END
  LEFT JOIN nod_swatches s ON s.id = CASE
    WHEN n.customization->>'swatchId' ~ '^[0-9a-fA-F-]{36}$'
      THEN (n.customization->>'swatchId')::uuid
    ELSE NULL
  END
  WHERE n.customization ? 'backgroundId'
     OR n.customization ? 'swatchId'
`

const lockedGroups = await rows`
  SELECT
    g.id,
    g.status,
    g.theme_locked,
    g.locked_background_id,
    a.name AS locked_background_name,
    a.type AS locked_background_type,
    a.color_hex AS locked_background_color_hex,
    g.locked_swatch_id,
    s.name AS locked_swatch_name,
    s.preview_url IS NOT NULL AS locked_swatch_has_preview_url
  FROM group_nods g
  LEFT JOIN design_assets a ON a.id = g.locked_background_id
  LEFT JOIN nod_swatches s ON s.id = g.locked_swatch_id
  WHERE g.locked_background_id IS NOT NULL
     OR g.locked_swatch_id IS NOT NULL
`

const contributorSolidBackgrounds = await rows`
  SELECT
    c.id AS contributor_id,
    c.group_nod_id,
    c.nod_id,
    n.status,
    a.id AS background_id,
    a.name AS background_name,
    a.color_hex AS background_color_hex,
    s.id AS swatch_id,
    s.name AS swatch_name,
    s.preview_url IS NOT NULL AS swatch_has_preview_url
  FROM group_nod_contributors c
  JOIN nods n ON n.id = c.nod_id
  JOIN design_assets a ON a.id = CASE
    WHEN n.customization->>'backgroundId' ~ '^[0-9a-fA-F-]{36}$'
      THEN (n.customization->>'backgroundId')::uuid
    ELSE NULL
  END
  LEFT JOIN nod_swatches s ON s.id = CASE
    WHEN n.customization->>'swatchId' ~ '^[0-9a-fA-F-]{36}$'
      THEN (n.customization->>'swatchId')::uuid
    ELSE NULL
  END
  WHERE a.type = 'solid_color'
`

const publicTargets = {
  publishedNods: await rows`
    SELECT n.id, n.slug, n.status, r.recipient_name
    FROM nods n
    LEFT JOIN nod_recipients r ON r.nod_id = n.id
    WHERE n.status = 'published'
    ORDER BY n.published_at DESC NULLS LAST, n.created_at DESC
    LIMIT 10
  `,
  groupInvites: await rows`
    SELECT g.id, g.invite_code, g.status, r.recipient_name
    FROM group_nods g
    LEFT JOIN nod_recipients r ON r.group_nod_id = g.id
    ORDER BY g.created_at DESC
    LIMIT 10
  `,
  profiles: await rows`
    SELECT id, username, name, display_name
    FROM users
    WHERE username IS NOT NULL
      AND deleted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 10
  `,
  adminUsers: await rows`
    SELECT id, email, name, admin_role, status
    FROM users
    WHERE admin_role IS NOT NULL
      AND deleted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 10
  `,
}

const configuredWithSolidBackground = configuredNods.filter((row) => row.background_type === 'solid_color')
const solidWithTexturePaper = configuredWithSolidBackground.filter((row) => row.swatch_has_preview_url === true)
const solidWithoutTexturePaper = configuredWithSolidBackground.filter((row) => row.swatch_has_preview_url !== true)
const contributorSolidWithTexturePaper = contributorSolidBackgrounds.filter((row) => row.swatch_has_preview_url === true)
const contributorSolidWithoutTexturePaper = contributorSolidBackgrounds.filter((row) => row.swatch_has_preview_url !== true)

const audit = {
  capturedAt: new Date().toISOString(),
  database: {
    host: endpoint.hostname,
    branch: endpoint.hostname.includes('ep-proud-rain') ? 'staging' : /^ep-(hidden-pond|spring-waterfall)/.test(endpoint.hostname) ? 'production' : 'unknown',
    database: endpoint.pathname.replace(/^\//, ''),
  },
  migrationState: {
    latestApplied: migrationRows[0] ?? null,
    recent: migrationRows,
    expectedNextMigration: '0048_nod_paper_backgrounds.sql',
    expectedNextJournalIndex: 48,
  },
  schema: {
    assetTypeEnum: enumRows[0] ?? null,
    relevantColumns: schemaColumns,
  },
  assets: {
    byTypeAndActive: assetCounts,
    activeSolidColorCount: assetCounts
      .filter((row) => row.type === 'solid_color' && row.is_active === true)
      .reduce((total, row) => total + numeric(row.count), 0),
    activeNonGroupImageCount: assetCounts
      .filter((row) => row.is_active === true && row.type !== 'solid_color' && row.group_cover_rows === 0)
      .reduce((total, row) => total + numeric(row.count), 0),
  },
  swatches,
  defaultDesign: defaultSettings[0]?.value ?? null,
  nods: {
    configuredCount: configuredNods.length,
    configuredWithSolidBackgroundCount: configuredWithSolidBackground.length,
    solidBackgroundAndTexturePaperCount: solidWithTexturePaper.length,
    solidBackgroundWithoutTexturePaperCount: solidWithoutTexturePaper.length,
    rows: configuredNods,
  },
  groups: {
    withLockedThemeReferencesCount: lockedGroups.length,
    rows: lockedGroups,
    contributorSolidBackgroundCount: contributorSolidBackgrounds.length,
    contributorSolidBackgroundAndTexturePaperCount: contributorSolidWithTexturePaper.length,
    contributorSolidBackgroundWithoutTexturePaperCount: contributorSolidWithoutTexturePaper.length,
    contributorRows: contributorSolidBackgrounds,
  },
  publicTargets,
  collisionRule: {
    decision: 'When a legacy nod has both a solid-colour background and a paper texture, preserve the explicitly selected paper texture and remove only the old backdrop. When it has a solid-colour background and no paper texture, migrate the background colour into a paper-colour row.',
    nodsWithTexturePaper: solidWithTexturePaper.length,
    nodsNeedingPaperColour: solidWithoutTexturePaper.length,
    contributorNodsWithTexturePaper: contributorSolidWithTexturePaper.length,
    contributorNodsNeedingPaperColour: contributorSolidWithoutTexturePaper.length,
  },
  notes: [
    'Read-only audit; no INSERT, UPDATE, DELETE, DDL, or migration commands were executed.',
    'The audit stores customization JSON and asset identifiers needed to reconcile legacy references, but excludes message bodies and file contents.',
  ],
}

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(audit, null, 2)}\n`, 'utf8')

console.log(JSON.stringify({
  outputPath,
  branch: audit.database.branch,
  latestApplied: audit.migrationState.latestApplied,
  activeSolidColorAssets: audit.assets.activeSolidColorCount,
  activeNonGroupImageAssets: audit.assets.activeNonGroupImageCount,
  swatches: swatches.length,
  configuredNods: configuredNods.length,
  nodsNeedingPaperColour: solidWithoutTexturePaper.length,
  nodsKeepingTexturePaper: solidWithTexturePaper.length,
  lockedGroups: lockedGroups.length,
  contributorNodsNeedingPaperColour: contributorSolidWithoutTexturePaper.length,
  contributorNodsKeepingTexturePaper: contributorSolidWithTexturePaper.length,
}, null, 2))
