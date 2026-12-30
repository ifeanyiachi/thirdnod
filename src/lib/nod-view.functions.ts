import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, or, desc, isNull, sql, inArray, notInArray } from 'drizzle-orm'
import { ensureSession, getSession } from './auth.functions'
import { db } from './db'
import { env } from './env'
import { rateLimitByHeaders } from './rate-limit'
import { canViewNod, findViewableNod } from './services/nod-access'
import {
  featureFlags,
  nods,
  nodDeliveries,
  nodRecipients,
  nodTags,
  designAssets,
  fonts,
  nodSwatches,
  users,
  giftCardTransactions,
  giftCardProducts,
  orders,
  orderItems,
  flagReports,
} from './db/schema'

import { readNodCustomization } from './nod.types'
import { whatsAppProgress, whatsAppState } from './nod-order-state'
import { getOrderGifts } from './services/order-gifts'
import { recordWhatsAppOpen } from './services/whatsapp-dispatch'
import { loadSenderGift } from './services/sender-gift'
import { copyTypeFromNote } from './physical-copy'
import type { PhysicalDeliveryType } from './schemas/enums'

export const getPublicNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().min(1).parse(data))
  .handler(async ({ data: param }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name: 'public-nod', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const identifierFilter = uuidRe.test(param)
      ? or(eq(nods.slug, param), eq(nods.id, param))
      : eq(nods.slug, param)

    const [nod] = await db
      .select({
        id: nods.id,
        slug: nods.slug,
        messageBody: nods.messageBody,
        summary: nods.summary,
        audioUrl: nods.audioUrl,
        audioDurationSecs: nods.audioDurationSecs,
        customization: nods.customization,
        publishedAt: nods.publishedAt,
        senderId: nods.senderId,
        workspaceId: nods.workspaceId,
        groupNodId: nods.groupNodId,
        featured: nods.featuredOnWall,
        senderName: users.name,
        sentAs: nods.senderName,
        senderDisplayName: users.displayName,
        // Only that a gift exists is public; what it is stays with the sender.
        hasGift: sql<boolean>`EXISTS (
          SELECT 1 FROM gift_card_transactions
          WHERE gift_card_transactions.nod_id = ${nods.id}
        )`,
      })
      .from(nods)
      .leftJoin(users, eq(users.id, nods.senderId))
      .where(
        and(
          identifierFilter,
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )

    if (!nod || !(await canViewNod(nod, (await getSession())?.user.id ?? null))) return null

    const [[recipient], tagRows] = await Promise.all([
      db
        .select({
          recipientName: nodRecipients.recipientName,
        })
        .from(nodRecipients)
        .where(eq(nodRecipients.nodId, nod.id)),
      db.select({ tag: nodTags.tag }).from(nodTags).where(eq(nodTags.nodId, nod.id)),
    ])

    const cust = readNodCustomization(nod.customization)

    const [bg, swatch, font] = await Promise.all([
      cust.backgroundId
        ? db
            .select({
              colorHex: designAssets.colorHex,
              fileUrl: designAssets.fileUrl,
            })
            .from(designAssets)
            .where(eq(designAssets.id, cust.backgroundId))
            .then((r) => r[0] ?? null)
        : null,
      cust.swatchId
        ? db
            .select({
              previewUrl: nodSwatches.previewUrl,
              colorHex: nodSwatches.colorHex,
            })
            .from(nodSwatches)
            .where(eq(nodSwatches.id, cust.swatchId))
            .then((r) => r[0] ?? null)
        : null,
      cust.fontId
        ? db
            .select({
              id: fonts.id,
              familyName: fonts.familyName,
              fileUrl: fonts.fileUrl,
            })
            .from(fonts)
            .where(eq(fonts.id, cust.fontId))
            .then((r) => r[0] ?? null)
        : null,
    ])

    const appUrl = env.APP_URL

    return {
      id: nod.id,
      slug: nod.slug,
      messageBody: nod.messageBody,
      summary: nod.summary,
      audioUrl: nod.audioUrl,
      audioDurationSecs: nod.audioDurationSecs,
      recipientName: recipient?.recipientName ?? null,
      senderName: nod.senderDisplayName || nod.senderName || nod.sentAs || null,
      featured: nod.featured ?? false,
      hasGift: nod.hasGift ?? false,
      tags: tagRows.map((t) => t.tag),
      publishedAt: nod.publishedAt,
      background: bg,
      swatch: swatch,
      font: font,
      appUrl,
    }
  })

/** Someone opened the link in our WhatsApp message. Public: the recipient may not have an account. */
export const markWhatsAppOpened = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.union([z.object({ nodId: z.uuid() }), z.object({ groupNodId: z.uuid() })]).parse(data))
  .handler(async ({ data }) => {
    await recordWhatsAppOpen(data, (await getSession())?.user.id ?? null)
  })

const reportPublicNodSchema = z.object({
  nodId: z.uuid(),
  reason: z.enum(['inappropriate', 'harassment', 'spam', 'other']),
})

/** Flags a public nod for the moderation queue (one report per person). */
export const reportPublicNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => reportPublicNodSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    if (!(await findViewableNod(data.nodId, session.user.id))) throw new Error('Nod not found')

    const [existing] = await db
      .select({ id: flagReports.id })
      .from(flagReports)
      .where(and(eq(flagReports.nodId, data.nodId), eq(flagReports.reportedByUserId, session.user.id)))
      .limit(1)
    if (existing) return { reported: true }

    await db.insert(flagReports).values({
      nodId: data.nodId,
      reportedByUserId: session.user.id,
      reason: data.reason,
    })
    return { reported: true }
  })

/** What was bought with a nod, for its sender: the gifts, and the link and password of any store credit. */
async function loadNodGift(nodId: string, userId: string) {
  const [order] = await db
    .select({ id: orders.id, currencyCode: orders.currencyCode })
    .from(orders)
    .where(
      and(
        eq(orders.nodId, nodId),
        eq(orders.userId, userId),
        eq(orders.paymentStatus, 'completed'),
        notInArray(orders.status, ['cancelled', 'refunded']),
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(1)
  if (!order) return null
  const [items, link] = await Promise.all([getOrderGifts(order.id, order.currencyCode), loadSenderGift(order.id, userId)])
  return items.length > 0 ? { orderId: order.id, items, link } : null
}

export const getSenderNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().min(1).parse(data))
  .handler(async ({ data: param }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const identifierFilter = uuidRe.test(param)
      ? or(eq(nods.slug, param), eq(nods.id, param))
      : eq(nods.slug, param)

    const [nod] = await db
      .select({
        id: nods.id,
        slug: nods.slug,
        messageBody: nods.messageBody,
        summary: nods.summary,
        audioUrl: nods.audioUrl,
        audioDurationSecs: nods.audioDurationSecs,
        customization: nods.customization,
        publishedAt: nods.publishedAt,
        archivedAt: nods.archivedAt,
      })
      .from(nods)
      .where(
        and(
          identifierFilter,
          eq(nods.senderId, userId),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )

    if (!nod) return null

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, nod.id))

    const cust = readNodCustomization(nod.customization)

    const [gift, whatsApp, [openDetails], bg, swatch, font, hasAttachments] = await Promise.all([
      loadNodGift(nod.id, userId),
      db
        .select({
          status: nodDeliveries.status,
          awaitingReply: nodDeliveries.awaitingReply,
          readAt: nodDeliveries.readAt,
          openedAt: nodDeliveries.openedAt,
        })
        .from(nodDeliveries)
        .where(and(eq(nodDeliveries.nodId, nod.id), eq(nodDeliveries.channel, 'whatsapp')))
        .limit(1)
        .then((r) => r[0] ?? null),
      // Set by an admin: whether senders see how far their nod got.
      db.select({ enabled: featureFlags.enabled }).from(featureFlags).where(eq(featureFlags.key, 'whatsapp_open_details_enabled')).limit(1),
      cust.backgroundId
        ? db.select({ colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
            .from(designAssets).where(eq(designAssets.id, cust.backgroundId)).then((r) => r[0] ?? null)
        : null,
      cust.swatchId
        ? db.select({ previewUrl: nodSwatches.previewUrl })
            .from(nodSwatches).where(eq(nodSwatches.id, cust.swatchId)).then((r) => r[0] ?? null)
        : null,
      cust.fontId
        ? db.select({ familyName: fonts.familyName, fileUrl: fonts.fileUrl })
            .from(fonts).where(eq(fonts.id, cust.fontId)).then((r) => r[0] ?? null)
        : null,
      db.select({ exists: sql<boolean>`true` })
        .from(giftCardTransactions)
        .where(eq(giftCardTransactions.nodId, nod.id))
        .limit(1)
        .then((r) => r.length > 0)
        .then(async (hasGifts) => {
          if (hasGifts) return true
          const [order] = await db.select({ id: orders.id })
            .from(orders).where(eq(orders.nodId, nod.id)).limit(1)
          if (!order) return false
          const [physItem] = await db.select({ id: orderItems.id })
            .from(orderItems)
            .where(and(eq(orderItems.orderId, order.id), eq(orderItems.itemType, 'physical_nod')))
            .limit(1)
          return !!physItem
        }),
    ])

    return {
      id: nod.id,
      slug: nod.slug,
      messageBody: nod.messageBody,
      summary: nod.summary,
      audioUrl: nod.audioUrl,
      audioDurationSecs: nod.audioDurationSecs,
      recipientName: recipient?.recipientName ?? null,
      publishedAt: nod.publishedAt,
      archivedAt: nod.archivedAt,
      background: bg,
      swatch: swatch,
      font: font,
      gift,
      whatsAppState: whatsAppState(whatsApp),
      whatsAppProgress: openDetails?.enabled ? whatsAppProgress(whatsApp) : null,
      whatsAppOpenedAt: openDetails?.enabled ? (whatsApp?.openedAt ?? null) : null,
      hasAttachments,
    }
  })

export const getNodAttachments = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: nodId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [nod] = await db
      .select({ id: nods.id })
      .from(nods)
      .where(
        and(
          eq(nods.id, nodId),
          eq(nods.senderId, userId),
          isNull(nods.deletedAt),
        ),
      )

    if (!nod) return { giftCards: [], physicalNods: [] }

    const giftCards = await db
      .select({
        id: giftCardTransactions.id,
        displayName: giftCardProducts.displayName,
        productName: giftCardProducts.name,
        imageUrl: giftCardProducts.imageUrl,
        value: giftCardTransactions.value,
        currencyCode: giftCardTransactions.currencyCode,
        status: giftCardTransactions.status,
        deliveredAt: giftCardTransactions.deliveredAt,
        createdAt: giftCardTransactions.createdAt,
      })
      .from(giftCardTransactions)
      .innerJoin(giftCardProducts, eq(giftCardProducts.id, giftCardTransactions.giftCardProductId))
      .where(eq(giftCardTransactions.nodId, nodId))
      .orderBy(giftCardTransactions.createdAt)

    const nodOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.nodId, nodId))

    let physicalNods: {
      id: string
      quantity: number
      type: PhysicalDeliveryType | null
      currencyCode: string
      unitPrice: string
      totalPrice: string
      fulfillmentStatus: string | null
      trackingNumber: string | null
      carrier: string | null
      shippedAt: Date | null
      deliveredAt: Date | null
    }[] = []

    if (nodOrders.length > 0) {
      const orderIds = nodOrders.map((o) => o.id)
      const rows = await db
        .select({
          id: orderItems.id,
          quantity: orderItems.quantity,
          note: orders.notesInternal,
          currencyCode: orders.currencyCode,
          unitPrice: orderItems.unitPrice,
          totalPrice: orderItems.totalPrice,
          fulfillmentStatus: orderItems.fulfillmentStatus,
          trackingNumber: orderItems.trackingNumber,
          carrier: orderItems.carrier,
          shippedAt: orderItems.shippedAt,
          deliveredAt: orderItems.deliveredAt,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(
          and(
            inArray(orderItems.orderId, orderIds),
            eq(orderItems.itemType, 'physical_nod'),
          ),
        )
      physicalNods = rows.map(({ note, ...row }) => ({ ...row, type: copyTypeFromNote(note) }))
    }

    return { giftCards, physicalNods }
  })

export const toggleArchiveNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: nodId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [nod] = await db
      .select({ id: nods.id, archivedAt: nods.archivedAt })
      .from(nods)
      .where(
        and(
          eq(nods.id, nodId),
          eq(nods.senderId, userId),
          isNull(nods.deletedAt),
        ),
      )

    if (!nod) throw new Error('Nod not found')

    await db
      .update(nods)
      .set({ archivedAt: nod.archivedAt ? null : new Date() })
      .where(eq(nods.id, nodId))

    return { archived: !nod.archivedAt }
  })
