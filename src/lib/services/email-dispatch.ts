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
