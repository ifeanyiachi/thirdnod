import { and, eq, isNull } from 'drizzle-orm'
import { db } from '../db'
import { giftLinks, nodRecipients, orders, users } from '../db/schema'
import { sendEmail } from '../email'
import { buildEmailHtml, escapeHtml, nameForEmail } from '../email-templates'
import { env } from '../env'
import { findNodEmailAddress } from '../nod-publish'

/**
 * Emails the recipient of a nod the link to its gift, once. Never the password: a mistyped address
 * would then have both. The sender passes that on, and sees whether this went out.
 */
export async function emailGiftLink(giftLinkId: string): Promise<void> {
  const [gift] = await db
    .select({
      token: giftLinks.token,
      senderName: users.name,
      recipientName: nodRecipients.recipientName,
      email: nodRecipients.email,
      recipientUserId: nodRecipients.recipientUserId,
    })
    .from(giftLinks)
    .innerJoin(orders, eq(orders.id, giftLinks.orderId))
    .innerJoin(nodRecipients, eq(nodRecipients.nodId, orders.nodId))
    .innerJoin(users, eq(users.id, giftLinks.createdByUserId))
    .where(and(eq(giftLinks.id, giftLinkId), eq(giftLinks.status, 'pending'), isNull(giftLinks.linkEmailedAt)))
    .limit(1)
  const to = gift && (await findNodEmailAddress(gift))
  if (!to) return

  // Fulfilment can run twice: only the call that marks it sends it.
  const [mine] = await db
    .update(giftLinks)
    .set({ linkEmailedAt: new Date() })
    .where(and(eq(giftLinks.id, giftLinkId), isNull(giftLinks.linkEmailedAt)))
    .returning({ id: giftLinks.id })
  if (!mine) return

  const sender = nameForEmail(gift.senderName) || 'Someone'
  const recipient = nameForEmail(gift.recipientName)
  const url = `${env.APP_URL}/gift/${gift.token}`
  const result = await sendEmail({
    to,
    subject: `${sender} sent you a gift`,
    html: buildEmailHtml({
      headerTitle: sender,
      headerSubtitle: "You've received a gift from",
      bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(recipient)},<br><br>
            ${escapeHtml(sender)} sent you a gift with their nod. You’ll need a password to claim it: ${escapeHtml(sender)} will send it to you, or you can ask them for it.
          </p>`,
      ctaUrl: url,
      ctaLabel: 'Claim your gift',
    }),
    text: `Hi ${recipient},\n\n${sender} sent you a gift with their nod. You'll need a password to claim it: ${sender} will send it to you, or you can ask them for it.\n\nClaim it here: ${url}\n\nSent with love via Thirdnod`,
  }).catch((error: unknown) => ({ ok: false, error: String(error) }))
  if (result.ok) return

  // The sender can still pass the link on themselves, and shouldn't be told it was emailed.
  console.error('[gift-link] Emailing the link failed:', result.error)
  await db.update(giftLinks).set({ linkEmailedAt: null }).where(eq(giftLinks.id, giftLinkId))
}
