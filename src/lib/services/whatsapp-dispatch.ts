import { and, asc, eq, gt, inArray, isNotNull, isNull, lt, lte, ne, notInArray, sql } from 'drizzle-orm'
import { hashContributorEmail } from '../contributor-email-hash'
import { db } from '../db'
import { giftLinks, groupNods, nodDeliveries, nodRecipients, nods, orders, users, whatsappOptIns, whatsappOptOuts } from '../db/schema'
import { nameForEmail } from '../email-templates'
import { env } from '../env'
import { formatGiftPassword } from '../gift-password'
import type { WhatsAppState } from '../nod-order-state'
import { keepAlive } from '../queue-kick'
import { bookQueueWake } from '../queue-wake'
import { rateLimit } from '../rate-limit'
import { recipientLink } from '../recipient-link'
import { getWhatsAppStatus, sendWhatsAppText, whatsAppEnabled } from '../wasender'
import { toWhatsAppNumber } from '../whatsapp-number'
import { claimWhatsApp } from './email-limits'
import { resolveRecipientGifts } from './group-gifts'
import { findGiftForRecipient, type NodGift } from './nod-gift'

/**
 * Sends nods on WhatsApp from our own number. Each one waits in nod_deliveries, and a worker
 * sends them one at a time: WhatsApp bans numbers that send in bursts, and the provider's
 * account protection takes one message every 5 seconds.
 *
 * Someone who hasn't said YES to us yet is asked first, without a link: links from strangers get
 * numbers reported, and replies keep ours in good standing. The link follows their YES.
 */

const GAP_MS = 6_000
/** A run stops after this long, so it never holds up the process-queue request it may be part of. */
const RUN_MS = 15_000
const MAX_ATTEMPTS = 6
const FIRST_CHECK_MS = 2 * 60_000
const NEXT_CHECK_MS = 60 * 60_000
const STOP_CHECKING_AFTER_MS = 24 * 60 * 60_000
/** A send with no recorded result after this long was cut off. */
const INTERRUPTED_AFTER_MS = 10 * 60_000
/** Asked this recently, a number isn't asked again: its new nods wait for the same YES. */
const ASK_AGAIN_AFTER_MS = 24 * 60 * 60_000
const EXCERPT_LENGTH = 120
/** How long a link message waits for its gift's claim link, made moments after the payment. */
const WAIT_FOR_GIFT_MS = 5 * 60_000
const GIFT_CHECK_MS = 10_000

type Target = { nodId: string } | { groupNodId: string }

/** The same number always gives the same hash, so limits and opt-outs work without storing it. */
const hashNumber = (number: string) => hashContributorEmail(number)!

async function isListed(list: typeof whatsappOptIns | typeof whatsappOptOuts, phoneHash: string): Promise<boolean> {
  const rows = await db.select({ phoneHash: list.phoneHash }).from(list).where(eq(list.phoneHash, phoneHash)).limit(1)
  return rows.length > 0
}

const isWaitingFor = (phoneHash: string) => and(eq(nodDeliveries.phoneHash, phoneHash), eq(nodDeliveries.awaitingReply, true))

/** Gives up on every nod waiting for this number's YES. Their senders see it and can share the link. */
const failWaiting = (phoneHash: string, errorMessage: string) =>
  db
    .update(nodDeliveries)
    .set({ status: 'failed', errorMessage, awaitingReply: false, runAt: null, updatedAt: new Date() })
    .where(isWaitingFor(phoneHash))

/**
 * Acts on a reply to our number. STOP: never message them again. YES: send the links of the nods
 * waiting for it. Anything else, or a YES to nothing, is left alone.
 */
export async function handleWhatsAppReply(from: string, text: string): Promise<void> {
  const number = toWhatsAppNumber(from)
  if (!number) return
  const phoneHash = hashNumber(number)

  if (/^\s*(stop|unsubscribe)[\s.!]*$/i.test(text)) {
    await db.insert(whatsappOptOuts).values({ phoneHash }).onConflictDoNothing()
    await failWaiting(phoneHash, 'Opted out')
    return
  }

  if (!/^\s*(yes|yeah|yep|yup|y)\b/i.test(text) || (await isListed(whatsappOptOuts, phoneHash))) return
  const now = new Date()
  const released = await db
    .update(nodDeliveries)
    .set({ status: 'pending', awaitingReply: false, attempts: 0, providerMessageId: null, errorMessage: null, repliedAt: now, deliveredAt: null, readAt: null, runAt: now, updatedAt: now })
    .where(isWaitingFor(phoneHash))
    .returning({ id: nodDeliveries.id })
  if (released.length === 0) return
  await db.insert(whatsappOptIns).values({ phoneHash }).onConflictDoNothing()
  startWorker()
}

function startWorker() {
  keepAlive(processWhatsAppDeliveries().catch((error) => console.error('[whatsapp] Sending failed:', error)))
}

/**
 * Queues a sent nod for its recipient's WhatsApp and starts the worker. Null when WhatsApp is
 * off or there's no number; the sender then shares the link. Never throws, so it can't undo a send.
 */
export async function queueWhatsApp(
  target: Target,
  { phone, senderId, paid = false }: { phone: string | null; senderId: string; /** Paid nods don't count towards the limits. */ paid?: boolean },
): Promise<WhatsAppState | null> {
  if (!phone || !whatsAppEnabled()) return null
  const number = toWhatsAppNumber(phone)
  if (!number) return 'failed'
  const phoneHash = hashNumber(number)
  let awaitingReply: boolean
  try {
    if (await isListed(whatsappOptOuts, phoneHash)) return 'failed'
    const claim = paid ? 'ok' : await claimWhatsApp(senderId, phoneHash)
    if (claim !== 'ok') return claim
    awaitingReply = !(await isListed(whatsappOptIns, phoneHash))
    await db.insert(nodDeliveries).values({ ...target, channel: 'whatsapp', status: 'pending', runAt: new Date(), phoneHash, awaitingReply })
  } catch (error) {
    console.error('[whatsapp] Queueing failed:', error)
    return 'failed'
  }
  startWorker()
  return awaitingReply ? 'waiting' : 'sending'
}

/**
 * Queues the password of a nod's gift, replacing one that hasn't gone out. Until they say YES to the
 * nod it waits with it, and isn't asked about separately.
 */
export async function queueGiftPassword({ giftLinkId, nodId, phone }: { giftLinkId: string; nodId: string; phone: string }): Promise<'waiting' | 'sending' | 'failed'> {
  const number = toWhatsAppNumber(phone)
  if (!number || !whatsAppEnabled()) return 'failed'
  const phoneHash = hashNumber(number)
  if (await isListed(whatsappOptOuts, phoneHash)) return 'failed'
  const awaitingReply = !(await isListed(whatsappOptIns, phoneHash))
  await db.delete(nodDeliveries).where(eq(nodDeliveries.giftLinkId, giftLinkId))
  await db.insert(nodDeliveries).values({ nodId, giftLinkId, channel: 'whatsapp', status: 'pending', runAt: awaitingReply ? null : new Date(), phoneHash, awaitingReply })
  if (!awaitingReply) startWorker()
  return awaitingReply ? 'waiting' : 'sending'
}

/** Marks a link as the one in our message, so opening it can be told apart (useWhatsAppOpened). */
function trackedLink(link: string) {
  const url = new URL(link)
  url.searchParams.set('w', '1')
  return url.toString()
}

/** Who a queued message goes to and what it says, or null when the nod is gone. */
async function composeMessage(delivery: { nodId: string | null; groupNodId: string | null; giftLinkId: string | null; awaitingReply: boolean }) {
  if (delivery.giftLinkId) return composePassword(delivery.giftLinkId)
  const ask = delivery.awaitingReply
  if (delivery.groupNodId) {
    const [group] = await db
      .select({
        id: groupNods.id,
        recipientCode: groupNods.recipientCode,
        from: users.name,
        recipientName: nodRecipients.recipientName,
        phone: nodRecipients.phoneNumber,
      })
      .from(groupNods)
      .innerJoin(users, eq(users.id, groupNods.organizerId))
      .innerJoin(nodRecipients, eq(nodRecipients.groupNodId, groupNods.id))
      .where(and(eq(groupNods.id, delivery.groupNodId), eq(groupNods.status, 'published')))
      .limit(1)
    if (!group) return null
    // Its gifts, and where to deliver them, are in the card itself.
    const gift: NodGift | null = (await resolveRecipientGifts(group.id)).length > 0 ? { kind: 'inside' } : null
    return { phone: group.phone, gift, text: whatsAppText({ ...group, gift, url: ask ? null : trackedLink(recipientLink(group)), isGroup: true }) }
  }

  const [nod] = await db
    .select({
      id: nods.id,
      slug: nods.slug,
      message: nods.messageBody,
      from: users.name,
      recipientName: nodRecipients.recipientName,
      phone: nodRecipients.phoneNumber,
    })
    .from(nods)
    .innerJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
    .leftJoin(users, eq(users.id, nods.senderId))
    .where(and(eq(nods.id, delivery.nodId!), eq(nods.status, 'published'), isNull(nods.deletedAt)))
    .limit(1)
  if (!nod) return null
  const gift = await findGiftForRecipient(nod.id)
  return { phone: nod.phone, gift, text: whatsAppText({ ...nod, gift, url: ask ? null : trackedLink(`${env.APP_URL}/n/${nod.slug ?? nod.id}`), isGroup: false }) }
}

/** The password as it is now, or null once there is nothing left to claim with it. */
async function composePassword(giftLinkId: string) {
  const [gift] = await db
    .select({
      password: giftLinks.claimPassword,
      from: users.name,
      recipientName: nodRecipients.recipientName,
      phone: nodRecipients.phoneNumber,
    })
    .from(giftLinks)
    .innerJoin(orders, eq(orders.id, giftLinks.orderId))
    .innerJoin(nodRecipients, eq(nodRecipients.nodId, orders.nodId))
    .innerJoin(users, eq(users.id, giftLinks.createdByUserId))
    .where(and(eq(giftLinks.id, giftLinkId), eq(giftLinks.status, 'pending'), gt(giftLinks.expiresAt, new Date()), notInArray(orders.status, ['cancelled', 'refunded'])))
    .limit(1)
  if (!gift?.password) return null
  return { phone: gift.phone, gift: null, text: giftPasswordText({ ...gift, password: gift.password }) }
}

export function giftPasswordText({ recipientName, from, password }: { recipientName: string; from: string; password: string }) {
  return [
    `Hi ${nameForEmail(recipientName) || 'there'}, here’s the password for the gift ${nameForEmail(from) || 'someone'} sent you on Thirdnod:`,
    `*${formatGiftPassword(password)}*`,
    'Open your claim link and enter it there.',
  ].join('\n\n')
}

/**
 * The start of a nod on one line. Links in it are broken up like the ones in names, so our number
 * never passes on a sender's link.
 */
export function nodExcerpt(message: string): string {
  const text = nameForEmail(message.replace(/<[^>]*>/g, ' '), message.length * 4)
  const letters = [...text]
  if (letters.length <= EXCERPT_LENGTH) return text
  // Up to the last whole word, or a hard cut when there is no space to cut at.
  const cut = letters.slice(0, EXCERPT_LENGTH).join('')
  return `${(cut.replace(/\s+\S*$/, '') || cut).replace(/[\s.,;:!?-]+$/, '')}…`
}

/**
 * What we send: with a `url` the link, without one the question that comes first. Names Thirdnod
 * early, because people who haven't saved our number may only see the digits.
 */
export function whatsAppText({
  recipientName,
  from,
  message,
  gift = null,
  url,
  isGroup,
}: {
  recipientName: string
  from: string | null
  /** The nod's text, quoted in part. A group nod has many, so it has none here. */
  message?: string
  gift?: NodGift | null
  url: string | null
  isGroup: boolean
}) {
  // Names are typed by senders, so links in them are broken up, as in our emails.
  const sender = nameForEmail(from ?? '') || 'Someone'
  const excerpt = message ? nodExcerpt(message) : ''
  const wrote = isGroup ? `${sender} and others signed a card for you` : `${sender} wrote something for you`
  const news = `Hi ${nameForEmail(recipientName) || 'there'}, ${wrote}${gift ? ' and sent you a gift' : ''} on Thirdnod.`
  const openIt = excerpt.endsWith('…') ? 'Read the rest' : 'Open it'
  return [
    news,
    ...(excerpt ? [`“${excerpt}”`] : []),
    url ? `${openIt} here: ${url}` : `Reply YES to ${openIt.toLowerCase()}${gift?.kind === 'claim' ? ' and claim your gift' : ''}.`,
    ...giftLines(gift, sender, !!url),
    'Thirdnod is where people send heartfelt messages and gifts to people they care about.',
  ].join('\n\n')
}

/**
 * What to do about the gift. The claim link comes with the nod's, never before the YES. Its password
 * is never in here, as in our emails: a mistyped number would then have both.
 */
function giftLines(gift: NodGift | null, sender: string, withLinks: boolean): string[] {
  if (gift?.kind === 'delivery') return ['Your gift will be delivered to you.']
  if (gift?.kind !== 'claim' || !withLinks || !gift.url) return []
  return [`${gift.needsAddress ? 'Claim your gift and add your delivery address' : 'Claim your gift'} here: ${gift.url}\n${gift.passwordComing ? 'We’re sending you its password separately.' : `You’ll need its password. If you don’t get it, ask ${sender}.`}`]
}

const isDue = (statuses: ('pending' | 'sent' | 'delivered')[], now: Date) =>
  and(eq(nodDeliveries.channel, 'whatsapp'), inArray(nodDeliveries.status, statuses), lte(nodDeliveries.runAt, now))

/** Takes the next message. Clearing run_at means a crash mid-send can't send it a second time. */
async function claimNext() {
  const now = new Date()
  const next = db
    .select({ id: nodDeliveries.id })
    .from(nodDeliveries)
    .where(isDue(['pending'], now))
    // A YES makes a nod and its gift's password due together: the nod goes first.
    .orderBy(asc(nodDeliveries.runAt), asc(nodDeliveries.createdAt))
    .limit(1)
    .for('update', { skipLocked: true })
  const [claimed] = await db
    .update(nodDeliveries)
    .set({ attempts: sql`${nodDeliveries.attempts} + 1`, runAt: null, updatedAt: now })
    .where(sql`${nodDeliveries.id} = (${next})`)
    .returning({
      id: nodDeliveries.id,
      nodId: nodDeliveries.nodId,
      groupNodId: nodDeliveries.groupNodId,
      giftLinkId: nodDeliveries.giftLinkId,
      attempts: nodDeliveries.attempts,
      phoneHash: nodDeliveries.phoneHash,
      awaitingReply: nodDeliveries.awaitingReply,
      createdAt: nodDeliveries.createdAt,
    })
  return claimed
}

const record = (id: string, values: Partial<typeof nodDeliveries.$inferInsert>) =>
  db.update(nodDeliveries).set({ ...values, updatedAt: new Date() }).where(eq(nodDeliveries.id, id))

const fail = (id: string, errorMessage: string) => record(id, { status: 'failed', errorMessage, runAt: null })

/** Whether another nod already asked this number lately, and it hasn't answered. */
async function wasJustAsked(id: string, phoneHash: string): Promise<boolean> {
  const rows = await db
    .select({ id: nodDeliveries.id })
    .from(nodDeliveries)
    .where(
      and(
        isWaitingFor(phoneHash),
        ne(nodDeliveries.id, id),
        inArray(nodDeliveries.status, ['sent', 'delivered']),
        gt(nodDeliveries.createdAt, new Date(Date.now() - ASK_AGAIN_AFTER_MS)),
      ),
    )
    .limit(1)
  return rows.length > 0
}

/** Sends what's due, one message per gap across all servers. Safe to run at the same time as itself. */
export async function processWhatsAppDeliveries(): Promise<{ sent: number; failed: number }> {
  const totals = { sent: 0, failed: 0 }
  if (!whatsAppEnabled()) return totals
  const stopAt = Date.now() + RUN_MS

  for (;;) {
    const [due] = await db.select({ id: nodDeliveries.id }).from(nodDeliveries).where(isDue(['pending'], new Date())).limit(1)
    if (!due) return totals

    const slot = await rateLimit({ name: 'whatsapp-send', key: 'session', limit: 1, windowMs: GAP_MS })
    if (Date.now() + (slot.ok ? 0 : slot.resetAfterMs) >= stopAt) {
      await bookQueueWake(`whatsapp-${due.id}-${Date.now()}`, new Date(Date.now() + GAP_MS))
      return totals
    }
    if (!slot.ok) {
      await new Promise((resolve) => setTimeout(resolve, slot.resetAfterMs))
      continue
    }

    const delivery = await claimNext()
    if (!delivery) continue

    const message = await composeMessage(delivery)
    const number = toWhatsAppNumber(message?.phone)
    if (!message || !number || (await isListed(whatsappOptOuts, hashNumber(number)))) {
      await fail(delivery.id, !message ? 'The nod is no longer there' : !number ? 'Not a phone number' : 'Opted out')
      totals.failed++
      continue
    }

    if (delivery.awaitingReply && (await wasJustAsked(delivery.id, delivery.phoneHash!))) {
      // No attempts tells it apart from a send that was cut off.
      await record(delivery.id, { attempts: 0 })
      continue
    }

    const claimLinkMissing = !delivery.awaitingReply && message.gift?.kind === 'claim' && !message.gift.url
    if (claimLinkMissing && Date.now() - (delivery.createdAt?.getTime() ?? 0) < WAIT_FOR_GIFT_MS) {
      const runAt = new Date(Date.now() + GIFT_CHECK_MS)
      await record(delivery.id, { attempts: 0, runAt })
      await bookQueueWake(`whatsapp-gift-${delivery.id}-${runAt.getTime()}`, runAt)
      continue
    }

    const result = await sendWhatsAppText(number, message.text)
    if (result.ok) {
      await record(delivery.id, {
        status: 'sent',
        errorMessage: null,
        providerMessageId: result.messageId,
        runAt: result.messageId ? new Date(Date.now() + FIRST_CHECK_MS) : null,
      })
      totals.sent++
    } else if (result.retryInMs === null || delivery.attempts >= MAX_ATTEMPTS) {
      console.error('[whatsapp.alert]', { deliveryId: delivery.id, error: result.error })
      await fail(delivery.id, result.error)
      totals.failed++
    } else {
      const runAt = new Date(Date.now() + result.retryInMs * delivery.attempts)
      await record(delivery.id, { errorMessage: result.error, runAt })
      await bookQueueWake(`whatsapp-${delivery.id}-${delivery.attempts}`, runAt)
      // The provider is refusing us, so the rest would fail too. They go with the retry.
      return totals
    }
  }
}

/**
 * Asks how sent messages ended up: a number that isn't on WhatsApp only fails after it was
 * accepted. A delivered one is asked about again, in case they read it. Run by the hourly process-queue, so it never wakes the database by itself.
 */
export async function checkWhatsAppDeliveries(limit = 20): Promise<{ delivered: number; failed: number }> {
  const totals = { delivered: 0, failed: 0 }
  if (!whatsAppEnabled()) return totals
  const now = new Date()

  await db
    .update(nodDeliveries)
    .set({ status: 'failed', errorMessage: 'Interrupted, may have been sent', updatedAt: now })
    .where(
      and(
        eq(nodDeliveries.channel, 'whatsapp'),
        eq(nodDeliveries.status, 'pending'),
        isNull(nodDeliveries.runAt),
        gt(nodDeliveries.attempts, 0),
        lt(nodDeliveries.updatedAt, new Date(now.getTime() - INTERRUPTED_AFTER_MS)),
      ),
    )

  const rows = await db
    .select({
      id: nodDeliveries.id,
      messageId: nodDeliveries.providerMessageId,
      createdAt: nodDeliveries.createdAt,
      deliveredAt: nodDeliveries.deliveredAt,
      phoneHash: nodDeliveries.phoneHash,
      awaitingReply: nodDeliveries.awaitingReply,
    })
    .from(nodDeliveries)
    .where(and(isDue(['sent', 'delivered'], now), isNotNull(nodDeliveries.providerMessageId)))
    .orderBy(asc(nodDeliveries.runAt))
    .limit(limit)

  for (const row of rows) {
    const status = await getWhatsAppStatus(row.messageId!)
    if (status === 0) {
      await fail(row.id, 'WhatsApp could not deliver it')
      // Nods waiting on the same question won't get an answer either.
      if (row.awaitingReply && row.phoneHash) await failWaiting(row.phoneHash, 'WhatsApp could not deliver it')
      totals.failed++
    } else {
      const delivered = status !== null && status >= 3
      const read = status !== null && status >= 4
      const tooOld = now.getTime() - (row.createdAt?.getTime() ?? 0) > STOP_CHECKING_AFTER_MS
      await record(row.id, {
        ...(delivered && { status: 'delivered' as const, deliveredAt: row.deliveredAt ?? now }),
        ...(read && { readAt: now }),
        runAt: read || tooOld ? null : new Date(now.getTime() + NEXT_CHECK_MS),
      })
      if (delivered && !row.deliveredAt) totals.delivered++
    }
  }
  return totals
}

/**
 * Records the first time the link in our message was opened, so it was also delivered and read.
 * The sender looking at their own nod doesn't count.
 */
export async function recordWhatsAppOpen(target: Target, viewerId: string | null): Promise<void> {
  if (viewerId) {
    const [owner] =
      'nodId' in target
        ? await db.select({ id: nods.senderId }).from(nods).where(eq(nods.id, target.nodId)).limit(1)
        : await db.select({ id: groupNods.organizerId }).from(groupNods).where(eq(groupNods.id, target.groupNodId)).limit(1)
    if (owner?.id === viewerId) return
  }

  const now = new Date()
  const orNow = (column: typeof nodDeliveries.deliveredAt | typeof nodDeliveries.readAt) =>
    sql`coalesce(${column}, ${now.toISOString()}::timestamp)`
  await db
    .update(nodDeliveries)
    .set({ status: 'delivered', deliveredAt: orNow(nodDeliveries.deliveredAt), readAt: orNow(nodDeliveries.readAt), openedAt: now, runAt: null, updatedAt: now })
    .where(
      and(
        'nodId' in target ? eq(nodDeliveries.nodId, target.nodId) : eq(nodDeliveries.groupNodId, target.groupNodId),
        eq(nodDeliveries.channel, 'whatsapp'),
        isNull(nodDeliveries.giftLinkId),
        eq(nodDeliveries.awaitingReply, false),
        inArray(nodDeliveries.status, ['sent', 'delivered']),
        isNull(nodDeliveries.openedAt),
      ),
    )
}
