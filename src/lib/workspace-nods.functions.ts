import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, isNull, sql, or, ilike, count, inArray } from 'drizzle-orm'
import { customizationSchema, slugInput } from '@/lib/schemas'
import type { NodCustomization } from './nod.types'
import { db } from './db'
import { publishedNodConditions, timeFilterCondition, reactionCountSubquery } from './db/query-helpers'
import { summarize, escapeLike } from './utils'
import { sendWorkspaceNodEmail } from './services/email-dispatch'
import {
  nods,
  nodRecipients,
  nodValueTags,
  designAssets,
  users,
  workspaceMembers,
  workspaceValues,
  recognitionVotes,
} from './db/schema'
import { generateSlug } from './slug'
import { requireWorkspaceMember } from './workspace-auth'
import { awardPoints } from './services/points'
import { checkAndAwardBadges, updateStreak, checkLevelProgression } from './workspace-badges.functions'

// ── Save workspace nod ────────────────────────────────────────────────────

const saveWorkspaceNodSchema = z.object({
  slug: z.string(),
  nodId: z.uuid().optional(),
  recipientUserId: z.uuid(),
  messageBody: z.string().max(30000),
  summary: z.string().max(150),
  audioUrl: z.string().max(500).optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  valueIds: z.array(z.uuid()).max(5).optional(),
  pointsToSend: z.number().int().min(0).max(10000).optional(),
  publish: z.boolean(),
})

export const saveWorkspaceNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => saveWorkspaceNodSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member: senderMember } = await requireWorkspaceMember(data.slug)
    const workspaceId = workspace.id
    const workspaceName = workspace.name

    if (data.recipientUserId === session.user.id) {
      throw new Error('Cannot send a nod to yourself')
    }

    // Verify recipient is a member
    const [recipientMember] = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        userName: users.name,
        userDisplayName: users.displayName,
        userEmail: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, data.recipientUserId),
        ),
      )
      .limit(1)

    if (!recipientMember) throw new Error('Recipient is not a workspace member')

    if (data.publish) {
      const textContent = data.messageBody.replace(/<[^>]*>/g, '').trim()
      if (!textContent) throw new Error('Message is required to send a nod')
    }

    const status = data.publish ? ('published' as const) : ('draft' as const)
    const now = new Date()
    const slug = data.publish
      ? generateSlug(data.summary || data.messageBody.replace(/<[^>]*>/g, '').trim())
      : undefined

    const nodData = {
      senderId: session.user.id,
      workspaceId,
      messageBody: data.messageBody,
      summary: data.summary || null,
      audioUrl: data.audioUrl ?? null,
      audioDurationSecs: data.audioDurationSecs ?? null,
      customization: data.customization,
      status,
      hiddenFromWall: true,
      publishedAt: data.publish ? now : null,
      updatedAt: now,
      ...(slug ? { slug } : {}),
    }

    const recipientName = recipientMember.userDisplayName || recipientMember.userName

    const recipientData = {
      recipientName,
      email: recipientMember.userEmail,
      claimedByUserId: recipientMember.userId,
      sendPhysicalCopy: false,
    }

    const nodId = await db.transaction(async (tx) => {
      let id: string

      if (data.nodId) {
        const [existing] = await tx
          .select({ id: nods.id })
          .from(nods)
          .where(
            and(
              eq(nods.id, data.nodId),
              eq(nods.senderId, session.user.id),
              eq(nods.status, 'draft'),
              isNull(nods.deletedAt),
            ),
          )

        if (!existing) throw new Error('Draft not found')

        await tx.update(nods).set(nodData).where(eq(nods.id, data.nodId))
        await tx.delete(nodRecipients).where(eq(nodRecipients.nodId, data.nodId))
        await tx.insert(nodRecipients).values({ nodId: data.nodId, ...recipientData })
        id = data.nodId
      } else {
        const [nod] = await tx
          .insert(nods)
          .values({ ...nodData, createdAt: now })
          .returning({ id: nods.id })

        id = nod!.id
        await tx.insert(nodRecipients).values({ nodId: id, ...recipientData })
      }

      if (data.valueIds?.length) {
        const validValues = await tx
          .select({ id: workspaceValues.id })
          .from(workspaceValues)
          .where(and(
            inArray(workspaceValues.id, data.valueIds),
            eq(workspaceValues.workspaceId, workspaceId),
          ))
        const validIds = new Set(validValues.map((v) => v.id))
        const filtered = data.valueIds.filter((vid) => validIds.has(vid))
        if (filtered.length > 0) {
          await tx.delete(nodValueTags).where(eq(nodValueTags.nodId, id))
          await tx.insert(nodValueTags).values(
            filtered.map((vid) => ({
              nodId: id,
              workspaceValueId: vid,
            })),
          )
        }
      }

      return id
    })

    // Points transfer: deduct from sender's allowance, credit recipient's redeemable
    const pts = data.pointsToSend ?? 0
    if (data.publish && pts > 0 && workspace.recognitionMode !== 'cash') {
      await awardPoints({
        workspaceId,
        memberId: senderMember.id,
        balanceType: 'allowance',
        type: 'given',
        points: -pts,
        nodId: nodId,
      })
      await awardPoints({
        workspaceId,
        memberId: recipientMember.memberId,
        balanceType: 'redeemable',
        type: 'received',
        points: pts,
        nodId: nodId,
      })
    }

    if (data.publish && recipientMember.userEmail) {
      const [sender] = await db
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1)

      sendWorkspaceNodEmail({
        recipientEmail: recipientMember.userEmail,
        senderName: sender?.name || 'A teammate',
        workspaceName: workspaceName,
        workspaceSlug: data.slug,
      }).catch(console.error)
    }

    if (data.publish) {
      db.update(workspaceMembers)
        .set({ lastActivityAt: new Date() })
        .where(eq(workspaceMembers.id, senderMember.id))
        .catch(console.error)
    }

    // Badge engine + streak hooks (fire-and-forget on publish)
    if (data.publish) {
      const senderTriggers = ['recognition_given_count', 'unique_recipients', 'value_tag_count', 'points_given_total']
      const recipientTriggers = ['recognition_received_count', 'points_earned_total']

      Promise.all([
        checkAndAwardBadges(workspaceId, senderMember.id, senderTriggers),
        checkAndAwardBadges(workspaceId, recipientMember.memberId, recipientTriggers),
        updateStreak(senderMember.id, 'weekly_recognition'),
        checkLevelProgression(workspaceId, senderMember.id),
        checkLevelProgression(workspaceId, recipientMember.memberId),
      ]).catch(console.error)
    }

    return { nodId, slug: slug ?? null, status }
  })

// ── Wall nods ─────────────────────────────────────────────────────────────

const PAGE_SIZE = 24

const wallNodsSchema = z.object({
  slug: z.string(),
  search: z.string().max(200).optional(),
  time: z.enum(['all', 'week', 'month']).optional(),
  sort: z.enum(['recent', 'popular']).optional(),
  valueId: z.uuid().optional(),
  offset: z.number().int().min(0).optional(),
})

export const getWorkspaceWallNods = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => wallNodsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace: { id: workspaceId }, member } = await requireWorkspaceMember(data.slug)

    const timeFilter = timeFilterCondition(data.time)
    const conditions = [
      eq(nods.workspaceId, workspaceId),
      ...publishedNodConditions(),
      ...(timeFilter ? [timeFilter] : []),
    ]

    if (data.search?.trim()) {
      const term = `%${escapeLike(data.search.trim())}%`
      conditions.push(
        or(
          ilike(nodRecipients.recipientName, term),
          ilike(users.name, term),
          ilike(nods.summary, term),
        )!,
      )
    }

    if (data.valueId) {
      conditions.push(
        sql`${nods.id} IN (SELECT ${nodValueTags.nodId} FROM ${nodValueTags} WHERE ${nodValueTags.workspaceValueId} = ${data.valueId})`,
      )
    }

    const reactionCountSq = reactionCountSubquery()

    let query = db
      .select({
        id: nods.id,
        slug: nods.slug,
        summary: nods.summary,
        messageBody: nods.messageBody,
        publishedAt: nods.publishedAt,
        recipientName: nodRecipients.recipientName,
        senderName: users.name,
        senderDisplayName: users.displayName,
        backgroundColorHex: designAssets.colorHex,
        backgroundFileUrl: designAssets.fileUrl,
        reactionCount: sql<number>`coalesce(${reactionCountSq.count}, 0)`.as('total_reactions'),
      })
      .from(nods)
      .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
      .leftJoin(users, eq(users.id, nods.senderId))
      .leftJoin(
        designAssets,
        eq(designAssets.id, sql`(${nods.customization}->>'backgroundId')::uuid`),
      )
      .leftJoin(reactionCountSq, eq(reactionCountSq.nodId, nods.id))
      .where(and(...conditions))
      .$dynamic()

    const sort = data.sort ?? 'recent'
    if (sort === 'popular') {
      query = query.orderBy(
        desc(sql`coalesce(${reactionCountSq.count}, 0)`),
        desc(nods.publishedAt),
      )
    } else {
      query = query.orderBy(desc(nods.publishedAt))
    }

    const offset = data.offset ?? 0
    const rows = await query.limit(PAGE_SIZE + 1).offset(offset)

    const hasMore = rows.length > PAGE_SIZE
    const pageRows = rows.slice(0, PAGE_SIZE)

    const nodIds = pageRows.map((r) => r.id)
    const valueTags =
      nodIds.length > 0
        ? await db
            .select({
              nodId: nodValueTags.nodId,
              valueId: workspaceValues.id,
              valueName: workspaceValues.name,
              valueEmoji: workspaceValues.emoji,
              valueColor: workspaceValues.color,
            })
            .from(nodValueTags)
            .innerJoin(
              workspaceValues,
              eq(workspaceValues.id, nodValueTags.workspaceValueId),
            )
            .where(inArray(nodValueTags.nodId, nodIds))
        : []

    const tagsByNod = new Map<string, typeof valueTags>()
    for (const t of valueTags) {
      const arr = tagsByNod.get(t.nodId) ?? []
      arr.push(t)
      tagsByNod.set(t.nodId, arr)
    }

    // Batch-load vote counts and current user's votes
    const [voteCounts, myVotes] = nodIds.length > 0
      ? await Promise.all([
          db
            .select({
              nodId: recognitionVotes.nodId,
              count: sql<number>`count(*)`.as('vote_count'),
            })
            .from(recognitionVotes)
            .where(inArray(recognitionVotes.nodId, nodIds))
            .groupBy(recognitionVotes.nodId),
          db
            .select({ nodId: recognitionVotes.nodId })
            .from(recognitionVotes)
            .where(
              and(
                inArray(recognitionVotes.nodId, nodIds),
                eq(recognitionVotes.voterMemberId, member.id),
              ),
            ),
        ])
      : [[], []]

    const voteCountMap = new Map(voteCounts.map((v) => [v.nodId, Number(v.count)]))
    const myVoteSet = new Set(myVotes.map((v) => v.nodId))

    const items = pageRows.map((row) => ({
      id: row.id,
      slug: row.slug,
      summary: row.summary,
      messagePreview: row.messageBody.slice(0, 200),
      publishedAt: row.publishedAt,
      recipientName: row.recipientName ?? null,
      senderName: row.senderDisplayName || row.senderName || null,
      backgroundColorHex: row.backgroundColorHex ?? null,
      backgroundFileUrl: row.backgroundFileUrl ?? null,
      reactionCount: Number(row.reactionCount) || 0,
      voteCount: voteCountMap.get(row.id) ?? 0,
      hasVoted: myVoteSet.has(row.id),
      values: (tagsByNod.get(row.id) ?? []).map((t) => ({
        id: t.valueId,
        name: t.valueName,
        emoji: t.valueEmoji,
        color: t.valueColor,
      })),
    }))

    return { items, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null }
  })

// ── Single nod ────────────────────────────────────────────────────────────

const slugNodIdInput = z.object({ slug: z.string().min(1), nodId: z.uuid() })

export const getWorkspaceNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugNodIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace: { id: workspaceId } } = await requireWorkspaceMember(data.slug)

    const [row] = await db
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
          eq(nods.id, data.nodId),
          eq(nods.workspaceId, workspaceId),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!row) throw new Error('Nod not found')
    return {
      ...row,
      senderName: row.senderDisplayName || row.senderName,
      customization: row.customization as NodCustomization,
    }
  })

// ── Dashboard stats ────────────────────────────────────────────────────────

export const getWorkspaceDashboardStats = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace: { id: workspaceId } } = await requireWorkspaceMember(data.slug)
    const userId = session.user.id

    const [[sentResult], [receivedResult], [totalResult]] = await Promise.all([
      db
        .select({ value: count() })
        .from(nods)
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.senderId, userId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
          ),
        ),
      db
        .select({ value: count() })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nodRecipients.claimedByUserId, userId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
          ),
        ),
      db
        .select({ value: count() })
        .from(nods)
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
          ),
        ),
    ])

    const recentNods = await db
      .select({
        id: nods.id,
        summary: nods.summary,
        messageBody: nods.messageBody,
        publishedAt: nods.publishedAt,
        recipientName: nodRecipients.recipientName,
        senderName: users.name,
        senderDisplayName: users.displayName,
      })
      .from(nods)
      .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
      .leftJoin(users, eq(users.id, nods.senderId))
      .where(
        and(
          eq(nods.workspaceId, workspaceId),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )
      .orderBy(desc(nods.publishedAt))
      .limit(5)

    return {
      nodsSent: sentResult?.value ?? 0,
      nodsReceived: receivedResult?.value ?? 0,
      totalNods: totalResult?.value ?? 0,
      recentNods: recentNods.map((r) => ({
        id: r.id,
        summary: summarize(r.summary, r.messageBody),
        publishedAt: r.publishedAt,
        recipientName: r.recipientName ?? null,
        senderName: r.senderDisplayName || r.senderName || null,
      })),
    }
  })

// ── Leaderboard ───────────────────────────────────────────────────────

const leaderboardSchema = z.object({
  slug: z.string(),
  time: z.enum(['all', 'week', 'month']).optional(),
  metric: z.enum(['sent', 'received']).optional(),
})

export const getWorkspaceLeaderboard = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => leaderboardSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace: { id: workspaceId } } = await requireWorkspaceMember(data.slug)

    const metric = data.metric ?? 'sent'
    const leaderboardTimeFilter = timeFilterCondition(data.time)
    const timeConditions = [
      eq(nods.workspaceId, workspaceId),
      ...publishedNodConditions(),
      ...(leaderboardTimeFilter ? [leaderboardTimeFilter] : []),
    ]

    if (metric === 'sent') {
      const rows = await db
        .select({
          userId: workspaceMembers.userId,
          userName: users.displayName,
          userNameFallback: users.name,
          userImage: users.image,
          department: workspaceMembers.department,
          nodCount: sql<number>`count(${nods.id})`.as('note_count'),
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .leftJoin(
          nods,
          and(
            eq(nods.senderId, workspaceMembers.userId),
            ...timeConditions,
          ),
        )
        .where(eq(workspaceMembers.workspaceId, workspaceId))
        .groupBy(
          workspaceMembers.userId,
          users.displayName,
          users.name,
          users.image,
          workspaceMembers.department,
        )
        .orderBy(desc(sql`count(${nods.id})`))
        .limit(200)

      return rows.map((r, i) => ({
        rank: i + 1,
        userId: r.userId,
        userName: r.userName || r.userNameFallback || null,
        userImage: r.userImage,
        department: r.department,
        nodCount: Number(r.nodCount) || 0,
      }))
    }

    // received
    const rows = await db
      .select({
        userId: workspaceMembers.userId,
        userName: users.displayName,
        userNameFallback: users.name,
        userImage: users.image,
        department: workspaceMembers.department,
        nodCount: sql<number>`count(${nodRecipients.id})`.as('note_count'),
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .leftJoin(
        nodRecipients,
        eq(nodRecipients.claimedByUserId, workspaceMembers.userId),
      )
      .leftJoin(
        nods,
        and(
          eq(nods.id, nodRecipients.nodId),
          ...timeConditions,
        ),
      )
      .where(eq(workspaceMembers.workspaceId, workspaceId))
      .groupBy(
        workspaceMembers.userId,
        users.displayName,
        users.name,
        users.image,
        workspaceMembers.department,
      )
      .orderBy(desc(sql`count(${nodRecipients.id})`))
      .limit(200)

    return rows.map((r, i) => ({
      rank: i + 1,
      userId: r.userId,
      userName: r.userName || r.userNameFallback || null,
      userImage: r.userImage,
      department: r.department,
      nodCount: Number(r.nodCount) || 0,
    }))
  })
