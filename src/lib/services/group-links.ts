import { and, eq } from 'drizzle-orm'
import { db } from '../db'
import { groupNodContributors, groupNods } from '../db/schema'
import { findByLink } from '../link-guesses'
import { isRecipientKey } from '../recipient-link'

/**
 * Which card a signing link opens, and whose seat. The code is either the card's own, shared with
 * everyone, or one person's. Links from before people had codes carry their row id instead (`?c=`).
 */
export function resolveInvite(code: string, contributorId?: string): Promise<{ groupId: string; contributorId: string | null } | null> {
  return findByLink('group', async () => {
    const [group] = await db.select({ id: groupNods.id }).from(groupNods).where(eq(groupNods.inviteCode, code)).limit(1)
    if (group) return { groupId: group.id, contributorId: contributorId ?? null }

    const [person] = await db
      .select({ id: groupNodContributors.id, groupId: groupNodContributors.groupNodId })
      .from(groupNodContributors)
      .where(eq(groupNodContributors.inviteCode, code))
      .limit(1)
    return person ? { groupId: person.groupId, contributorId: person.id } : null
  })
}

/** The card a `/c/` (public) or `/g/` (recipient) link opens. */
export async function findGroupByCode(kind: 'public' | 'recipient', code: string): Promise<string | null> {
  const column = kind === 'public' ? groupNods.publicCode : groupNods.recipientCode
  const found = await findByLink('group', async () => {
    const [group] = await db.select({ id: groupNods.id }).from(groupNods).where(eq(column, code)).limit(1)
    return group
  })
  return found?.id ?? null
}

/** Whether `key` is what the recipient's own link carries: their code, or the long key on cards sent before codes. */
export async function isRecipientOf(groupId: string, key: string): Promise<boolean> {
  if (isRecipientKey(groupId, key)) {
    // A card with a code is only opened by it, so a leaked link can be replaced.
    const [group] = await db.select({ code: groupNods.recipientCode }).from(groupNods).where(eq(groupNods.id, groupId)).limit(1)
    return !!group && group.code === null
  }
  const found = await findByLink('group', async () => {
    const [group] = await db
      .select({ id: groupNods.id })
      .from(groupNods)
      .where(and(eq(groupNods.id, groupId), eq(groupNods.recipientCode, key)))
      .limit(1)
    return group
  })
  return !!found
}
