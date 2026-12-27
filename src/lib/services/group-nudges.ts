import { and, eq, isNull, lt, ne, or } from 'drizzle-orm'
import { db } from '../db'
import { groupNods, groupNodContributors } from '../db/schema'
import { sendEmail, escapeHtml } from '../email'
import { nameForEmail } from '../email-templates'
import { env } from '../env'
import { scheduleEventIfNotExists } from '../event-queue'
import { contributorInviteUrl } from '../group-invite-links'

export type NudgeType = '3-day' | '1-day' | 'past-deadline'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** When each nudge goes out, relative to the card's submission deadline. */
const NUDGE_OFFSETS_MS: Record<NudgeType, number> = {
  '3-day': -3 * DAY_MS,
  '1-day': -DAY_MS,
  'past-deadline': 6 * HOUR_MS,
}

type NudgeGroup = Pick<typeof groupNods.$inferSelect, 'id' | 'organizerId' | 'title' | 'inviteCode'> & {
  submissionDeadline: Date
}

/**
 * Queue the deadline nudges for a group card. Call whenever its deadline is set
 * or changed. Each event carries the deadline it was made for, so events from
 * an earlier deadline do nothing (see sendGroupNudge); nudges whose time has
 * already passed are left to the daily group-nudges backup.
 */
export async function scheduleGroupNudges(groupId: string, deadline: Date | null, now = new Date()) {
  if (!deadline) return
  const deadlineIso = deadline.toISOString()
  for (const [nudgeType, offset] of Object.entries(NUDGE_OFFSETS_MS) as [NudgeType, number][]) {
    const runAt = new Date(deadline.getTime() + offset)
    if (runAt <= now) continue
    await scheduleEventIfNotExists(
      'group_nudge',
      runAt,
      { groupId, nudgeType, deadline: deadlineIso },
      `${groupId}:${nudgeType}:${deadlineIso}`,
    )
  }
}

/**
 * Send one queued nudge if the card is still an unsent draft with auto-nudge on
 * and the deadline it was queued for. Returns the number of emails sent.
 */
export async function sendGroupNudge(groupId: string, nudgeType: NudgeType, deadlineIso: string, now = new Date()) {
  const [group] = await db
    .select({
      id: groupNods.id,
      organizerId: groupNods.organizerId,
      title: groupNods.title,
      inviteCode: groupNods.inviteCode,
      submissionDeadline: groupNods.submissionDeadline,
    })
    .from(groupNods)
    .where(
      and(
        eq(groupNods.id, groupId),
        eq(groupNods.autoNudgeEnabled, true),
        eq(groupNods.status, 'draft'),
        isNull(groupNods.publishedAt),
      ),
    )
  if (!group?.submissionDeadline || group.submissionDeadline.toISOString() !== deadlineIso) return 0
  return nudgeGroupContributors({ ...group, submissionDeadline: group.submissionDeadline }, nudgeType, now)
}

/**
 * Daily backup for the group_nudge events: nudges cards inside a nudge window
 * (2-3 days before the deadline, the last day, or the day after it).
 */
export async function processGroupNudges() {
  const now = new Date()

  const groups = await db
    .select({
      id: groupNods.id,
      organizerId: groupNods.organizerId,
      title: groupNods.title,
      inviteCode: groupNods.inviteCode,
      submissionDeadline: groupNods.submissionDeadline,
    })
    .from(groupNods)
    .where(
      and(
        eq(groupNods.autoNudgeEnabled, true),
        eq(groupNods.status, 'draft'),
        isNull(groupNods.publishedAt),
      ),
    )

  let sent = 0
  let skipped = 0

  for (const group of groups) {
    if (!group.submissionDeadline) {
      skipped++
      continue
    }

    const timeUntilDeadline = group.submissionDeadline.getTime() - now.getTime()

    let nudgeType: NudgeType | null = null

    if (timeUntilDeadline > 2 * DAY_MS && timeUntilDeadline <= 3 * DAY_MS) {
      nudgeType = '3-day'
    } else if (timeUntilDeadline > 0 && timeUntilDeadline <= DAY_MS) {
      nudgeType = '1-day'
    } else if (timeUntilDeadline < 0 && timeUntilDeadline >= -DAY_MS) {
      nudgeType = 'past-deadline'
    }

    if (!nudgeType) {
      skipped++
      continue
    }

    sent += await nudgeGroupContributors({ ...group, submissionDeadline: group.submissionDeadline }, nudgeType, now)
  }

  return { sent, skipped, processedAt: now.toISOString() }
}

/** Email contributors who haven't signed and weren't nudged in the last day. */
async function nudgeGroupContributors(group: NudgeGroup, nudgeType: NudgeType, now: Date) {
  const nudgeThreshold = new Date(now.getTime() - DAY_MS)

  const pendingContributors = await db
    .select()
    .from(groupNodContributors)
    .where(
      and(
        eq(groupNodContributors.groupNodId, group.id),
        isNull(groupNodContributors.nodId),
        // Not the organizer's own seat (guests have no userId, hence the isNull).
        or(isNull(groupNodContributors.userId), ne(groupNodContributors.userId, group.organizerId)),
        or(
          isNull(groupNodContributors.nudgeSentAt),
          lt(groupNodContributors.nudgeSentAt, nudgeThreshold),
        ),
      ),
    )

  let sent = 0
  for (const contributor of pendingContributors) {
    if (!contributor.contributorEmail) continue

    try {
      await sendNudgeEmail({
        to: contributor.contributorEmail,
        contributorName: nameForEmail(contributor.contributorName),
        groupTitle: nameForEmail(group.title ?? 'Group card'),
        inviteUrl: contributorInviteUrl(env.APP_URL, group.inviteCode, contributor.id),
        nudgeType,
        deadline: group.submissionDeadline,
      })

      await db
        .update(groupNodContributors)
        .set({ nudgeSentAt: now, updatedAt: now })
        .where(eq(groupNodContributors.id, contributor.id))

      sent++
    } catch (error) {
      console.error(
        `Failed to send nudge to ${contributor.contributorEmail}:`,
        error,
      )
    }
  }
  return sent
}

async function sendNudgeEmail(opts: {
  to: string
  contributorName: string
  groupTitle: string
  inviteUrl: string
  nudgeType: NudgeType
  deadline: Date
}) {
  const inviteUrl = opts.inviteUrl
  const deadlineStr = opts.deadline.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const { subject, heading, message } = getNudgeCopy(opts.nudgeType, {
    name: opts.contributorName,
    title: opts.groupTitle,
    deadline: deadlineStr,
  })

  const html = `
    <div style="font-family: 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 24px; color: #1a1a1a;">
      <h1 style="font-size: 22px; font-weight: 600; margin-bottom: 16px; color: #1a1a1a;">${heading}</h1>
      <p style="font-size: 15px; line-height: 1.6; margin-bottom: 24px; color: #4a4a4a;">${message}</p>
      <a href="${inviteUrl}" style="display: inline-block; padding: 12px 28px; background-color: #c2553a; color: #ffffff; text-decoration: none; border-radius: 8px; font-size: 15px; font-weight: 500;">Sign the card</a>
      <p style="font-size: 13px; color: #999; margin-top: 32px;">You're receiving this because you were invited to sign "${escapeHtml(opts.groupTitle)}".</p>
    </div>
  `.trim()

  await sendEmail({ to: opts.to, subject, html })
}

function getNudgeCopy(
  type: NudgeType,
  ctx: { name: string; title: string; deadline: string },
) {
  const firstName = ctx.name.split(' ')[0]

  switch (type) {
    case '3-day':
      return {
        subject: `Reminder: Add your note to "${ctx.title}" by ${ctx.deadline}`,
        heading: `Hey ${escapeHtml(firstName!)}, don't forget!`,
        message: `You were invited to sign <strong>${escapeHtml(ctx.title)}</strong>. The deadline is <strong>${escapeHtml(ctx.deadline)}</strong> — that's just 3 days away. Take a moment to add your note before it's too late.`,
      }
    case '1-day':
      return {
        subject: `Last chance: "${ctx.title}" closes tomorrow`,
        heading: `Final reminder, ${escapeHtml(firstName!)}`,
        message: `The deadline for <strong>${escapeHtml(ctx.title)}</strong> is <strong>tomorrow</strong>. If you haven't added your note yet, now's the time.`,
      }
    case 'past-deadline':
      return {
        subject: `It's not too late to add your note to "${ctx.title}"`,
        heading: `It's not too late, ${escapeHtml(firstName!)}`,
        message: `The deadline for <strong>${escapeHtml(ctx.title)}</strong> has passed, but you can still add your note. We'd hate for your message to be missing from the collection.`,
      }
  }
}
