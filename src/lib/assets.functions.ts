import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, eq } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { getR2PublicUrl } from './r2'
import { db } from './db'
import { designAssets, fonts, nodSwatches, platformSettings } from './db/schema'
import { usableBackground, usablePaper } from './theme-asset-filters'
import { THEME_PRESETS_KEY, usablePresets } from './theme-presets'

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
          .where(and(eq(designAssets.id, config.backgroundId), usableBackground))
          .then((r) => r[0] ?? null)
      : null,
    paperId
      ? db
          .select({
            id: nodSwatches.id,
            name: nodSwatches.name,
            colorHex: nodSwatches.colorHex,
            previewUrl: nodSwatches.previewUrl,
          })
          .from(nodSwatches)
          .where(and(eq(nodSwatches.id, paperId), usablePaper))
          .then((r) =>
            r[0] ? { ...r[0], paperType: r[0].previewUrl ? ('texture' as const) : ('solid_color' as const) } : null,
          )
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
    const [backgrounds, papers, fontList, defaults, presetRow] = await Promise.all([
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
        .where(usableBackground)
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
        .where(usablePaper)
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
      db
        .select({ value: platformSettings.value })
        .from(platformSettings)
        .where(eq(platformSettings.key, THEME_PRESETS_KEY))
        .limit(1),
    ])

    const presets = usablePresets(presetRow[0]?.value, { backgrounds, papers, fonts: fontList })
    return { backgrounds, papers, swatches: papers, fonts: fontList, defaults, presets }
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
