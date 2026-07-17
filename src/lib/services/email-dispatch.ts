import { eq, and } from 'drizzle-orm'
import { db } from '../db'
import {
  users,
  nodDeliveries,
  groupNodContributors,
} from '../db/schema'
import { sendEmail } from '../email'
import { buildEmailHtml, buildNotificationEmailHtml } from '../email-templates'
import { env } from '../env'
import { BRAND_COLOR } from '../constants'

export async function deliverNodEmail(
  nodId: string,
  slug: string | null,
  recipientEmail: string,
  recipientName: string,
  senderId: string,
) {
  const appUrl = env.APP_URL
  const nodUrl = `${appUrl}/n/${slug ?? nodId}`

  const [sender] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, senderId))
    .limit(1)

  const senderName = sender?.name || 'Someone'

  const html = buildEmailHtml({
    headerTitle: senderName,
    headerSubtitle: "You've received a nod from",
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${recipientName},<br><br>
            ${senderName} sent you a heartfelt nod on Thirdnod. Click the button below to read it.
          </p>`,
    ctaUrl: nodUrl,
    ctaLabel: 'Read your nod',
  })

  const text = `Hi ${recipientName},\n\n${senderName} sent you a nod on Thirdnod.\n\nRead it here: ${nodUrl}\n\nSent with love via Thirdnod`

  const result = await sendEmail({
    to: recipientEmail,
    subject: `${senderName} sent you a nod`,
    html,
    text,
  })

  await db.insert(nodDeliveries).values({
    nodId,
    channel: 'email',
    status: result.ok ? 'sent' : 'failed',
    deliveredAt: result.ok ? new Date() : null,
    errorMessage: result.error ?? null,
  })
}

export async function deliverGroupNodEmail(
  groupId: string,
  recipientEmail: string,
  recipientName: string,
  organizerName: string,
) {
  const appUrl = env.APP_URL
  const nodUrl = `${appUrl}/n/group/${groupId}`

  const html = buildEmailHtml({
    headerTitle: `Organized by ${organizerName}`,
    headerSubtitle: 'A group of people have a message for you',
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${recipientName},<br><br>
            A group of people came together to send you a heartfelt group nod on Thirdnod. Click below to read all their messages.
          </p>`,
    ctaUrl: nodUrl,
    ctaLabel: 'Read your group nod',
  })

  const text = `Hi ${recipientName},\n\nA group of people organized by ${organizerName} sent you a group nod on Thirdnod.\n\nRead it here: ${nodUrl}\n\nSent with love via Thirdnod`

  const result = await sendEmail({
    to: recipientEmail,
    subject: `${organizerName} and others sent you a group nod`,
    html,
    text,
  })

  await db.insert(nodDeliveries).values({
    groupNodId: groupId,
    channel: 'email',
    status: result.ok ? 'sent' : 'failed',
    deliveredAt: result.ok ? new Date() : null,
    errorMessage: result.error ?? null,
  })
}

export async function notifyContributorsOfPublish(
  groupId: string,
  recipientName: string,
  organizerName: string,
) {
  const contributors = await db
    .select({
      contributorEmail: groupNodContributors.contributorEmail,
      contributorName: groupNodContributors.contributorName,
    })
    .from(groupNodContributors)
    .where(
      and(
        eq(groupNodContributors.groupNodId, groupId),
        eq(groupNodContributors.isApproved, true),
      ),
    )

  const appUrl = env.APP_URL
  const viewUrl = `${appUrl}/n/group/${groupId}`

  for (const c of contributors) {
    if (!c.contributorEmail) continue

    const html = buildNotificationEmailHtml({
      headerTitle: 'The group nod has been published!',
      bodyHtml: `<p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${c.contributorName},<br><br>
            The group nod for <strong>${recipientName}</strong>, organized by ${organizerName}, has been published. Your message is now part of it!
          </p>`,
      ctaUrl: viewUrl,
      ctaLabel: 'View group nod',
    })

    sendEmail({
      to: c.contributorEmail,
      subject: `The group nod for ${recipientName} is live!`,
      html,
      text: `The group nod for ${recipientName} has been published! View it at: ${viewUrl}`,
    }).catch(console.error)
  }
}

export async function sendWorkspaceNodEmail(opts: {
  recipientEmail: string
  senderName: string
  workspaceName: string
  workspaceSlug: string
}) {
  const appUrl = env.APP_URL

  await sendEmail({
    to: opts.recipientEmail,
    subject: `${opts.senderName} sent you a nod in ${opts.workspaceName}`,
    html: `
      <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="margin: 0 0 16px;">You've received a nod!</h2>
        <p style="color: #555; line-height: 1.6;">
          <strong>${opts.senderName}</strong> sent you a nod in
          <strong>${opts.workspaceName}</strong> on Thirdnod.
        </p>
        <a href="${appUrl}/workspace/${opts.workspaceSlug}/wall"
           style="display: inline-block; margin-top: 16px; padding: 12px 24px; background: ${BRAND_COLOR}; color: #fff; text-decoration: none; border-radius: 9999px; font-weight: 500;">
          View on the Wall
        </a>
      </div>
    `,
  }).catch(console.error)
}

export async function sendSpotlightReceivedEmail(opts: {
  recipientEmail: string
  recipientName: string
  senderName: string
  workspaceSlug: string
  spotlightId: string
  pointsAwarded?: number
}) {
  const appUrl = env.APP_URL
  const spotlightUrl = `${appUrl}/workspace/${opts.workspaceSlug}/spotlights/${opts.spotlightId}`

  const pointsLine =
    opts.pointsAwarded && opts.pointsAwarded > 0
      ? ` You also received <strong>${opts.pointsAwarded} points</strong>.`
      : ''

  const html = buildEmailHtml({
    headerTitle: "You've been spotlighted!",
    headerSubtitle: `${opts.senderName} recognized you`,
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
          Hi ${opts.recipientName},<br><br>
          <strong>${opts.senderName}</strong> just spotlighted you on Thirdnod.${pointsLine} Click below to see what they said.
        </p>`,
    ctaUrl: spotlightUrl,
    ctaLabel: 'View Spotlight',
  })

  const text = `Hi ${opts.recipientName},\n\n${opts.senderName} spotlighted you on Thirdnod.${opts.pointsAwarded ? ` You received ${opts.pointsAwarded} points.` : ''}\n\nView it here: ${spotlightUrl}\n\nSent with love via Thirdnod`

  await sendEmail({
    to: opts.recipientEmail,
    subject: `${opts.senderName} spotlighted you!`,
    html,
    text,
  })
}

export async function sendSpotlightRejectedEmail(opts: {
  recipientEmail: string
  recipientName: string
  rejectionNote?: string
  workspaceSlug: string
  spotlightId: string
}) {
  const appUrl = env.APP_URL
  const spotlightUrl = `${appUrl}/workspace/${opts.workspaceSlug}/spotlights/${opts.spotlightId}`

  const noteLine = opts.rejectionNote
    ? `<p style="margin:16px 0 24px;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;"><strong>Feedback:</strong> ${opts.rejectionNote}</p>`
    : ''

  const html = buildEmailHtml({
    headerTitle: 'Your spotlight was returned',
    bodyHtml: `<p style="margin:0 0 ${opts.rejectionNote ? '0' : '24px'};font-size:15px;line-height:1.6;color:#44403c;">
          Hi ${opts.recipientName},<br><br>
          Your spotlight submission was returned for revision by a workspace admin. You can edit and resubmit it.
        </p>${noteLine}`,
    ctaUrl: spotlightUrl,
    ctaLabel: 'View & Edit Spotlight',
  })

  const text = `Hi ${opts.recipientName},\n\nYour spotlight was returned for revision.${opts.rejectionNote ? ` Feedback: ${opts.rejectionNote}` : ''}\n\nEdit it here: ${spotlightUrl}\n\nSent with love via Thirdnod`

  await sendEmail({
    to: opts.recipientEmail,
    subject: 'Your spotlight was returned for revision',
    html,
    text,
  })
}

export async function sendBadgeEarnedEmail(opts: {
  recipientEmail: string
  badgeName: string
  badgeEmoji: string
  workspaceName: string
  workspaceSlug: string
  note?: string
}) {
  const appUrl = env.APP_URL
  const feedUrl = `${appUrl}/workspace/${opts.workspaceSlug}/feed`

  const noteLine = opts.note
    ? `<p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;">"${opts.note}"</p>`
    : ''

  const html = buildEmailHtml({
    headerTitle: `${opts.badgeEmoji} Badge Earned!`,
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 ${opts.note ? '16px' : '24px'};font-size:15px;line-height:1.6;color:#44403c;">
          Congratulations! You've earned the <strong>"${opts.badgeName}"</strong> badge in ${opts.workspaceName}.
        </p>${noteLine}`,
    ctaUrl: feedUrl,
    ctaLabel: 'View in Feed',
  })

  await sendEmail({
    to: opts.recipientEmail,
    subject: `${opts.badgeEmoji} You earned the "${opts.badgeName}" badge!`,
    html,
    text: `Congratulations! You've earned the "${opts.badgeName}" badge in ${opts.workspaceName}.${opts.note ? ` Note: ${opts.note}` : ''}\n\nView it here: ${feedUrl}\n\nSent with love via Thirdnod`,
  })
}

export async function sendLevelUpEmail(opts: {
  recipientEmail: string
  levelName: string
  level: number
  workspaceName: string
  workspaceSlug: string
}) {
  const appUrl = env.APP_URL
  const feedUrl = `${appUrl}/workspace/${opts.workspaceSlug}/feed`

  const html = buildEmailHtml({
    headerTitle: `⬆️ Level Up!`,
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
          You've reached <strong>Level ${opts.level} — ${opts.levelName}</strong> in ${opts.workspaceName}. Keep up the great work!
        </p>`,
    ctaUrl: feedUrl,
    ctaLabel: 'View in Feed',
  })

  await sendEmail({
    to: opts.recipientEmail,
    subject: `⬆️ You've leveled up to ${opts.levelName}!`,
    html,
    text: `You've reached Level ${opts.level} — ${opts.levelName} in ${opts.workspaceName}. Keep up the great work!\n\nView it here: ${feedUrl}\n\nSent with love via Thirdnod`,
  })
}

export async function sendStreakReminderEmail(opts: {
  recipientEmail: string
  recipientName: string
  currentStreak: number
  workspaceName: string
  workspaceSlug: string
}) {
  const appUrl = env.APP_URL
  const feedUrl = `${appUrl}/workspace/${opts.workspaceSlug}/feed`
  const firstName = opts.recipientName.split(' ')[0]

  const html = buildEmailHtml({
    headerTitle: `🔥 Keep your streak alive!`,
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
          Hey ${firstName}, you have a <strong>${opts.currentStreak}-week streak</strong> going in ${opts.workspaceName}! Don't let it expire — send a quick recognition to keep it alive.
        </p>`,
    ctaUrl: feedUrl,
    ctaLabel: 'Send a Recognition',
  })

  await sendEmail({
    to: opts.recipientEmail,
    subject: `🔥 Your ${opts.currentStreak}-week streak is about to expire!`,
    html,
    text: `Hey ${firstName}, you have a ${opts.currentStreak}-week streak in ${opts.workspaceName}! Send a recognition to keep it alive.\n\nGo here: ${feedUrl}\n\nSent with love via Thirdnod`,
  })
}

export async function sendNominationFeedbackEmail(opts: {
  recipientEmail: string
  programName: string
  programEmoji: string | null
  feedbackLines: string[]
  workspaceName: string
  workspaceSlug: string
}) {
  const appUrl = env.APP_URL
  const awardsUrl = `${appUrl}/workspace/${opts.workspaceSlug}/awards`
  const emoji = opts.programEmoji || '🏆'

  const quotesHtml = opts.feedbackLines
    .map(
      (line) =>
        `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;">${line}</p>`,
    )
    .join('')

  const html = buildEmailHtml({
    headerTitle: `${emoji} You were nominated!`,
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#44403c;">
          Great news! You were nominated for <strong>${opts.programName}</strong>. Here's what ${opts.feedbackLines.length === 1 ? 'was' : 'people'} said about you:
        </p>${quotesHtml}`,
    ctaUrl: awardsUrl,
    ctaLabel: 'View Awards',
  })

  const quotesText = opts.feedbackLines.join('\n')

  await sendEmail({
    to: opts.recipientEmail,
    subject: `${emoji} You were nominated for ${opts.programName}!`,
    html,
    text: `Great news! You were nominated for ${opts.programName}.\n\n${quotesText}\n\nView awards: ${awardsUrl}\n\nSent with love via Thirdnod`,
  })
}
