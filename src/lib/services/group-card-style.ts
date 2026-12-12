import { inArray } from 'drizzle-orm'
import { db } from '../db'
import { designAssets, fonts, nodSwatches } from '../db/schema'
import { readNodCustomization } from '../nod.types'
import type { CoverFont } from '../group-cover'

/** How one signed card looks: the contributor's background, swatch and font. */
export type CardStyle = {
  background: { colorHex: string | null; fileUrl: string | null } | null
  swatch: { previewUrl: string | null; colorHex: string | null } | null
  font: CoverFont | null
}

/**
 * Resolves each card's stored customization into what the reveal and the
 * dashboard thumbnails draw. Three lookups for any number of cards.
 */
export async function resolveCardStyles(
  cards: { id: string; customization: unknown }[],
): Promise<Map<string, CardStyle>> {
  const custs = cards.map((c) => ({ id: c.id, cust: readNodCustomization(c.customization) }))
  const bgIds = custs.flatMap((c) => (c.cust.backgroundId ? [c.cust.backgroundId] : []))
  const swatchIds = custs.flatMap((c) => (c.cust.swatchId ? [c.cust.swatchId] : []))
  const fontIds = custs.flatMap((c) => (c.cust.fontId ? [c.cust.fontId] : []))

  const [bgRows, swatchRows, fontRows] = await Promise.all([
    bgIds.length
      ? db
          .select({ id: designAssets.id, colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
          .from(designAssets)
          .where(inArray(designAssets.id, bgIds))
      : [],
    swatchIds.length
      ? db
          .select({ id: nodSwatches.id, previewUrl: nodSwatches.previewUrl, colorHex: nodSwatches.colorHex })
          .from(nodSwatches)
          .where(inArray(nodSwatches.id, swatchIds))
      : [],
    fontIds.length
      ? db
          .select({ id: fonts.id, familyName: fonts.familyName, fileUrl: fonts.fileUrl })
          .from(fonts)
          .where(inArray(fonts.id, fontIds))
      : [],
  ])

  const bgMap = new Map(bgRows.map((r) => [r.id, { colorHex: r.colorHex, fileUrl: r.fileUrl }]))
  const swatchMap = new Map(swatchRows.map((r) => [r.id, { previewUrl: r.previewUrl, colorHex: r.colorHex }]))
  const fontMap = new Map(fontRows.map((r) => [r.id, r]))

  return new Map(
    custs.map(({ id, cust }) => [
      id,
      {
        background: cust.backgroundId ? bgMap.get(cust.backgroundId) ?? null : null,
        swatch: cust.swatchId ? swatchMap.get(cust.swatchId) ?? null : null,
        font: cust.fontId ? fontMap.get(cust.fontId) ?? null : null,
      },
    ]),
  )
}
