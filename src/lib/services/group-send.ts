import { and, count, eq, isNotNull, lte } from 'drizzle-orm'
import { db } from '../db'
import { groupNodContributors, groupNods, nodRecipients } from '../db/schema'
import { deliverGroupNodEmail, notifyContributorsOfPublish } from './email-dispatch'

/** Approved cards with a message: the ones the recipient will see. */
export async function countSendableCards(groupId: string): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(groupNodContributors)
    .where(
      and(
        eq(groupNodContributors.groupNodId, groupId),
        eq(groupNodContributors.isApproved, true),
        isNotNull(groupNodContributors.nodId),
      ),
    )
  return row?.value ?? 0
}

/**
 * Sends a draft group card: marks it published, emails the recipient when asked
 * to, and tells contributors. The status change is a single conditional update,
 * so a card is published at most once even if "send now" and the scheduled-send
 * cron race. Returns false when someone else already sent (or it's no longer due).
 */
export async function publishGroup(
  groupId: string,
  {
    organizerName,
    emailRecipient,
    dueBy,
  }: {
    organizerName: string
    /** Email the card to the recipient's address on file. */
    emailRecipient: boolean
    /** Cron only: publish just when its scheduled time is at or before this. */
    dueBy?: Date
  },
): Promise<boolean> {
  const now = new Date()
  const claimed = await db
    .update(groupNods)
    .set({ status: 'published', publishedAt: now, scheduledPublishAt: null, updatedAt: now })
    .where(
      and(
        eq(groupNods.id, groupId),
        eq(groupNods.status, 'draft'),
        ...(dueBy ? [lte(groupNods.scheduledPublishAt, dueBy)] : []),
      ),
    )
    .returning({ id: groupNods.id })
  if (claimed.length === 0) return false

  const [recipient] = await db
    .select({ recipientName: nodRecipients.recipientName, email: nodRecipients.email })
    .from(nodRecipients)
    .where(eq(nodRecipients.groupNodId, groupId))

  if (emailRecipient && recipient?.email) {
    deliverGroupNodEmail(groupId, recipient.email, recipient.recipientName, organizerName).catch(console.error)
  }
  notifyContributorsOfPublish(groupId, recipient?.recipientName ?? 'someone special', organizerName).catch(console.error)
  return true
}
