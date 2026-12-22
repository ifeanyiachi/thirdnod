import { and, eq } from 'drizzle-orm'
import { db } from './db'
import { designAssets, nodSwatches } from './db/schema'
import { usableBackground, usablePaper } from './theme-asset-filters'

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
          .where(and(eq(designAssets.id, selection.backgroundId), usableBackground))
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : null,
    selection.swatchId
      ? db
          .select({ id: nodSwatches.id })
          .from(nodSwatches)
          .where(and(eq(nodSwatches.id, selection.swatchId), usablePaper))
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : null,
  ])

  if (selection.backgroundId && !background) {
    throw new Error('Selected background is not an active background')
  }

  if (selection.swatchId && !paper) {
    throw new Error('Selected paper is not an active paper')
  }
}
