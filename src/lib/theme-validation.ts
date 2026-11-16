import { and, eq, isNotNull, sql } from 'drizzle-orm'
import { db } from './db'
import { designAssets, nodSwatches } from './db/schema'
import { isValidPaperColorHex } from './theme-validation.rules'

export { isValidPaperColorHex } from './theme-validation.rules'

export type ThemeSelection = {
  backgroundId?: string | null
  swatchId?: string | null
}

/**
 * Validates new theme selections against the shared asset rules. Existing
 * reads intentionally do not use this helper: legacy rows can still be
 * rendered while old JSON is being drained from the database.
 */
export async function validateThemeSelection(selection: ThemeSelection): Promise<void> {
  const [background, paper] = await Promise.all([
    selection.backgroundId
      ? db
          .select({ id: designAssets.id })
          .from(designAssets)
          .where(
            and(
              eq(designAssets.id, selection.backgroundId),
              eq(designAssets.type, 'background'),
              eq(designAssets.isActive, true),
              isNotNull(designAssets.fileUrl),
              sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : null,
    selection.swatchId
      ? db
          .select({ id: nodSwatches.id, paperType: nodSwatches.paperType, colorHex: nodSwatches.colorHex })
          .from(nodSwatches)
          .where(
            and(
              eq(nodSwatches.id, selection.swatchId),
              eq(nodSwatches.isActive, true),
              isNotNull(nodSwatches.paperType),
            ),
          )
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : null,
  ])

  if (selection.backgroundId && !background) {
    throw new Error('Selected background is not an active image background')
  }

  if (selection.swatchId && !paper) {
    throw new Error('Selected paper is not an active paper')
  }

  if (paper?.paperType === 'solid_color' && !isValidPaperColorHex(paper.colorHex)) {
    throw new Error('Selected solid-color paper has an invalid hex value')
  }
}
