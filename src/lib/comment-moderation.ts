import { and, eq, isNull, or, sql } from 'drizzle-orm'
import { getSession } from './auth.functions'
import { db } from './db'
import { groupNods, nodRecipients, nods } from './db/schema'

/**
 * Whether the signed-in user may delete anyone's comment on a personal nod or group nod: its
 * sender (or organizer) and its recipients can. Workspace nods keep "only your own".
 */
export async function canModerateComments(target: { nodId: string } | { groupId: string }): Promise<boolean> {
  const user = (await getSession())?.user
  if (!user) return false

  const isGroup = 'groupId' in target
  const [ownedRows, recipientRows] = await Promise.all([
    isGroup
      ? db
          .select({ ownerId: groupNods.organizerId })
          .from(groupNods)
          .where(and(eq(groupNods.id, target.groupId), isNull(groupNods.workspaceId)))
      : db
          .select({ ownerId: nods.senderId })
          .from(nods)
          .where(and(eq(nods.id, target.nodId), isNull(nods.workspaceId))),
    db
      .select({ id: nodRecipients.id })
      .from(nodRecipients)
      .where(
        and(
          isGroup ? eq(nodRecipients.groupNodId, target.groupId) : eq(nodRecipients.nodId, target.nodId),
          or(
            eq(nodRecipients.recipientUserId, user.id),
            eq(nodRecipients.claimedByUserId, user.id),
            // An unverified address proves nothing about who they are.
            user.emailVerified ? sql`lower(${nodRecipients.email}) = lower(${user.email})` : undefined,
          ),
        ),
      )
      .limit(1),
  ])

  const [personal] = ownedRows
  if (!personal) return false
  return personal.ownerId === user.id || recipientRows.length > 0
}
