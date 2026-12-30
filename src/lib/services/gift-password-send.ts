import { and, desc, eq, inArray, isNotNull, or } from 'drizzle-orm'
import { db } from '../db'
import { giftLinks, nodDeliveries, nodRecipients, orders, users } from '../db/schema'
import { sendEmail } from '../email'
import { buildEmailHtml, escapeHtml, nameForEmail } from '../email-templates'
import { formatGiftPassword } from '../gift-password'
import { whatsAppState, type WhatsAppState } from '../nod-order-state'
import { findNodEmailAddress } from '../nod-publish'
import { rateLimit } from '../rate-limit'
import { emailedTo } from '../recipient.types'
import { queueGiftPassword } from './whatsapp-dispatch'

export type PasswordChannel = 'whatsapp' | 'email'

/** Where we can send a gift's password for its sender, and how the last one went. */
export type PasswordSend = {
  /** The number or address, as the sender knows it. Null when we have no way to reach them there. */
  whatsApp: string | null
  email: string | null
  last: { via: PasswordChannel; state: WhatsAppState } | null
  /** We send them the claim link ourselves, on WhatsApp. */
  linkOnWhatsApp: boolean
}

/** By gift link. Only gifts sent with a nod have a recipient, so others have no entry. */
export async function loadPasswordSends(gifts: { id: string; nodId: string | null }[]): Promise<Map<string, PasswordSend>> {
  const nodIds = gifts.flatMap((gift) => gift.nodId ?? [])
  if (nodIds.length === 0) return new Map()
  const [recipients, deliveries] = await Promise.all([
    db
      .select({ nodId: nodRecipients.nodId, email: nodRecipients.email, recipientUserId: nodRecipients.recipientUserId, phone: nodRecipients.phoneNumber })
      .from(nodRecipients)
      .where(inArray(nodRecipients.nodId, nodIds)),
    db
      .select({ nodId: nodDeliveries.nodId, giftLinkId: nodDeliveries.giftLinkId, channel: nodDeliveries.channel, status: nodDeliveries.status, awaitingReply: nodDeliveries.awaitingReply })
      .from(nodDeliveries)
      .where(and(inArray(nodDeliveries.nodId, nodIds), or(eq(nodDeliveries.channel, 'whatsapp'), isNotNull(nodDeliveries.giftLinkId))))
      .orderBy(desc(nodDeliveries.createdAt)),
  ])

  return new Map(
    gifts.flatMap((gift) => {
      const recipient = recipients.find((r) => r.nodId === gift.nodId)
      if (!recipient) return []
      const nodOnWhatsApp = whatsAppState(deliveries.find((d) => d.nodId === gift.nodId && !d.giftLinkId))
      // Someone who never got our first message can't say YES to it, so the password would never go.
      const reachable = nodOnWhatsApp !== null && nodOnWhatsApp !== 'failed'
      const last = deliveries.find((d) => d.giftLinkId === gift.id)
      return [[gift.id, {
        whatsApp: reachable ? recipient.phone : null,
        email: emailedTo({ email: recipient.email ?? '', recipientUserId: recipient.recipientUserId }) || null,
        last: last ? { via: last.channel === 'whatsapp' ? 'whatsapp' as const : 'email' as const, state: whatsAppState(last)! } : null,
        linkOnWhatsApp: reachable,
      }]]
    }),
  )
}

const DAY_MS = 24 * 60 * 60_000

/** Sends a gift's password to the nod's recipient because its sender asked us to. Throws what to tell the sender. */
export async function sendGiftPassword(giftLinkId: string, senderId: string, via: PasswordChannel): Promise<PasswordSend['last']> {
  const [gift] = await db
    .select({
      status: giftLinks.status,
      expiresAt: giftLinks.expiresAt,
      password: giftLinks.claimPassword,
      orderStatus: orders.status,
      nodId: orders.nodId,
      senderName: users.name,
      recipientName: nodRecipients.recipientName,
      email: nodRecipients.email,
      recipientUserId: nodRecipients.recipientUserId,
    })
    .from(giftLinks)
    .innerJoin(orders, eq(orders.id, giftLinks.orderId))
    .innerJoin(nodRecipients, eq(nodRecipients.nodId, orders.nodId))
    .innerJoin(users, eq(users.id, giftLinks.createdByUserId))
    .where(and(eq(giftLinks.id, giftLinkId), eq(giftLinks.createdByUserId, senderId)))
    .limit(1)
  if (!gift?.nodId || !gift.password) throw new Error('This gift has no password to send')
  if (gift.status !== 'pending' || gift.expiresAt < new Date() || gift.orderStatus === 'cancelled' || gift.orderStatus === 'refunded') {
    throw new Error('This gift has already been claimed or has expired')
  }

  const { ok } = await rateLimit({ name: 'gift-password-send', key: giftLinkId, limit: 5, windowMs: DAY_MS })
  if (!ok) throw new Error('You’ve sent this password several times today. Try again tomorrow, or send it yourself.')

  if (via === 'whatsapp') {
    const phone = (await loadPasswordSends([{ id: giftLinkId, nodId: gift.nodId }])).get(giftLinkId)?.whatsApp
    const state = phone ? await queueGiftPassword({ giftLinkId, nodId: gift.nodId, phone }) : 'failed'
    if (state === 'failed') throw new Error('We can’t message them on WhatsApp. Send them the password yourself.')
    return { via, state }
  }

  const to = await findNodEmailAddress(gift)
  if (!to) throw new Error('We don’t have an email address for them. Send them the password yourself.')
  const sender = nameForEmail(gift.senderName) || 'Someone'
  const recipient = nameForEmail(gift.recipientName)
  const password = formatGiftPassword(gift.password)
  const intro = `Here is the password for the gift ${sender} sent you:`
  const next = 'Open the claim link we sent you and enter it there. Only share it with someone you’d let claim your gift.'
  const result = await sendEmail({
    to,
    subject: 'The password for your gift',
    html: buildEmailHtml({
      headerTitle: sender,
      headerSubtitle: "You've received a gift from",
      bodyHtml: `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#44403c;">Hi ${escapeHtml(recipient)},<br><br>${escapeHtml(intro)}</p>
          <p style="margin:0 0 16px;font-size:26px;font-weight:700;letter-spacing:3px;text-align:center;color:#1c1917;">${escapeHtml(password)}</p>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">${escapeHtml(next)}</p>`,
    }),
    text: `Hi ${recipient},\n\n${intro}\n\n${password}\n\n${next}\n\nSent with love via Thirdnod`,
  }).catch((error: unknown) => ({ ok: false, error: String(error) }))
  if (!result.ok) {
    console.error('[gift-password] Emailing the password failed:', result.error)
    throw new Error('We couldn’t email the password. Try again, or send it yourself.')
  }
  const now = new Date()
  await db.insert(nodDeliveries).values({ nodId: gift.nodId, giftLinkId, channel: 'email', status: 'sent', deliveredAt: now })
  return { via, state: 'sent' }
}
