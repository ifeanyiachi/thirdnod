import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { getR2PublicUrl } from './r2'
import { db } from './db'
import { designAssets, fonts, nodSwatches, platformSettings } from './db/schema'
import { isValidPaperColorHex } from './theme-validation.rules'

export type DefaultDesignConfig = {
  backgroundId?: string
  swatchId?: string
  paperId?: string
  fontId?: string
}

export const defaultDesignConfigSchema = z.object({
  backgroundId: z.uuid().optional(),
  swatchId: z.uuid().optional(),
  paperId: z.uuid().optional(),
  fontId: z.uuid().optional(),
})

export type ResolvedDefaults = {
  background: { id: string; colorHex: string | null; fileUrl: string | null } | null
  paper: {
    id: string
    name: string
    paperType: 'solid_color' | 'texture'
    colorHex: string | null
    previewUrl: string | null
  } | null
  /** @deprecated Use paper. Kept while existing creator callers migrate. */
  swatch: ResolvedDefaults['paper']
  font: { id: string; familyName: string; fileUrl: string } | null
}

async function resolveDefaultDesign(): Promise<ResolvedDefaults> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'default_design'))
    .limit(1)

  const parsedConfig = defaultDesignConfigSchema.safeParse(row?.value ?? {})
  const config: DefaultDesignConfig = parsedConfig.success ? parsedConfig.data : {}
  const paperId = config.paperId ?? config.swatchId
  const [background, paper, font] = await Promise.all([
    config.backgroundId
      ? db
          .select({ id: designAssets.id, colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
          .from(designAssets)
          .where(
            and(
              eq(designAssets.id, config.backgroundId),
              eq(designAssets.type, 'background'),
              eq(designAssets.isActive, true),
              isNotNull(designAssets.fileUrl),
              sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
            ),
          )
          .then((r) => r[0] ?? null)
      : null,
    paperId
      ? db
          .select({
            id: nodSwatches.id,
            name: nodSwatches.name,
            paperType: nodSwatches.paperType,
            colorHex: nodSwatches.colorHex,
            previewUrl: nodSwatches.previewUrl,
          })
          .from(nodSwatches)
          .where(
            and(
              eq(nodSwatches.id, paperId),
              eq(nodSwatches.isActive, true),
              isNotNull(nodSwatches.paperType),
              sql`(${nodSwatches.paperType} <> 'solid_color' OR ${nodSwatches.colorHex} ~ '^#[0-9A-Fa-f]{6}$')`,
            ),
          )
          .then((r) => {
            const row = r[0]
            return row && row.paperType && (row.paperType === 'texture' || isValidPaperColorHex(row.colorHex))
              ? { ...row, paperType: row.paperType }
              : null
          })
      : null,
    config.fontId
      ? db
          .select({ id: fonts.id, familyName: fonts.familyName, fileUrl: fonts.fileUrl })
          .from(fonts)
          .where(and(eq(fonts.id, config.fontId), eq(fonts.isActive, true)))
          .then((r) => r[0] ?? null)
      : null,
  ])

  return { background, paper, swatch: paper, font }
}

export const getActiveAssets = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [backgrounds, papers, fontList, defaults] = await Promise.all([
      db
        .select({
          id: designAssets.id,
          name: designAssets.name,
          type: designAssets.type,
          fileUrl: designAssets.fileUrl,
          thumbnailUrl: designAssets.thumbnailUrl,
          colorHex: designAssets.colorHex,
          displayOrder: designAssets.displayOrder,
        })
        .from(designAssets)
        // Group card covers (metadata.groupCover) aren't card backgrounds.
        .where(
          and(
            eq(designAssets.isActive, true),
            eq(designAssets.type, 'background'),
            isNotNull(designAssets.fileUrl),
            sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
          ),
        )
        .orderBy(designAssets.displayOrder),
      db
        .select({
          id: nodSwatches.id,
          name: nodSwatches.name,
          paperType: nodSwatches.paperType,
          colorHex: nodSwatches.colorHex,
          previewUrl: nodSwatches.previewUrl,
          displayOrder: nodSwatches.displayOrder,
        })
        .from(nodSwatches)
        .where(
          and(
            eq(nodSwatches.isActive, true),
            isNotNull(nodSwatches.paperType),
            sql`(${nodSwatches.paperType} <> 'solid_color' OR ${nodSwatches.colorHex} ~ '^#[0-9A-Fa-f]{6}$')`,
          ),
        )
        .orderBy(nodSwatches.displayOrder),
      db
        .select({
          id: fonts.id,
          name: fonts.name,
          familyName: fonts.familyName,
          fileUrl: fonts.fileUrl,
          previewUrl: fonts.previewUrl,
          displayOrder: fonts.displayOrder,
        })
        .from(fonts)
        .where(eq(fonts.isActive, true))
        .orderBy(fonts.displayOrder),
      resolveDefaultDesign(),
    ])

    return { backgrounds, papers, swatches: papers, fonts: fontList, defaults }
  },
)

export const getDesignDefaults = createServerFn({ method: 'GET' }).handler(
  async () => resolveDefaultDesign(),
)

const MAX_PROXY_RESPONSE_BYTES = 10 * 1024 * 1024

export const proxyImageToDataUrl = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.array(z.url()).max(5).parse(data))
  .handler(async ({ data: urls }) => {
    await ensureSession()

    const allowedOrigin = getR2PublicUrl()
    for (const url of urls) {
      if (!url.startsWith(allowedOrigin + '/')) {
        throw new Error('URL not allowed')
      }
    }

    const results = await Promise.all(
      urls.map(async (url) => {
        try {
          const resp = await fetch(url, { signal: AbortSignal.timeout(10_000) })
          if (!resp.ok) return null
          const contentLength = resp.headers.get('content-length')
          if (contentLength && parseInt(contentLength, 10) > MAX_PROXY_RESPONSE_BYTES) return null
          const buf = Buffer.from(await resp.arrayBuffer())
          if (buf.byteLength > MAX_PROXY_RESPONSE_BYTES) return null
          const ct = resp.headers.get('content-type') || 'image/png'
          return `data:${ct};base64,${buf.toString('base64')}`
        } catch {
          return null
        }
      }),
    )
    return results
  })
