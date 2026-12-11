import { createFileRoute } from '@tanstack/react-router'
import { and, eq, isNull, lt, ne, or } from 'drizzle-orm'
import { db } from '@/lib/db'
import { groupNods, groupNodContributors } from '@/lib/db/schema'
import { sendEmail, escapeHtml } from '@/lib/email'
import { env } from '@/lib/env'
import { contributorInviteUrl } from '@/lib/group-invite-links'

export const Route = createFileRoute('/api/cron/group-nudges')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const cronSecret = process.env.CRON_SECRET
        if (cronSecret) {
          const authHeader = request.headers.get('authorization')
          if (authHeader !== `Bearer ${cronSecret}`) {
            return new Response('Unauthorized', { status: 401 })
          }
        }

        try {
          const result = await processGroupNudges()
          return Response.json(result)
        } catch (error) {
          console.error('Group nudge cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

type NudgeType = '3-day' | '1-day' | 'past-deadline'

async function processGroupNudges() {
  const now = new Date()
  const oneDayMs = 24 * 60 * 60 * 1000

  const groups = await db
    .select()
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

    const deadline = group.submissionDeadline.getTime()
    const timeUntilDeadline = deadline - now.getTime()

    let nudgeType: NudgeType | null = null

    if (timeUntilDeadline > 2 * oneDayMs && timeUntilDeadline <= 3 * oneDayMs) {
      nudgeType = '3-day'
    } else if (timeUntilDeadline > 0 && timeUntilDeadline <= oneDayMs) {
      nudgeType = '1-day'
    } else if (timeUntilDeadline < 0 && timeUntilDeadline >= -oneDayMs) {
      nudgeType = 'past-deadline'
    }

    if (!nudgeType) {
      skipped++
      continue
    }

    const nudgeThreshold = new Date(now.getTime() - oneDayMs)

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

    for (const contributor of pendingContributors) {
      if (!contributor.contributorEmail) continue

      try {
        await sendNudgeEmail({
          to: contributor.contributorEmail,
          contributorName: contributor.contributorName,
          groupTitle: group.title ?? 'Group card',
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
  }

  return { sent, skipped, processedAt: now.toISOString() }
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
