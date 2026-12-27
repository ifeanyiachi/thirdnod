import { and, eq, isNull } from 'drizzle-orm'
import { db } from './db'
import { nods } from './db/schema'

/**
 * Gifts and orders can only be added to a draft by the person writing it. A nod's id isn't
 * secret (it's on the public wall), so knowing one proves nothing.
 */
export async function assertOwnDraftNod(userId: string, nodId: string) {
  const [nod] = await db
    .select({ id: nods.id })
    .from(nods)
    .where(and(eq(nods.id, nodId), eq(nods.senderId, userId), eq(nods.status, 'draft'), isNull(nods.deletedAt)))
    .limit(1)
  if (!nod) throw new Error('Draft not found')
}
