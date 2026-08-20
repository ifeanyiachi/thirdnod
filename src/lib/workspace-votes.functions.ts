import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, sql } from 'drizzle-orm'
import { db } from './db'
import {
  nods,
  nodRecipients,
  workspaceMembers,
  recognitionVotes,
  users,
} from './db/schema'
import { requireWorkspaceMember } from './workspace-auth'
import { awardPoints } from './services/points'

type WorkspaceMemberResult = Awaited<ReturnType<typeof requireWorkspaceMember>>

// ── Vote on a recognition ─────────────────────────────────────────────────

const voteSchema = z.object({
  slug: z.string(),
  nodId: z.uuid(),
})

async function castVote(
  workspace: WorkspaceMemberResult['workspace'],
  member: WorkspaceMemberResult['member'],
  nodId: string,
) {
  // Check nod exists and is published in this workspace
  const [nod] = await db
    .select({
      id: nods.id,
      senderId: nods.senderId,
    })
    .from(nods)
    .where(
      and(
        eq(nods.id, nodId),
        eq(nods.workspaceId, workspace.id),
        eq(nods.status, 'published'),
      ),
    )
    .limit(1)

  if (!nod) throw new Error('Nod not found')

  // Get recipient member to block self-vote and for points credit
  const [recipientRow] = await db
    .select({
      memberId: workspaceMembers.id,
      userId: workspaceMembers.userId,
    })
    .from(nodRecipients)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
        eq(workspaceMembers.workspaceId, workspace.id),
      ),
    )
    .where(eq(nodRecipients.nodId, nodId))
    .limit(1)

  if (recipientRow && recipientRow.memberId === member.id) {
    throw new Error('Cannot vote on your own recognition')
  }

  const recipientMemberId = recipientRow?.memberId ?? null

  return await db.transaction(async (tx) => {
    const [existingVote] = await tx
      .select({ id: recognitionVotes.id })
      .from(recognitionVotes)
      .where(
        and(
          eq(recognitionVotes.nodId, nodId),
          eq(recognitionVotes.voterMemberId, member.id),
        ),
      )
      .limit(1)

    if (existingVote) {
      const voteCount = await tx
        .select({ count: sql<number>`count(*)` })
        .from(recognitionVotes)
        .where(eq(recognitionVotes.nodId, nodId))
      return { alreadyVoted: true, voteCount: Number(voteCount[0]?.count ?? 0) }
    }

    const costMode = workspace.voteCostMode ?? 'allowance'

    if (costMode === 'free_capped' && workspace.maxVotesPerRecognition) {
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)` })
        .from(recognitionVotes)
        .where(eq(recognitionVotes.nodId, nodId))
      if (Number(count) >= workspace.maxVotesPerRecognition) {
        throw new Error('Maximum votes reached on this recognition')
      }
    }

    await tx.insert(recognitionVotes).values({
      workspaceId: workspace.id,
      nodId,
      voterMemberId: member.id,
      pointsAwarded: 1,
    })

    if (costMode === 'allowance') {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: member.id,
        balanceType: 'allowance',
        type: 'vote_given',
        points: -1,
        nodId: nodId,
      })
    }

    if (recipientMemberId) {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: recipientMemberId,
        balanceType: 'redeemable',
        type: 'vote_received',
        points: 1,
        nodId: nodId,
      })
    }

    const [{ count: newCount }] = await tx
      .select({ count: sql<number>`count(*)` })
      .from(recognitionVotes)
      .where(eq(recognitionVotes.nodId, nodId))

    return { alreadyVoted: false, voteCount: Number(newCount) }
  })
}

export const voteOnRecognition = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => voteSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)
    const result = await castVote(workspace, member, data.nodId)
    if (!result.alreadyVoted) {
      db.update(workspaceMembers)
        .set({ lastActivityAt: new Date() })
        .where(eq(workspaceMembers.id, member.id))
        .catch(console.error)
    }
    return result
  })

// ── Unvote ────────────────────────────────────────────────────────────────

async function removeVote(
  workspace: WorkspaceMemberResult['workspace'],
  member: WorkspaceMemberResult['member'],
  nodId: string,
) {
  const [vote] = await db
    .select({
      id: recognitionVotes.id,
      pointsAwarded: recognitionVotes.pointsAwarded,
      createdAt: recognitionVotes.createdAt,
    })
    .from(recognitionVotes)
    .where(
      and(
        eq(recognitionVotes.nodId, nodId),
        eq(recognitionVotes.voterMemberId, member.id),
      ),
    )
    .limit(1)

  if (!vote) return { refundedPoints: 0 }

  const [recipientRow] = await db
    .select({ memberId: workspaceMembers.id })
    .from(nodRecipients)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
        eq(workspaceMembers.workspaceId, workspace.id),
      ),
    )
    .where(eq(nodRecipients.nodId, nodId))
    .limit(1)

  const recipientMemberId = recipientRow?.memberId ?? null

  const costMode = workspace.voteCostMode ?? 'allowance'

  await db
    .delete(recognitionVotes)
    .where(eq(recognitionVotes.id, vote.id))

  if (costMode === 'allowance') {
    await awardPoints({
      workspaceId: workspace.id,
      memberId: member.id,
      balanceType: 'allowance',
      type: 'refund',
      points: 1,
      nodId: nodId,
    })
  }

  if (recipientMemberId) {
    await awardPoints({
      workspaceId: workspace.id,
      memberId: recipientMemberId,
      balanceType: 'redeemable',
      type: 'refund',
      points: -1,
      nodId: nodId,
    })
  }

  return { refundedPoints: vote.pointsAwarded ?? 1 }
}

export const unvoteRecognition = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => voteSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)
    return removeVote(workspace, member, data.nodId)
  })

// ── Get voters on a recognition ───────────────────────────────────────────

export const getRecognitionVoters = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => voteSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const voters = await db
      .select({
        memberId: recognitionVotes.voterMemberId,
        votedAt: recognitionVotes.createdAt,
        memberName: users.name,
        memberDisplayName: users.displayName,
        memberImage: users.image,
      })
      .from(recognitionVotes)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, recognitionVotes.voterMemberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(recognitionVotes.nodId, data.nodId),
          eq(recognitionVotes.workspaceId, workspace.id),
        ),
      )
      .orderBy(recognitionVotes.createdAt)

    return {
      voters: voters.map((v) => ({
        memberId: v.memberId,
        memberName: v.memberDisplayName || v.memberName,
        memberImage: v.memberImage,
        votedAt: v.votedAt,
      })),
      totalVotes: voters.length,
    }
  })
