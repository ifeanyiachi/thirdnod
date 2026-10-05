import { and, eq, inArray } from 'drizzle-orm'
import { db } from '../db'
import { designAssets, fonts } from '../db/schema'
import {
  COVER_FONT_NAMES,
  toCoverDesign,
  type CoverDesign,
  type CoverFont,
  type GroupCoverData,
} from '../group-cover'

type StoredCover = {
  coverDesignId: string | null
  coverAccent: string | null
  coverFontId: string | null
  coverPhotoUrl: string | null
}

/**
 * Resolves a group's stored cover choices into what <GroupCover /> renders.
 * Null when nothing is set, so groups created before covers render as before.
 */
export async function resolveGroupCover(group: StoredCover): Promise<GroupCoverData | null> {
  const { coverDesignId, coverAccent, coverFontId, coverPhotoUrl } = group
  const key = 'group'
  return (await resolveGroupCovers([{ id: key, coverDesignId, coverAccent, coverFontId, coverPhotoUrl }])).get(key) ?? null
}

/** The same for many groups at once (the /groups list): two lookups in total. */
export async function resolveGroupCovers(
  groups: (StoredCover & { id: string })[],
): Promise<Map<string, GroupCoverData | null>> {
  const designIds = [...new Set(groups.flatMap((g) => (g.coverDesignId ? [g.coverDesignId] : [])))]
  const fontIds = [...new Set(groups.flatMap((g) => (g.coverFontId ? [g.coverFontId] : [])))]

  const [designRows, fontRows] = await Promise.all([
    designIds.length
      ? db
          .select({ id: designAssets.id, name: designAssets.name, fileUrl: designAssets.fileUrl, metadata: designAssets.metadata })
          .from(designAssets)
          .where(inArray(designAssets.id, designIds))
      : [],
    fontIds.length
      ? db
          .select({ id: fonts.id, familyName: fonts.familyName, fileUrl: fonts.fileUrl })
          .from(fonts)
          .where(inArray(fonts.id, fontIds))
      : [],
  ])
  const designs = new Map(designRows.map((r) => [r.id, toCoverDesign(r)]))
  const fontMap = new Map(fontRows.map((r) => [r.id, r]))

  return new Map(
    groups.map((g) => {
      const { coverDesignId, coverAccent, coverFontId, coverPhotoUrl } = g
      if (!coverDesignId && !coverAccent && !coverFontId && !coverPhotoUrl) return [g.id, null]
      const design = coverDesignId ? designs.get(coverDesignId) ?? null : null
      return [
        g.id,
        {
          designId: design?.id ?? null,
          pattern: design?.pattern ?? null,
          imageUrl: design?.pattern ? null : (design?.imageUrl ?? null),
          accent: coverAccent ?? design?.accent ?? null,
          font: coverFontId ? fontMap.get(coverFontId) ?? null : null,
          photoUrl: coverPhotoUrl,
        },
      ]
    }),
  )
}

/** Everything the cover picker offers: active cover designs and the name fonts. */
export async function loadCoverOptions(): Promise<{
  designs: CoverDesign[]
  fonts: { modern: CoverFont | null; handwritten: CoverFont | null }
}> {
  const [designRows, fontRows] = await Promise.all([
    db
      .select({ id: designAssets.id, name: designAssets.name, fileUrl: designAssets.fileUrl, metadata: designAssets.metadata })
      .from(designAssets)
      .where(eq(designAssets.isActive, true))
      .orderBy(designAssets.displayOrder),
    db
      .select({ id: fonts.id, name: fonts.name, familyName: fonts.familyName, fileUrl: fonts.fileUrl })
      .from(fonts)
      .where(and(eq(fonts.isActive, true), inArray(fonts.name, Object.values(COVER_FONT_NAMES)))),
  ])
  const font = (name: string) => {
    const row = fontRows.find((f) => f.name === name)
    return row ? { id: row.id, familyName: row.familyName, fileUrl: row.fileUrl } : null
  }
  return {
    designs: designRows.map(toCoverDesign).filter((d): d is CoverDesign => d !== null),
    fonts: { modern: font(COVER_FONT_NAMES.modern), handwritten: font(COVER_FONT_NAMES.handwritten) },
  }
}

/** True when the id belongs to an active cover design (not an individual-card background). */
export async function isCoverDesign(id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: designAssets.id, name: designAssets.name, fileUrl: designAssets.fileUrl, metadata: designAssets.metadata })
    .from(designAssets)
    .where(and(eq(designAssets.id, id), eq(designAssets.isActive, true)))
  return !!row && toCoverDesign(row) !== null
}
