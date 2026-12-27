import { and, eq, isNull } from 'drizzle-orm'
import { db } from '../db'
import { groupNods, nods, workspaceMembers } from '../db/schema'

/**
 * Who may see a sent nod outside its own list, in one place:
 * - a personal nod: anyone;
 * - a workspace nod: people in that workspace now;
 * - a card on a group nod: only through the group's page, which knows when it's sent and who
 *   asked to stay anonymous. Its writer can still open their own.
 */
export async function canViewNod(
  nod: { senderId: string | null; workspaceId: string | null; groupNodId: string | null },
  userId: string | null,
): Promise<boolean> {
  if (nod.workspaceId) return !!userId && isActiveMember(nod.workspaceId, userId)
  if (nod.groupNodId) return !!userId && nod.senderId === userId
  return true
}

/** The sent nod, if this person (null when signed out) may see it. */
export async function findViewableNod(nodId: string, userId: string | null) {
  const [nod] = await db
    .select({ id: nods.id, senderId: nods.senderId, workspaceId: nods.workspaceId, groupNodId: nods.groupNodId })
    .from(nods)
    .where(and(eq(nods.id, nodId), eq(nods.status, 'published'), isNull(nods.deletedAt)))
    .limit(1)
  return nod && (await canViewNod(nod, userId)) ? nod : null
}

/** Whether this person may see and join in on a sent group nod. */
export async function canViewGroupNod(groupId: string, userId: string | null): Promise<boolean> {
  const [group] = await db
    .select({ workspaceId: groupNods.workspaceId })
    .from(groupNods)
    .where(and(eq(groupNods.id, groupId), eq(groupNods.status, 'published')))
    .limit(1)
  if (!group) return false
  return !group.workspaceId || (!!userId && isActiveMember(group.workspaceId, userId))
}

async function isActiveMember(workspaceId: string, userId: string): Promise<boolean> {
  const [member] = await db
    .select({ id: workspaceMembers.id })
    .from(workspaceMembers)
    .where(and(eq(workspaceMembers.workspaceId, workspaceId), eq(workspaceMembers.userId, userId), eq(workspaceMembers.status, 'active')))
    .limit(1)
  return !!member
}
