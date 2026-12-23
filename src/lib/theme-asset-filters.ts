import { and, eq, isNotNull, or, sql } from 'drizzle-orm'
import { designAssets, nodSwatches } from './db/schema'

const HEX = '^#[0-9A-Fa-f]{6}$'

/**
 * What a sender may pick, by what the row holds rather than its type label:
 * admin saves backgrounds as solid_color / texture / abstract / softwash, and
 * migrated rows are 'background'. Group card covers are never backgrounds.
 */
export const usableBackground = and(
  eq(designAssets.isActive, true),
  or(isNotNull(designAssets.fileUrl), sql`${designAssets.colorHex} ~ ${HEX}`),
  sql`not coalesce(${designAssets.metadata} @> '{"groupCover": true}'::jsonb, false)`,
)

/** A paper is an image or a solid colour. Rows with neither (old CSS overlays, "None") aren't choices. */
export const usablePaper = and(
  eq(nodSwatches.isActive, true),
  or(isNotNull(nodSwatches.previewUrl), sql`${nodSwatches.colorHex} ~ ${HEX}`),
)
