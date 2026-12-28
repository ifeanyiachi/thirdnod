import { eq, and, isNotNull } from 'drizzle-orm'
import { db } from '../db'
import {
  users,
  nodDeliveries,
  groupNods,
  groupNodContributors,
  nodRecipients,
} from '../db/schema'
import { sendEmail } from '../email'
import { buildEmailHtml, buildNotificationEmailHtml, escapeHtml, nameForEmail } from '../email-templates'
import { env } from '../env'
import { BRAND_COLOR } from '../constants'
import { buildGroupThanksEmail } from '../group-thanks-email'
import { publicCardPath } from '../group-invite-links'

/**
 * Emails the recipient and records the outcome. Resolves to whether the mail server took it.
 * Callers check the sender's allowance first (see claimEmail).
 */
export async function deliverNodEmail(
  nodId: string,
  slug: string | null,
  recipientEmail: string,
  typedName: string,
  senderId: string,
): Promise<boolean> {
  const recipientName = nameForEmail(typedName)
  const appUrl = env.APP_URL
  const nodUrl = `${appUrl}/n/${slug ?? nodId}`

  const [sender] = await db
    .select({ name: users.name })
    .from(users)
    .where(eq(users.id, senderId))
    .limit(1)

  const senderName = nameForEmail(sender?.name ?? '') || 'Someone'

  const html = buildEmailHtml({
    headerTitle: senderName,
    headerSubtitle: "You've received a nod from",
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(recipientName)},<br><br>
            ${escapeHtml(senderName)} sent you a heartfelt nod on Thirdnod. Click the button below to read it.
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
  return result.ok
}

export async function deliverGroupNodEmail(
  groupId: string,
  /** Their own link (recipientLink). */
  nodUrl: string,
  recipientEmail: string,
  typedName: string,
  organizer: string,
): Promise<boolean> {
  const recipientName = nameForEmail(typedName)
  const organizerName = nameForEmail(organizer)

  const html = buildEmailHtml({
    headerTitle: `Organized by ${organizerName}`,
    headerSubtitle: 'A group of people have a message for you',
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(recipientName)},<br><br>
            A group of people signed a card for you on Thirdnod. Open it to read all their messages.
          </p>`,
    ctaUrl: nodUrl,
    ctaLabel: 'Open your card',
  })

  const text = `Hi ${recipientName},\n\nA group of people organized by ${organizerName} signed a card for you on Thirdnod.\n\nRead it here: ${nodUrl}\n\nSent with love via Thirdnod`

  const result = await sendEmail({
    to: recipientEmail,
    subject: `${organizerName} and others signed a card for you`,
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
  return result.ok
}

export async function notifyContributorsOfPublish(
  group: { id: string; publicCode: string | null },
  typedName: string,
  organizer: string,
) {
  const recipientName = nameForEmail(typedName)
  const organizerName = nameForEmail(organizer)
  const contributors = await db
    .select({
      contributorEmail: groupNodContributors.contributorEmail,
      contributorName: groupNodContributors.contributorName,
    })
    .from(groupNodContributors)
    .where(
      and(
        eq(groupNodContributors.groupNodId, group.id),
        eq(groupNodContributors.isApproved, true),
      ),
    )

  const viewUrl = `${env.APP_URL}${publicCardPath(group)}`

  const sends: Promise<unknown>[] = []
  for (const c of contributors) {
    if (!c.contributorEmail) continue

    const html = buildNotificationEmailHtml({
      headerTitle: 'The card has been sent!',
      bodyHtml: `<p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(nameForEmail(c.contributorName))},<br><br>
            The group card for <strong>${escapeHtml(recipientName)}</strong>, organized by ${escapeHtml(organizerName)}, has been sent. Your message is part of it!
          </p>`,
      ctaUrl: viewUrl,
      ctaLabel: 'See the card',
    })

    sends.push(sendEmail({
      to: c.contributorEmail,
      subject: `${recipientName}'s card has been sent`,
      html,
      text: `The group card for ${recipientName} has been sent! See it at: ${viewUrl}`,
    }).catch(console.error))
  }
  await Promise.all(sends)
}

/** Tell signed contributors when the recipient leaves a thank-you note. */
export async function notifyContributorsOfThanks(groupId: string, note: string) {
  const [group] = await db
    .select({ id: groupNods.id, publicCode: groupNods.publicCode, recipientName: nodRecipients.recipientName })
    .from(groupNods)
    .innerJoin(nodRecipients, eq(nodRecipients.groupNodId, groupNods.id))
    .where(eq(groupNods.id, groupId))
    .limit(1)

  if (!group) return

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
        isNotNull(groupNodContributors.nodId),
      ),
    )

  const viewUrl = `${env.APP_URL}${publicCardPath(group)}`
  await Promise.all(
    contributors
      .filter((contributor) => !!contributor.contributorEmail)
      .map(async (contributor) => {
        const email = buildGroupThanksEmail({
          recipientName: nameForEmail(group.recipientName),
          contributorName: nameForEmail(contributor.contributorName),
          note: nameForEmail(note, 1000),
          viewUrl,
        })
        await sendEmail({ to: contributor.contributorEmail!, ...email })
      }),
  )
}

/**
 * Tell the organizer that the recipient gave (or changed) their delivery address. The address
 * itself stays on the dashboard: the recipient was told only the organizer will see it.
 */
export async function notifyOrganizerOfGiftAddress(groupId: string, changed: boolean) {
  const [group] = await db
    .select({ email: users.email, organizerName: users.name, recipientName: nodRecipients.recipientName })
    .from(groupNods)
    .innerJoin(users, eq(users.id, groupNods.organizerId))
    .innerJoin(nodRecipients, eq(nodRecipients.groupNodId, groupNods.id))
    .where(eq(groupNods.id, groupId))
    .limit(1)
  if (!group) return

  const dashboardUrl = `${env.APP_URL}/groups/${groupId}`
  const what = changed ? 'changed the delivery address for their gift' : 'added a delivery address for their gift'
  const result = await sendEmail({
    to: group.email,
    subject: `${group.recipientName} ${what}`,
    html: buildNotificationEmailHtml({
      headerTitle: changed ? 'The delivery address changed' : 'You can send the gift now',
      bodyHtml: `<p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(group.organizerName)},<br><br>
            <strong>${escapeHtml(group.recipientName)}</strong> opened the group card and ${what}. You’ll find it on the card’s page.
          </p>`,
      ctaUrl: dashboardUrl,
      ctaLabel: 'See the address',
    }),
    text: `Hi ${group.organizerName},\n\n${group.recipientName} opened the group card and ${what}. See it here: ${dashboardUrl}\n\nSent with love via Thirdnod`,
  })
  if (!result.ok) throw new Error(result.error)
}

/** The recipient wants to change a saved address. It stays locked until the organizer allows it. */
export async function notifyOrganizerOfAddressRequest(groupId: string) {
  const [group] = await db
    .select({ email: users.email, organizerName: users.name, recipientName: nodRecipients.recipientName })
    .from(groupNods)
    .innerJoin(users, eq(users.id, groupNods.organizerId))
    .innerJoin(nodRecipients, eq(nodRecipients.groupNodId, groupNods.id))
    .where(eq(groupNods.id, groupId))
    .limit(1)
  if (!group) return

  const dashboardUrl = `${env.APP_URL}/groups/${groupId}`
  const recipientName = nameForEmail(group.recipientName)
  const organizerName = nameForEmail(group.organizerName)
  const result = await sendEmail({
    to: group.email,
    subject: `${recipientName} asked to change their delivery address`,
    html: buildNotificationEmailHtml({
      headerTitle: 'Can they change the address?',
      bodyHtml: `<p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(organizerName)},<br><br>
            Someone using <strong>${escapeHtml(recipientName)}</strong>’s card link asked to change the delivery address for their gift. Check with ${escapeHtml(recipientName)} first, then allow it on the card’s page. Until then the address stays as it is.
          </p>`,
      ctaUrl: dashboardUrl,
      ctaLabel: 'Go to the card',
    }),
    text: `Hi ${organizerName},\n\nSomeone using ${recipientName}'s card link asked to change the delivery address for their gift. Check with ${recipientName} first, then allow it here: ${dashboardUrl}\n\nUntil then the address stays as it is.\n\nSent with love via Thirdnod`,
  })
  if (!result.ok) throw new Error(result.error)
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
      <div style="font-family: 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
        <h2 style="margin: 0 0 16px;">You've received a nod!</h2>
        <p style="color: #555; line-height: 1.6;">
          <strong>${escapeHtml(opts.senderName)}</strong> sent you a nod in
          <strong>${escapeHtml(opts.workspaceName)}</strong> on Thirdnod.
        </p>
        <a href="${appUrl}/workspace/${opts.workspaceSlug}/wall"
           style="display: inline-block; margin-top: 16px; padding: 12px 24px; background: ${BRAND_COLOR}; color: #fff; text-decoration: none; border-radius: 9999px; font-weight: 500;">
          View on the Wall
        </a>
      </div>
    `,
  }).catch(console.error)
}

export async function sendHighlightReceivedEmail(opts: {
  recipientEmail: string
  recipientName: string
  senderName: string
  workspaceSlug: string
  highlightId: string
  pointsAwarded?: number
}) {
  const appUrl = env.APP_URL
  const highlightUrl = `${appUrl}/workspace/${opts.workspaceSlug}/highlights/${opts.highlightId}`

  const pointsLine =
    opts.pointsAwarded && opts.pointsAwarded > 0
      ? ` You also received <strong>${opts.pointsAwarded} points</strong>.`
      : ''

  const html = buildEmailHtml({
    headerTitle: "You've been highlighted!",
    headerSubtitle: `${opts.senderName} recognized you`,
    bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
          Hi ${escapeHtml(opts.recipientName)},<br><br>
          <strong>${escapeHtml(opts.senderName)}</strong> just highlighted you on Thirdnod.${pointsLine} Click below to see what they said.
        </p>`,
    ctaUrl: highlightUrl,
    ctaLabel: 'View Highlight',
  })

  const text = `Hi ${opts.recipientName},\n\n${opts.senderName} highlighted you on Thirdnod.${opts.pointsAwarded ? ` You received ${opts.pointsAwarded} points.` : ''}\n\nView it here: ${highlightUrl}\n\nSent with love via Thirdnod`

  await sendEmail({
    to: opts.recipientEmail,
    subject: `${opts.senderName} highlighted you!`,
    html,
    text,
  })
}

export async function sendHighlightRejectedEmail(opts: {
  recipientEmail: string
  recipientName: string
  rejectionNote?: string
  workspaceSlug: string
  highlightId: string
}) {
  const appUrl = env.APP_URL
  const highlightUrl = `${appUrl}/workspace/${opts.workspaceSlug}/highlights/${opts.highlightId}`

  const noteLine = opts.rejectionNote
    ? `<p style="margin:16px 0 24px;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;"><strong>Feedback:</strong> ${escapeHtml(opts.rejectionNote)}</p>`
    : ''

  const html = buildEmailHtml({
    headerTitle: 'Your highlight was returned',
    bodyHtml: `<p style="margin:0 0 ${opts.rejectionNote ? '0' : '24px'};font-size:15px;line-height:1.6;color:#44403c;">
          Hi ${escapeHtml(opts.recipientName)},<br><br>
          Your highlight submission was returned for revision by a workspace admin. You can edit and resubmit it.
        </p>${noteLine}`,
    ctaUrl: highlightUrl,
    ctaLabel: 'View & Edit Highlight',
  })

  const text = `Hi ${opts.recipientName},\n\nYour highlight was returned for revision.${opts.rejectionNote ? ` Feedback: ${opts.rejectionNote}` : ''}\n\nEdit it here: ${highlightUrl}\n\nSent with love via Thirdnod`

  await sendEmail({
    to: opts.recipientEmail,
    subject: 'Your highlight was returned for revision',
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
    ? `<p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;">"${escapeHtml(opts.note)}"</p>`
    : ''

  const html = buildEmailHtml({
    headerTitle: `${opts.badgeEmoji} Badge Earned!`,
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 ${opts.note ? '16px' : '24px'};font-size:15px;line-height:1.6;color:#44403c;">
          Congratulations! You've earned the <strong>"${escapeHtml(opts.badgeName)}"</strong> badge in ${escapeHtml(opts.workspaceName)}.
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
          You've reached <strong>Level ${opts.level} — ${escapeHtml(opts.levelName)}</strong> in ${escapeHtml(opts.workspaceName)}. Keep up the great work!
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
          Hey ${escapeHtml(firstName)}, you have a <strong>${opts.currentStreak}-week streak</strong> going in ${escapeHtml(opts.workspaceName)}! Don't let it expire — send a quick recognition to keep it alive.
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

export async function sendWeeklyEngagementDigestEmail(opts: {
  recipientEmail: string
  recipientName: string
  workspaceName: string
  workspaceSlug: string
  teamSize: number
  avgScore: number
  scoreDelta: number
  gapCount: number
}) {
  const appUrl = env.APP_URL
  const insightsUrl = `${appUrl}/workspace/${opts.workspaceSlug}/insights`
  const firstName = opts.recipientName.split(' ')[0]

  const trendIcon = opts.scoreDelta > 0 ? '📈' : opts.scoreDelta < 0 ? '📉' : '➡️'
  const trendLabel = opts.scoreDelta > 0
    ? `up ${opts.scoreDelta.toFixed(1)} pts`
    : opts.scoreDelta < 0
      ? `down ${Math.abs(opts.scoreDelta).toFixed(1)} pts`
      : 'unchanged'

  const gapLine = opts.gapCount > 0
    ? `<p style="margin:12px 0 0;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;">⚠️ <strong>${opts.gapCount} team member${opts.gapCount > 1 ? 's' : ''}</strong> haven't been recognized in 14+ days.</p>`
    : ''

  const html = buildEmailHtml({
    headerTitle: '📊 Weekly Team Engagement',
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#44403c;">
          Hey ${escapeHtml(firstName)}, here's your team's weekly engagement summary:
        </p>
        <table style="width:100%;border-collapse:collapse;margin:0 0 16px;">
          <tr>
            <td style="padding:12px 16px;background:#f5f5f4;border-radius:8px 0 0 8px;">
              <strong style="font-size:20px;color:#1c1917;">${opts.teamSize}</strong>
              <br><span style="font-size:12px;color:#78716c;">Team Members</span>
            </td>
            <td style="padding:12px 16px;background:#f5f5f4;">
              <strong style="font-size:20px;color:#1c1917;">${opts.avgScore.toFixed(0)}</strong>
              <br><span style="font-size:12px;color:#78716c;">Avg Score</span>
            </td>
            <td style="padding:12px 16px;background:#f5f5f4;border-radius:0 8px 8px 0;">
              <strong style="font-size:20px;color:#1c1917;">${trendIcon}</strong>
              <br><span style="font-size:12px;color:#78716c;">${trendLabel}</span>
            </td>
          </tr>
        </table>${gapLine}`,
    ctaUrl: insightsUrl,
    ctaLabel: 'View Insights',
  })

  await sendEmail({
    to: opts.recipientEmail,
    subject: `📊 Weekly team engagement: avg score ${opts.avgScore.toFixed(0)}, ${trendLabel}`,
    html,
    text: `Hey ${firstName}, your team's weekly engagement summary:\n\nTeam: ${opts.teamSize} members | Avg Score: ${opts.avgScore.toFixed(0)} | Trend: ${trendLabel}${opts.gapCount > 0 ? `\n\n⚠️ ${opts.gapCount} team member(s) haven't been recognized in 14+ days.` : ''}\n\nView insights: ${insightsUrl}\n\nSent with love via Thirdnod`,
  }).catch(console.error)
}

export async function sendRecognitionGapNudgeEmail(opts: {
  recipientEmail: string
  recipientName: string
  memberName: string
  daysSince: number
  workspaceName: string
  workspaceSlug: string
}) {
  const appUrl = env.APP_URL
  const nodUrl = `${appUrl}/workspace/${opts.workspaceSlug}/feed`
  const firstName = opts.recipientName.split(' ')[0]

  const html = buildNotificationEmailHtml({
    headerTitle: '👋 Recognition Reminder',
    bodyHtml: `<p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
          Hey ${escapeHtml(firstName)}, you haven't recognized <strong>${escapeHtml(opts.memberName)}</strong> in <strong>${opts.daysSince} days</strong>. A quick shoutout can go a long way!
        </p>`,
    ctaUrl: nodUrl,
    ctaLabel: 'Send a Nod',
  })

  await sendEmail({
    to: opts.recipientEmail,
    subject: `👋 You haven't recognized ${opts.memberName} in ${opts.daysSince} days`,
    html,
    text: `Hey ${firstName}, you haven't recognized ${opts.memberName} in ${opts.daysSince} days. Send a quick nod: ${nodUrl}\n\nSent with love via Thirdnod`,
  }).catch(console.error)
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
  const emoji = '🏆'

  const quotesHtml = opts.feedbackLines
    .map(
      (line) =>
        `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#44403c;background:#fef3c7;padding:12px 16px;border-radius:8px;">${escapeHtml(line)}</p>`,
    )
    .join('')

  const html = buildEmailHtml({
    headerTitle: `${emoji} You were nominated!`,
    headerSubtitle: opts.workspaceName,
    bodyHtml: `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#44403c;">
          Great news! You were nominated for <strong>${escapeHtml(opts.programName)}</strong>. Here's what ${opts.feedbackLines.length === 1 ? 'was' : 'people'} said about you:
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
