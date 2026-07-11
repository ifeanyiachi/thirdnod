import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, or, isNull, sql } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { env } from './env'
import { rateLimitByHeaders } from './rate-limit'
import {
  nods,
  nodRecipients,
  designAssets,
  fonts,
  nodSwatches,
  giftCardTransactions,
  giftCardProducts,
  orders,
  orderItems,
} from './db/schema'

import type { NodCustomization } from './nod.types'

export const getPublicNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().min(1).parse(data))
  .handler(async ({ data: param }) => {
    const { ok } = rateLimitByHeaders(getRequestHeaders(), { name: 'public-nod', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const identifierFilter = uuidRe.test(param)
      ? or(eq(nods.slug, param), eq(nods.id, param))
      : eq(nods.slug, param)

    const [nod] = await db
      .select({
        id: nods.id,
        messageBody: nods.messageBody,
        summary: nods.summary,
        audioUrl: nods.audioUrl,
        audioDurationSecs: nods.audioDurationSecs,
        customization: nods.customization,
        publishedAt: nods.publishedAt,
        senderId: nods.senderId,
      })
      .from(nods)
      .where(
        and(
          identifierFilter,
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )

    if (!nod) return null

    const [recipient] = await db
      .select({
        recipientName: nodRecipients.recipientName,
      })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, nod.id))

    const cust = nod.customization as NodCustomization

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
            })
            .from(nodSwatches)
            .where(eq(nodSwatches.id, cust.swatchId))
            .then((r) => r[0] ?? null)
        : null,
      cust.fontId
        ? db
            .select({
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
      messageBody: nod.messageBody,
      summary: nod.summary,
      audioUrl: nod.audioUrl,
      audioDurationSecs: nod.audioDurationSecs,
      recipientName: recipient?.recipientName ?? null,
      publishedAt: nod.publishedAt,
      background: bg,
      swatch: swatch,
      font: font,
      appUrl,
    }
  })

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

    const cust = nod.customization as NodCustomization

    const [bg, swatch, font, hasAttachments] = await Promise.all([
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
      hasAttachments,
    }
  })

export const getNodAttachments = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().uuid().parse(data))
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
      physicalNods = await db
        .select({
          id: orderItems.id,
          quantity: orderItems.quantity,
          unitPrice: orderItems.unitPrice,
          totalPrice: orderItems.totalPrice,
          fulfillmentStatus: orderItems.fulfillmentStatus,
          trackingNumber: orderItems.trackingNumber,
          carrier: orderItems.carrier,
          shippedAt: orderItems.shippedAt,
          deliveredAt: orderItems.deliveredAt,
        })
        .from(orderItems)
        .where(
          and(
            sql`${orderItems.orderId} = ANY(${orderIds})`,
            eq(orderItems.itemType, 'physical_nod'),
          ),
        )
    }

    return { giftCards, physicalNods }
  })

export const toggleArchiveNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.string().uuid().parse(data))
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
