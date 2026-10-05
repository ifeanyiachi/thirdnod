import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { awardPoints } from '@/lib/services/points'
import { writeAuditLog } from '@/lib/audit'
import { generateSlug } from '@/lib/slug'
import { db } from '@/lib/db'
import {
  designAssets,
  nodRecipients,
  nodValueTags,
  nods,
  users,
  workspaceMembers,
  workspaceValues,
} from '@/lib/db/schema'
import type { RecognitionRepository } from '../application/contracts'
import type { PersistPublishedRecognitionInput } from '../application/contracts'
import type { RecognitionCustomization } from '../domain/recognition'
import { asMemberId, asRecognitionId, asUserId } from '../../shared/ids'

type RecognitionDatabase = typeof db

export function createDrizzleRecognitionRepository(
  database: RecognitionDatabase,
): RecognitionRepository {
  return {
    async createPublished(input: PersistPublishedRecognitionInput) {
      const [recipient] = await database
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
          name: users.displayName,
          legalName: users.name,
          email: users.email,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(
          and(
            eq(workspaceMembers.workspaceId, input.workspaceId),
            eq(workspaceMembers.userId, input.recipientUserId),
            eq(workspaceMembers.status, 'active'),
          ),
        )
        .limit(1)

      if (!recipient) throw new Error('Recipient is not an active workspace member')

      const sender = await database
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, input.actor.userId))
        .limit(1)

      const senderName = sender[0]?.name || 'A teammate'
      const summary = input.summary || null
      const slug = generateSlug(summary || input.message)

      const result = await database.transaction(async (tx) => {
        const [nod] = await tx
          .insert(nods)
          .values({
            senderId: input.actor.userId,
            workspaceId: input.workspaceId,
            messageBody: input.message,
            summary,
            status: 'published',
            nodType: 'individual',
            postType: 'peer_recognition',
            hiddenFromWall: true,
            publishedAt: input.occurredAt,
            updatedAt: input.occurredAt,
            createdAt: input.occurredAt,
            slug,
          })
          .returning({ id: nods.id, slug: nods.slug })

        if (!nod) throw new Error('Recognition could not be created')

        await tx.insert(nodRecipients).values({
          nodId: nod.id,
          recipientUserId: recipient.userId,
          claimedByUserId: recipient.userId,
          recipientName: recipient.name || recipient.legalName,
          email: recipient.email,
          sendPhysicalCopy: false,
        })

        if (input.valueIds?.length) {
          const validValues = await tx
            .select({ id: workspaceValues.id })
            .from(workspaceValues)
            .where(
              and(
                eq(workspaceValues.workspaceId, input.workspaceId),
                inArray(workspaceValues.id, [...input.valueIds]),
              ),
            )
          const validIds = new Set(validValues.map((value) => value.id))
          const tags = input.valueIds.filter((valueId) => validIds.has(valueId))
          if (tags.length) {
            await tx.insert(nodValueTags).values(
              tags.map((workspaceValueId) => ({ nodId: nod.id, workspaceValueId })),
            )
          }
        }

        if (input.points > 0 && input.recognitionMode !== 'cash') {
          await awardPoints({
            workspaceId: input.workspaceId,
            memberId: input.actor.memberId!,
            balanceType: 'allowance',
            type: 'given',
            points: -input.points,
            nodId: nod.id,
            tx,
          })
          await awardPoints({
            workspaceId: input.workspaceId,
            memberId: recipient.memberId,
            balanceType: 'redeemable',
            type: 'received',
            points: input.points,
            nodId: nod.id,
            tx,
          })
        }

        await writeAuditLog(
          {
            actorUserId: input.actor.userId,
            workspaceId: input.workspaceId,
            action: 'recognition.created',
            resourceType: 'nod',
            resourceId: nod.id,
            requestId: input.requestId,
            metadata: { recipientUserId: recipient.userId, points: input.points },
          },
          tx,
        )

        return nod
      })

      return {
        id: asRecognitionId(result.id),
        slug: result.slug,
        recipientUserId: asUserId(recipient.userId),
        recipientMemberId: asMemberId(recipient.memberId),
        recipientEmail: recipient.email,
        recipientName: recipient.name || recipient.legalName,
        senderName,
        status: 'published' as const,
        pointsTransferred: input.points > 0 && input.recognitionMode !== 'cash',
      }
    },

    async getPublishedById(input) {
      const [row] = await database
        .select({
          id: nods.id,
          slug: nods.slug,
          messageBody: nods.messageBody,
          summary: nods.summary,
          customization: nods.customization,
          audioUrl: nods.audioUrl,
          audioDurationSecs: nods.audioDurationSecs,
          publishedAt: nods.publishedAt,
          senderId: nods.senderId,
          senderName: users.name,
          senderDisplayName: users.displayName,
          senderImage: users.image,
          recipientName: nodRecipients.recipientName,
          backgroundColorHex: designAssets.colorHex,
          backgroundFileUrl: designAssets.fileUrl,
        })
        .from(nods)
        .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .leftJoin(users, eq(users.id, nods.senderId))
        .leftJoin(
          designAssets,
          eq(designAssets.id, sql`(${nods.customization}->>'backgroundId')::uuid`),
        )
        .where(
          and(
            eq(nods.id, input.recognitionId),
            eq(nods.workspaceId, input.workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
          ),
        )
        .limit(1)

      if (!row) return null
      return {
        ...row,
        id: asRecognitionId(row.id),
        senderId: row.senderId ? asUserId(row.senderId) : null,
        senderName: row.senderDisplayName || row.senderName,
        customization: (row.customization ?? {}) as RecognitionCustomization,
      }
    },
  }
}
