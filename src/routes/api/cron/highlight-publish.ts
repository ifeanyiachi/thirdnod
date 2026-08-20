import { createFileRoute } from '@tanstack/react-router'
import { eq, and, lte, isNull, sql } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  nods,
  nodRecipients,
  workspaceMembers,
  workspaces,
  pointsTransactions,
  users,
} from '@/lib/db/schema'
import { createNotification } from '@/lib/notification.functions'
import { sendHighlightReceivedEmail } from '@/lib/services/email-dispatch'

export const Route = createFileRoute('/api/cron/highlight-publish')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await publishScheduledHighlights()
        return Response.json(result)
      },
    },
  },
})

async function publishScheduledHighlights() {
  const now = new Date()

  const scheduled = await db
    .select({
      id: nods.id,
      workspaceId: nods.workspaceId,
      workspaceSlug: workspaces.slug,
      senderId: nods.senderId,
      pointsPerRecipient: nods.pointsPerRecipient,
      pointsDistributionMode: nods.pointsDistributionMode,
    })
    .from(nods)
    .innerJoin(workspaces, eq(workspaces.id, nods.workspaceId))
    .where(
      and(
        eq(nods.postType, 'highlight'),
        eq(nods.status, 'scheduled'),
        lte(nods.scheduledAt, now),
        isNull(nods.deletedAt),
      ),
    )

  let published = 0

  for (const highlight of scheduled) {
    const wsId = highlight.workspaceId
    if (!wsId) continue

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set({
          status: 'published',
          publishedAt: now,
          updatedAt: now,
        })
        .where(eq(nods.id, highlight.id))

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
          .where(eq(nodRecipients.nodId, highlight.id))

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
            nodId: highlight.id,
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
      .where(eq(nodRecipients.nodId, highlight.id))

    const senderId = highlight.senderId
    let senderName = 'Someone'
    if (senderId) {
      const [sender] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, senderId))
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
        data: { highlightId: highlight.id, workspaceSlug: highlight.workspaceSlug },
      }).catch(console.error)

      if (r.email) {
        sendHighlightReceivedEmail({
          recipientEmail: r.email,
          recipientName: r.recipientName,
          senderName,
          workspaceSlug: highlight.workspaceSlug,
          highlightId: highlight.id,
          pointsAwarded: perPerson > 0 ? perPerson : undefined,
        }).catch(console.error)
      }
    }

    published++
  }

  return { published, timestamp: now.toISOString() }
}
