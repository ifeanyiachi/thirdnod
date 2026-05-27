import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { db } from './db'
import { designAssets, fonts, noteSwatches } from './db/schema'

export const getActiveAssets = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [backgrounds, swatchList, fontList] = await Promise.all([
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
        .where(eq(designAssets.isActive, true))
        .orderBy(designAssets.displayOrder),
      db
        .select({
          id: noteSwatches.id,
          name: noteSwatches.name,
          previewUrl: noteSwatches.previewUrl,
          displayOrder: noteSwatches.displayOrder,
        })
        .from(noteSwatches)
        .where(eq(noteSwatches.isActive, true))
        .orderBy(noteSwatches.displayOrder),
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
    ])

    return { backgrounds, swatches: swatchList, fonts: fontList }
  },
)
