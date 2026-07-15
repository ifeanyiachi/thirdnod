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
import { sendSpotlightReceivedEmail } from '@/lib/services/email-dispatch'

export const Route = createFileRoute('/api/cron/spotlight-publish')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await publishScheduledSpotlights()
        return Response.json(result)
      },
    },
  },
})

async function publishScheduledSpotlights() {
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
        eq(nods.postType, 'spotlight'),
        eq(nods.status, 'scheduled'),
        lte(nods.scheduledAt, now),
        isNull(nods.deletedAt),
      ),
    )

  let published = 0

  for (const spotlight of scheduled) {
    const wsId = spotlight.workspaceId
    if (!wsId) continue

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set({
          status: 'published',
          publishedAt: now,
          updatedAt: now,
        })
        .where(eq(nods.id, spotlight.id))

      const pts = spotlight.pointsPerRecipient ?? 0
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
          .where(eq(nodRecipients.nodId, spotlight.id))

        const mode = spotlight.pointsDistributionMode ?? 'each'
        const perPerson =
          mode === 'split' ? Math.floor(pts / recipients.length) : pts

        for (const r of recipients) {
          if (perPerson <= 0) continue
          await tx.insert(pointsTransactions).values({
            workspaceId: wsId,
            memberId: r.memberId,
            balanceType: 'redeemable',
            type: 'spotlight_received',
            points: perPerson,
            nodId: spotlight.id,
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
      .where(eq(nodRecipients.nodId, spotlight.id))

    const senderId = spotlight.senderId
    let senderName = 'Someone'
    if (senderId) {
      const [sender] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, senderId))
        .limit(1)
      senderName = sender?.name || 'Someone'
    }

    const pts = spotlight.pointsPerRecipient ?? 0
    const mode = spotlight.pointsDistributionMode ?? 'each'
    const perPerson =
      mode === 'split' && recipientUsers.length > 0
        ? Math.floor(pts / recipientUsers.length)
        : pts

    for (const r of recipientUsers) {
      if (!r.userId) continue
      createNotification({
        userId: r.userId,
        type: 'spotlight_received',
        title: "You've been spotlighted!",
        body: `${senderName} spotlighted you${perPerson > 0 ? ` and awarded ${perPerson} points` : ''}.`,
        data: { spotlightId: spotlight.id, workspaceSlug: spotlight.workspaceSlug },
      }).catch(console.error)

      if (r.email) {
        sendSpotlightReceivedEmail({
          recipientEmail: r.email,
          recipientName: r.recipientName,
          senderName,
          workspaceSlug: spotlight.workspaceSlug,
          spotlightId: spotlight.id,
          pointsAwarded: perPerson > 0 ? perPerson : undefined,
        }).catch(console.error)
      }
    }

    published++
  }

  return { published, timestamp: now.toISOString() }
}
