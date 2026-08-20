import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, count, asc, inArray } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  groupNods,
  groupNodContributors,
  nods,
  nodRecipients,
  designAssets,
  fonts,
  nodSwatches,
  products,
  productImages,
} from './db/schema'
import { deliverGroupNodEmail, notifyContributorsOfPublish } from './services/email-dispatch'
import { resolveOccasionKey } from './occasions'

import type { NodCustomization } from './nod.types'

export const publishGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ organizerId: groupNods.organizerId, status: groupNods.status })
      .from(groupNods)
      .where(eq(groupNods.id, groupId))
    if (!group) throw new Error('Group nod not found')
    if (group.organizerId !== session.user.id) throw new Error('Not authorized')
    if (group.status !== 'draft') throw new Error('Group nod is not in draft status')

    const [contributorCount] = await db
      .select({ value: count() })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          eq(groupNodContributors.isApproved, true),
        ),
      )
    if ((contributorCount?.value ?? 0) === 0) {
      throw new Error('At least one approved contribution is required')
    }

    const now = new Date()
    await db
      .update(groupNods)
      .set({ status: 'published', publishedAt: now, updatedAt: now })
      .where(eq(groupNods.id, groupId))

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName, email: nodRecipients.email })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, groupId))

    if (recipient?.email) {
      deliverGroupNodEmail(groupId, recipient.email, recipient.recipientName, session.user.name).catch(console.error)
    }

    notifyContributorsOfPublish(
      groupId,
      recipient?.recipientName ?? 'someone special',
      session.user.name,
    ).catch(console.error)

    return { groupId }
  })

export const getPublishedGroupNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const [group] = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        occasion: groupNods.occasion,
        publishedAt: groupNods.publishedAt,
        giftMode: groupNods.giftMode,
        collectiveGiftId: groupNods.collectiveGiftId,
        collectiveGiftTarget: groupNods.collectiveGiftTarget,
      })
      .from(groupNods)
      .where(
        and(eq(groupNods.id, groupId), eq(groupNods.status, 'published')),
      )

    if (!group) return null

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, groupId))

    const contributors = await db
      .select({
        id: groupNodContributors.id,
        contributorName: groupNodContributors.contributorName,
        nodId: groupNodContributors.nodId,
        photoUrl: groupNodContributors.photoUrl,
        giftProductId: groupNodContributors.giftProductId,
        displayOrder: groupNodContributors.displayOrder,
      })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          eq(groupNodContributors.isApproved, true),
        ),
      )
      .orderBy(asc(groupNodContributors.displayOrder))

    const nodIds = contributors.map((c) => c.nodId).filter(Boolean) as string[]

    const allNods = nodIds.length
      ? await db
          .select({
            id: nods.id,
            messageBody: nods.messageBody,
            summary: nods.summary,
            audioUrl: nods.audioUrl,
            audioDurationSecs: nods.audioDurationSecs,
            customization: nods.customization,
            isCoverCard: nods.isCoverCard,
          })
          .from(nods)
          .where(inArray(nods.id, nodIds))
      : []

    const nodMap = new Map(allNods.map((n) => [n.id, n]))

    const bgIds: string[] = []
    const swatchIds: string[] = []
    const fontIds: string[] = []
    for (const nod of allNods) {
      const cust = nod.customization as NodCustomization
      if (cust.backgroundId) bgIds.push(cust.backgroundId)
      if (cust.swatchId) swatchIds.push(cust.swatchId)
      if (cust.fontId) fontIds.push(cust.fontId)
    }

    const [bgRows, swatchRows, fontRows] = await Promise.all([
      bgIds.length
        ? db
            .select({ id: designAssets.id, colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
            .from(designAssets)
            .where(inArray(designAssets.id, bgIds))
        : [],
      swatchIds.length
        ? db
            .select({ id: nodSwatches.id, previewUrl: nodSwatches.previewUrl })
            .from(nodSwatches)
            .where(inArray(nodSwatches.id, swatchIds))
        : [],
      fontIds.length
        ? db
            .select({ id: fonts.id, familyName: fonts.familyName, fileUrl: fonts.fileUrl })
            .from(fonts)
            .where(inArray(fonts.id, fontIds))
        : [],
    ])

    const bgMap = new Map(bgRows.map((r) => [r.id, { colorHex: r.colorHex, fileUrl: r.fileUrl }]))
    const swatchMap = new Map(swatchRows.map((r) => [r.id, { previewUrl: r.previewUrl }]))
    const fontMap = new Map(fontRows.map((r) => [r.id, { familyName: r.familyName, fileUrl: r.fileUrl }]))

    const giftProductIds = contributors.map((c) => c.giftProductId).filter(Boolean) as string[]
    const giftMap = new Map<string, { name: string; imageUrl: string | null }>()
    if (giftProductIds.length) {
      const [giftRows, giftImageRows] = await Promise.all([
        db
          .select({ id: products.id, name: products.name })
          .from(products)
          .where(inArray(products.id, giftProductIds)),
        db
          .select({ productId: productImages.productId, imageUrl: productImages.imageUrl })
          .from(productImages)
          .where(and(inArray(productImages.productId, giftProductIds), eq(productImages.isPrimary, true))),
      ])
      const giftImageMap = new Map(giftImageRows.map((r) => [r.productId, r.imageUrl]))
      for (const g of giftRows) {
        giftMap.set(g.id, { name: g.name, imageUrl: giftImageMap.get(g.id) ?? null })
      }
    }

    const cards = contributors
      .filter((c) => c.nodId)
      .map((c) => {
        const nod = nodMap.get(c.nodId!)
        if (!nod) return null
        const cust = nod.customization as NodCustomization
        return {
          nodId: nod.id,
          contributorName: c.contributorName,
          photoUrl: c.photoUrl,
          messageBody: nod.messageBody,
          summary: nod.summary,
          audioUrl: nod.audioUrl,
          audioDurationSecs: nod.audioDurationSecs,
          isCoverCard: nod.isCoverCard,
          background: cust.backgroundId ? bgMap.get(cust.backgroundId) ?? null : null,
          swatch: cust.swatchId ? swatchMap.get(cust.swatchId) ?? null : null,
          font: cust.fontId ? fontMap.get(cust.fontId) ?? null : null,
          gift: c.giftProductId ? giftMap.get(c.giftProductId) ?? null : null,
        }
      })

    const validCards = cards.filter(Boolean) as NonNullable<(typeof cards)[number]>[]

    const [coverCardNod] = await db
      .select({
        id: nods.id,
        messageBody: nods.messageBody,
        customization: nods.customization,
      })
      .from(nods)
      .where(
        and(
          eq(nods.groupNodId, groupId),
          eq(nods.isCoverCard, true),
        ),
      )

    if (coverCardNod) {
      validCards.unshift({
        nodId: coverCardNod.id,
        contributorName: '',
        photoUrl: null,
        audioUrl: null,
        audioDurationSecs: null,
        messageBody: coverCardNod.messageBody,
        summary: null,
        isCoverCard: true,
        background: null,
        swatch: null,
        font: null,
        gift: null,
      })
    }

    let collectiveGift: { name: string; imageUrl: string | null; target: number | null } | null = null
    if (group.giftMode === 'collective' && group.collectiveGiftId) {
      const [product] = await db
        .select({ id: products.id, name: products.name })
        .from(products)
        .where(eq(products.id, group.collectiveGiftId))
      if (product) {
        const [img] = await db
          .select({ imageUrl: productImages.imageUrl })
          .from(productImages)
          .where(and(eq(productImages.productId, product.id), eq(productImages.isPrimary, true)))
        collectiveGift = { name: product.name, imageUrl: img?.imageUrl ?? null, target: group.collectiveGiftTarget }
      }
    }

    let totalPledged = 0
    if (group.giftMode === 'collective') {
      const pledgeRows = await db
        .select({ chipInAmount: groupNodContributors.chipInAmount })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, groupId),
            eq(groupNodContributors.isApproved, true),
          ),
        )
      totalPledged = pledgeRows.reduce((sum, r) => sum + (r.chipInAmount ?? 0), 0)
    }

    return {
      group,
      occasion: resolveOccasionKey(group.occasion),
      recipientName: recipient?.recipientName ?? null,
      cards: validCards,
      collectiveGift,
      totalPledged,
    }
  })

