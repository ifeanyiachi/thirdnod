import { z } from 'zod/v4'

/** Opaque, URL-safe cursor helpers shared by high-volume read paths. */
export function encodeCursor<T extends object>(value: T) {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url')
}

export function decodeCursor<T>(value: string | undefined, schema: z.ZodType<T>): T | null {
  if (!value) return null
  try {
    return schema.parse(JSON.parse(Buffer.from(value, 'base64url').toString('utf8')))
  } catch {
    throw new Error('Invalid cursor')
  }
}

export function pageCursor<T extends object>(
  rows: readonly T[],
  pageSize: number,
  cursorFor: (row: T) => Record<string, unknown>,
) {
  const hasMore = rows.length > pageSize
  const page = rows.slice(0, pageSize)
  const last = page.at(-1)
  return {
    page,
    hasMore,
    nextCursor: hasMore && last ? encodeCursor(cursorFor(last)) : null,
  }
}
