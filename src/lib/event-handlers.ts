import { eq, and, sql, isNotNull, lte, isNull } from 'drizzle-orm'
import { db } from './db'
import {
  orders,
  orderItems,
  payments,
  products,
  productVariants,
  inventoryStockHistory,
  discountCodes,
  discountUsage,
  nods,
  nodRecipients,
  workspaceMembers,
  workspaces,
  pointsTransactions,
  storeCreditTransactions,
  storeCreditWallets,
  users,
} from './db/schema'
import { creditWallet, debitWallet } from './store-credit.functions'
import { createNotification } from './notification.functions'
import { sendHighlightReceivedEmail } from './services/email-dispatch'
import { expireGiftLinks } from './gift-link.functions'
import { sendScheduledGroup } from './services/group-send'
import { sendGroupNudge, type NudgeType } from './services/group-nudges'
import { registerEventHandler } from './event-queue'

registerEventHandler('stale_order_check', async (payload) => {
  const orderId = payload.orderId as string
  if (!orderId) return

  const [staleOrder] = await db
    .select({
      id: orders.id,
      userId: orders.userId,
      orderNumber: orders.orderNumber,
      discountCodeId: orders.discountCodeId,
      storeCreditApplied: orders.storeCreditApplied,
      status: orders.status,
      paymentStatus: orders.paymentStatus,
    })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1)

  if (!staleOrder) return
  if (staleOrder.status !== 'pending' || staleOrder.paymentStatus !== 'pending') return

  const [pendingPayment] = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.orderId, orderId), eq(payments.status, 'pending')))
    .limit(1)

  if (!pendingPayment) return

  await db.transaction(async (tx) => {
    const items = await tx
      .select({
        productId: orderItems.productId,
        variantId: orderItems.variantId,
        quantity: orderItems.quantity,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId))

    for (const item of items) {
      if (!item.productId) continue

      const [updated] = await tx
        .update(products)
        .set({
          stockQuantity: sql`${products.stockQuantity} + ${item.quantity}`,
          updatedAt: new Date(),
        })
        .where(eq(products.id, item.productId))
        .returning({ stockQuantity: products.stockQuantity })

      await tx.insert(inventoryStockHistory).values({
        productId: item.productId,
        variantId: item.variantId,
        quantityChange: item.quantity,
        quantityAfter: updated?.stockQuantity ?? 0,
        reason: 'return',
        referenceId: staleOrder.orderNumber,
      })

      if (item.variantId) {
        await tx
          .update(productVariants)
          .set({
            stockQuantity: sql`${productVariants.stockQuantity} + ${item.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(productVariants.id, item.variantId))
      }
    }

    if (staleOrder.discountCodeId) {
      await tx
        .delete(discountUsage)
        .where(
          and(
            eq(discountUsage.discountCodeId, staleOrder.discountCodeId),
            eq(discountUsage.orderId, orderId),
          ),
        )
      await tx
        .update(discountCodes)
        .set({ usageCount: sql`greatest(${discountCodes.usageCount} - 1, 0)` })
        .where(eq(discountCodes.id, staleOrder.discountCodeId))
    }

    await tx
      .update(payments)
      .set({ status: 'failed', updatedAt: new Date() })
      .where(and(eq(payments.orderId, orderId), eq(payments.status, 'pending')))

    await tx
      .update(orders)
      .set({
        status: 'cancelled',
        paymentStatus: 'failed',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId))
  })

  const creditApplied = Number(staleOrder.storeCreditApplied ?? 0)
  if (creditApplied > 0) {
    await creditWallet({
      userId: staleOrder.userId,
      amount: creditApplied,
      txType: 'refund',
      referenceType: 'order',
      referenceId: orderId,
      description: `Refund from expired order #${staleOrder.orderNumber}`,
    })
  }
})

registerEventHandler('highlight_publish', async (payload) => {
  const highlightId = payload.highlightId as string
  if (!highlightId) return

  const [highlight] = await db
    .select({
      id: nods.id,
      workspaceId: nods.workspaceId,
      workspaceSlug: workspaces.slug,
      senderId: nods.senderId,
      pointsPerRecipient: nods.pointsPerRecipient,
      pointsDistributionMode: nods.pointsDistributionMode,
      status: nods.status,
      scheduledAt: nods.scheduledAt,
    })
    .from(nods)
    .innerJoin(workspaces, eq(workspaces.id, nods.workspaceId))
    .where(
      and(
        eq(nods.id, highlightId),
        eq(nods.postType, 'highlight'),
        eq(nods.status, 'scheduled'),
        isNull(nods.deletedAt),
      ),
    )
    .limit(1)

  if (!highlight) return
  if (highlight.scheduledAt && highlight.scheduledAt > new Date()) return

  const now = new Date()
  const wsId = highlight.workspaceId
  if (!wsId) return

  await db.transaction(async (tx) => {
    await tx
      .update(nods)
      .set({ status: 'published', publishedAt: now, updatedAt: now })
      .where(eq(nods.id, highlightId))

    const pts = highlight.pointsPerRecipient ?? 0
    if (pts > 0) {
      const recipients = await tx
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
        })
        .from(nodRecipients)
        .innerJoin(
          workspaceMembers,
          and(
            eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
            eq(workspaceMembers.workspaceId, wsId),
          ),
        )
        .where(eq(nodRecipients.nodId, highlightId))

      const mode = highlight.pointsDistributionMode ?? 'each'
      const perPerson =
        mode === 'split' ? Math.floor(pts / recipients.length) : pts

      for (const r of recipients) {
        if (perPerson <= 0) continue
        await tx.insert(pointsTransactions).values({
          workspaceId: wsId,
          memberId: r.memberId,
          balanceType: 'redeemable',
          type: 'highlight_received',
          points: perPerson,
          nodId: highlightId,
        })
        await tx.execute(
          sql`UPDATE workspace_members
              SET points_redeemable_balance = points_redeemable_balance + ${perPerson},
                  points_earned_lifetime = points_earned_lifetime + ${perPerson},
                  updated_at = now()
              WHERE id = ${r.memberId}`,
        )
      }
    }
  })

  const recipientUsers = await db
    .select({
      userId: nodRecipients.claimedByUserId,
      recipientName: nodRecipients.recipientName,
      email: nodRecipients.email,
    })
    .from(nodRecipients)
    .where(eq(nodRecipients.nodId, highlightId))

  let senderName = 'Someone'
  if (highlight.senderId) {
    const [sender] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, highlight.senderId))
      .limit(1)
    senderName = sender?.name || 'Someone'
  }

  const pts = highlight.pointsPerRecipient ?? 0
  const mode = highlight.pointsDistributionMode ?? 'each'
  const perPerson =
    mode === 'split' && recipientUsers.length > 0
      ? Math.floor(pts / recipientUsers.length)
      : pts

  for (const r of recipientUsers) {
    if (!r.userId) continue
    createNotification({
      userId: r.userId,
      type: 'highlight_received',
      title: "You've been highlighted!",
      body: `${senderName} highlighted you${perPerson > 0 ? ` and awarded ${perPerson} points` : ''}.`,
      data: { highlightId, workspaceSlug: highlight.workspaceSlug },
    }).catch(() => {})

    if (r.email) {
      sendHighlightReceivedEmail({
        recipientEmail: r.email,
        recipientName: r.recipientName,
        senderName,
        workspaceSlug: highlight.workspaceSlug,
        highlightId,
        pointsAwarded: perPerson > 0 ? perPerson : undefined,
      }).catch(() => {})
    }
  }
})

registerEventHandler('highlight_unpin', async (payload) => {
  const highlightId = payload.highlightId as string
  if (!highlightId) return

  await db
    .update(nods)
    .set({ pinnedUntil: null, updatedAt: new Date() })
    .where(
      and(
        eq(nods.id, highlightId),
        eq(nods.postType, 'highlight'),
        isNotNull(nods.pinnedUntil),
        lte(nods.pinnedUntil, new Date()),
      ),
    )
})

registerEventHandler('credit_expiry', async (payload) => {
  const transactionId = payload.transactionId as string
  if (!transactionId) return

  const [txRecord] = await db
    .select({
      id: storeCreditTransactions.id,
      walletId: storeCreditTransactions.walletId,
      amount: storeCreditTransactions.amount,
      type: storeCreditTransactions.type,
      expiresAt: storeCreditTransactions.expiresAt,
    })
    .from(storeCreditTransactions)
    .where(eq(storeCreditTransactions.id, transactionId))
    .limit(1)

  if (!txRecord) return
  if (txRecord.type === 'expired') return
  if (!txRecord.expiresAt || txRecord.expiresAt > new Date()) return
  if (Number(txRecord.amount) <= 0) return

  const existing = await db
    .select({ id: storeCreditTransactions.id })
    .from(storeCreditTransactions)
    .where(
      and(
        eq(storeCreditTransactions.type, 'expired'),
        eq(storeCreditTransactions.referenceType, 'credit_expiry'),
        eq(storeCreditTransactions.referenceId, transactionId),
      ),
    )
    .limit(1)

  if (existing.length > 0) return

  const [wallet] = await db
    .select({ balance: storeCreditWallets.balance, userId: storeCreditWallets.userId })
    .from(storeCreditWallets)
    .where(eq(storeCreditWallets.id, txRecord.walletId))
    .limit(1)

  if (!wallet) return

  const debitAmount = Math.min(Number(txRecord.amount), Number(wallet.balance))
  if (debitAmount <= 0) return

  try {
    await debitWallet({
      userId: wallet.userId,
      amount: debitAmount,
      txType: 'expired',
      referenceType: 'credit_expiry',
      referenceId: transactionId,
      description: 'Store credit expired',
    })
  } catch {
    // Insufficient balance — skip silently, matching original cron behavior
  }
})

registerEventHandler('gift_link_expiry', async (_payload) => {
  await expireGiftLinks()
})

// Queued by sendGroupCard; a cancelled or rescheduled card makes this a no-op.
registerEventHandler('group_scheduled_send', async (payload) => {
  const groupId = payload.groupId as string
  if (!groupId) return
  await sendScheduledGroup(groupId)
})

// Queued by scheduleGroupNudges; a changed deadline or auto-nudge turned off makes this a no-op.
registerEventHandler('group_nudge', async (payload) => {
  const groupId = payload.groupId as string
  const nudgeType = payload.nudgeType as NudgeType
  const deadline = payload.deadline as string
  if (!groupId || !nudgeType || !deadline) return
  await sendGroupNudge(groupId, nudgeType, deadline)
})
