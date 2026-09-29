import { and, eq, lte } from 'drizzle-orm'
import { db } from './db'
import { apiIdempotencyKeys } from './db/schema'

type IdempotencyDatabase = Pick<typeof db, 'insert' | 'select' | 'update' | 'delete'>

export async function claimIdempotencyKey(
  input: {
    scope: string
    key: string
    requestHash: string
    ttlMs?: number
  },
  database: IdempotencyDatabase = db,
) {
  const expiresAt = new Date(Date.now() + (input.ttlMs ?? 24 * 60 * 60 * 1000))
  const [created] = await database
    .insert(apiIdempotencyKeys)
    .values({
      scope: input.scope,
      key: input.key,
      requestHash: input.requestHash,
      expiresAt,
    })
    .onConflictDoNothing({ target: [apiIdempotencyKeys.scope, apiIdempotencyKeys.key] })
    .returning({ id: apiIdempotencyKeys.id })

  if (created) return { state: 'new' as const, id: created.id }

  const [existing] = await database
    .select({
      id: apiIdempotencyKeys.id,
      requestHash: apiIdempotencyKeys.requestHash,
      statusCode: apiIdempotencyKeys.statusCode,
      responseBody: apiIdempotencyKeys.responseBody,
      expiresAt: apiIdempotencyKeys.expiresAt,
    })
    .from(apiIdempotencyKeys)
    .where(
      and(
        eq(apiIdempotencyKeys.scope, input.scope),
        eq(apiIdempotencyKeys.key, input.key),
      ),
    )
    .limit(1)

  if (!existing) return { state: 'new' as const, id: null }
  if (existing.expiresAt <= new Date()) {
    const [reclaimed] = await database
      .update(apiIdempotencyKeys)
      .set({
        requestHash: input.requestHash,
        statusCode: null,
        responseBody: null,
        createdAt: new Date(),
        expiresAt,
      })
      .where(
        and(
          eq(apiIdempotencyKeys.id, existing.id),
          lte(apiIdempotencyKeys.expiresAt, new Date()),
        ),
      )
      .returning({ id: apiIdempotencyKeys.id })

    if (reclaimed) return { state: 'new' as const, id: reclaimed.id }
  }
  if (existing.requestHash !== input.requestHash) {
    return { state: 'conflict' as const, id: existing.id }
  }
  if (existing.statusCode && existing.responseBody) {
    return {
      state: 'replay' as const,
      id: existing.id,
      statusCode: existing.statusCode,
      responseBody: existing.responseBody,
    }
  }
  return { state: 'in_progress' as const, id: existing.id }
}

export async function releaseIdempotencyKey(
  id: string,
  database: IdempotencyDatabase = db,
) {
  await database.delete(apiIdempotencyKeys).where(eq(apiIdempotencyKeys.id, id))
}

export async function completeIdempotencyKey(
  id: string,
  response: { statusCode: number; responseBody: unknown },
  database: IdempotencyDatabase = db,
) {
  await database
    .update(apiIdempotencyKeys)
    .set({ statusCode: response.statusCode, responseBody: response.responseBody })
    .where(eq(apiIdempotencyKeys.id, id))
}
