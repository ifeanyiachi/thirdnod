import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, sql } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { getR2PublicUrl } from './r2'
import { db } from './db'
import { designAssets, fonts, nodSwatches, platformSettings } from './db/schema'

export type DefaultDesignConfig = {
  backgroundId?: string
  swatchId?: string
  fontId?: string
}

export type ResolvedDefaults = {
  background: { id: string; colorHex: string | null; fileUrl: string | null } | null
  swatch: { id: string; previewUrl: string | null } | null
  font: { id: string; familyName: string; fileUrl: string } | null
}

async function resolveDefaultDesign(): Promise<ResolvedDefaults> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'default_design'))
    .limit(1)

  const config = (row?.value ?? {}) as DefaultDesignConfig
  const result: ResolvedDefaults = { background: null, swatch: null, font: null }

  const fetches = await Promise.all([
    config.backgroundId
      ? db.select({ id: designAssets.id, colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
          .from(designAssets).where(eq(designAssets.id, config.backgroundId)).then((r) => r[0] ?? null)
      : null,
    config.swatchId
      ? db.select({ id: nodSwatches.id, previewUrl: nodSwatches.previewUrl })
          .from(nodSwatches).where(eq(nodSwatches.id, config.swatchId)).then((r) => r[0] ?? null)
      : null,
    config.fontId
      ? db.select({ id: fonts.id, familyName: fonts.familyName, fileUrl: fonts.fileUrl })
          .from(fonts).where(eq(fonts.id, config.fontId)).then((r) => r[0] ?? null)
      : null,
  ])

  result.background = fetches[0]
  result.swatch = fetches[1]
  result.font = fetches[2]

  return result
}

export const getActiveAssets = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [backgrounds, swatchList, fontList, defaults] = await Promise.all([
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
            sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
          ),
        )
        .orderBy(designAssets.displayOrder),
      db
        .select({
          id: nodSwatches.id,
          name: nodSwatches.name,
          previewUrl: nodSwatches.previewUrl,
          displayOrder: nodSwatches.displayOrder,
        })
        .from(nodSwatches)
        .where(eq(nodSwatches.isActive, true))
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

    return { backgrounds, swatches: swatchList, fonts: fontList, defaults }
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
