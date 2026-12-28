import { and, count, eq, isNotNull, lte } from 'drizzle-orm'
import { db } from '../db'
import { groupNodContributors, groupNods, nodRecipients, users } from '../db/schema'
import { deliverGroupNodEmail, notifyContributorsOfPublish } from './email-dispatch'
import { claimEmail } from './email-limits'
import { recipientLink } from '../recipient-link'
import { generateCode } from '../slug'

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
 * cron race. Returns false when someone else already sent (or it's no longer due),
 * else whether the recipient was emailed, and their link. Callers check the organizer's email
 * allowance first (see claimEmail).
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
    /** Scheduled sends only: publish just when its scheduled time is at or before this. */
    dueBy?: Date
  },
): Promise<false | { emailed: boolean; recipientUrl: string }> {
  const now = new Date()
  const claimed = await db
    .update(groupNods)
    .set({
      status: 'published',
      publishedAt: now,
      scheduledPublishAt: null,
      publicCode: generateCode(),
      recipientCode: generateCode(),
      updatedAt: now,
    })
    .where(
      and(
        eq(groupNods.id, groupId),
        eq(groupNods.status, 'draft'),
        ...(dueBy ? [lte(groupNods.scheduledPublishAt, dueBy)] : []),
      ),
    )
    .returning({ id: groupNods.id, publicCode: groupNods.publicCode, recipientCode: groupNods.recipientCode })
  const [group] = claimed
  if (!group) return false
  const recipientUrl = recipientLink(group)

  const [recipient] = await db
    .select({ recipientName: nodRecipients.recipientName, email: nodRecipients.email })
    .from(nodRecipients)
    .where(eq(nodRecipients.groupNodId, groupId))

  // Awaited: Vercel can freeze the function once it responds, losing unsent email.
  const [emailed] = await Promise.all([
    emailRecipient && recipient?.email
      ? deliverGroupNodEmail(groupId, recipientUrl, recipient.email, recipient.recipientName, organizerName).catch((err) => {
          console.error('[publishGroup] Emailing the card failed:', err)
          return false
        })
      : false,
    notifyContributorsOfPublish(group, recipient?.recipientName ?? 'someone special', organizerName).catch(console.error),
  ])
  return { emailed, recipientUrl }
}

/**
 * Send one scheduled group card if it is still a draft and its time has come.
 * The group_scheduled_send event and the group-scheduled-sends backup cron both
 * call this, so a cancelled or rescheduled card is left alone.
 */
export async function sendScheduledGroup(groupId: string, now = new Date()): Promise<'sent' | 'skipped' | 'not_due'> {
  const [group] = await db
    .select({ id: groupNods.id, organizerId: users.id, organizerName: users.name, recipientEmail: nodRecipients.email })
    .from(groupNods)
    .innerJoin(users, eq(users.id, groupNods.organizerId))
    .leftJoin(nodRecipients, eq(nodRecipients.groupNodId, groupNods.id))
    .where(
      and(
        eq(groupNods.id, groupId),
        eq(groupNods.status, 'draft'),
        isNotNull(groupNods.scheduledPublishAt),
        lte(groupNods.scheduledPublishAt, now),
      ),
    )
  if (!group) return 'not_due'

  // Every card was removed after scheduling: don't send an empty card. Clear
  // the schedule so the organizer sees it's no longer set.
  if ((await countSendableCards(groupId)) === 0) {
    await db.update(groupNods).set({ scheduledPublishAt: null, updatedAt: now }).where(eq(groupNods.id, groupId))
    return 'skipped'
  }
  // Over today's email limit: nobody is here to share the link instead, so leave it scheduled.
  // The daily backup cron tries again.
  if (group.recipientEmail && !(await claimEmail(group.organizerId, 'nod', group.recipientEmail))) return 'skipped'

  // Scheduling always delivers by email (see sendProblem).
  const sent = await publishGroup(groupId, { organizerName: group.organizerName, emailRecipient: true, dueBy: now })
  return sent ? 'sent' : 'skipped'
}
