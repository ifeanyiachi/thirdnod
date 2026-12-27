import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import {
  eq,
  and,
  or,
  desc,
  gt,
  sql,
  inArray,
  ilike,
  count,
  type SQL,
} from 'drizzle-orm'
import { db } from './db'
import { gifOrOwnMediaUrl } from './media-url'
import {
  publishedNodConditions,
  timeFilterCondition,
} from './db/query-helpers'
import { escapeLike } from './utils'
import {
  nods,
  nodRecipients,
  nodValueTags,
  nodReactions,
  nodResponses,
  users,
  workspaceMembers,
  workspaceValues,
  recognitionVotes,
  flagReports,
  pointsTransactions,
  milestoneEvents,
  milestoneMessages,
  milestoneMessageReactions,
  workspaceMilestoneConfigs,
  orgTeamMembers,
} from './db/schema'
import { requireWorkspaceMember, requirePermission } from './workspace-auth'
import { hasMinRole } from './permissions'
import { generateSlug } from './slug'
import { awardPoints } from './services/points'
import { sendWorkspaceNodEmail } from './services/email-dispatch'
import { rateLimit } from './rate-limit'
import { createNotification } from './notification.functions'

const POST_TYPES = [
  'peer_recognition',
  'highlight',
  'milestone',
  'nomination_winner',
  'badge_earned',
  'level_up',
  'group_recognition',
  'card_signing',
] as const

const FEED_PAGE_SIZE = 20

// ── getFeedPosts ─────────────────────────────────────────────────────────

const feedFiltersSchema = z.object({
  slug: z.string(),
  cursor: z
    .object({
      publishedAt: z.string(),
      id: z.uuid(),
    })
    .optional(),
  limit: z.number().int().min(1).max(50).optional(),
  postType: z.enum(POST_TYPES).optional(),
  valueId: z.uuid().optional(),
  memberId: z.uuid().optional(),
  department: z.string().optional(),
  search: z.string().max(200).optional(),
  timeRange: z.enum(['week', 'month', 'quarter', 'all']).optional(),
  hashtag: z.string().max(100).optional(),
  sort: z.enum(['recent', 'popular']).optional(),
  senderId: z.uuid().optional(),
  recipientId: z.uuid().optional(),
})

export const getFeedPosts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => feedFiltersSchema.parse(data))
  .handler(async ({ data }) => {
    const {
      session,
      workspace: { id: workspaceId },
      member,
    } = await requireWorkspaceMember(data.slug)

    const limit = data.limit ?? FEED_PAGE_SIZE
    const timeFilter = timeFilterCondition(data.timeRange)

    const baseConditions = [
      eq(nods.workspaceId, workspaceId),
      ...publishedNodConditions(),
      eq(nods.hiddenFromWall, false),
      ...(timeFilter ? [timeFilter] : []),
    ]

    if (data.postType) {
      baseConditions.push(eq(nods.postType, data.postType))
    }

    if (data.valueId) {
      baseConditions.push(
        sql`${nods.id} IN (
          SELECT ${nodValueTags.nodId} FROM ${nodValueTags}
          WHERE ${nodValueTags.workspaceValueId} = ${data.valueId}
        )`,
      )
    }

    if (data.memberId) {
      baseConditions.push(
        or(
          eq(nods.senderId, data.memberId),
          sql`${nods.id} IN (
            SELECT ${nodRecipients.nodId} FROM ${nodRecipients}
            WHERE ${nodRecipients.claimedByUserId} = ${data.memberId}
          )`,
        )!,
      )
    }

    if (data.department) {
      baseConditions.push(
        sql`${nods.senderId} IN (
          SELECT ${workspaceMembers.userId} FROM ${workspaceMembers}
          WHERE ${workspaceMembers.workspaceId} = ${workspaceId}
            AND ${workspaceMembers.department} = ${data.department}
        )`,
      )
    }

    if (data.hashtag?.trim()) {
      baseConditions.push(
        sql`${data.hashtag.trim().toLowerCase()} = ANY(${nods.hashtags})`,
      )
    }

    if (data.senderId) {
      baseConditions.push(eq(nods.senderId, data.senderId))
    }

    if (data.recipientId) {
      baseConditions.push(
        sql`${nods.id} IN (
          SELECT ${nodRecipients.nodId} FROM ${nodRecipients}
          WHERE ${nodRecipients.claimedByUserId} = ${data.recipientId}
        )`,
      )
    }

    if (data.search?.trim()) {
      const term = data.search.trim()
      const likeTerm = `%${escapeLike(term)}%`
      baseConditions.push(
        or(
          sql`${nods.searchVector} @@ plainto_tsquery('english', ${term})`,
          ilike(nods.messageBody, likeTerm),
          sql`${nods.id} IN (
            SELECT nr.nod_id FROM nod_recipients nr WHERE nr.recipient_name ILIKE ${likeTerm}
          )`,
          sql`${nods.senderId} IN (
            SELECT u.id FROM users u WHERE u.name ILIKE ${likeTerm}
          )`,
        )!,
      )
    }

    // Pinned posts: only on the first page (no cursor)
    let pinned: Awaited<ReturnType<typeof queryFeedRows>> = []
    if (!data.cursor) {
      const pinnedConditions = [
        ...baseConditions,
        gt(nods.pinnedUntil, sql`now()`),
      ]
      pinned = await queryFeedRows(pinnedConditions, desc(nods.pinnedUntil), 10)
    }

    const pinnedIds = pinned.map((p) => p.id)

    // Main chronological query
    const chronoConditions = [...baseConditions]

    if (pinnedIds.length > 0) {
      chronoConditions.push(
        sql`${nods.id} NOT IN (${sql.join(
          pinnedIds.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      )
    }

    // For popular sort, skip cursor pagination (popularity ordering
    // doesn't have a stable cursor key). Acceptable for v1.
    if (data.cursor && data.sort !== 'popular') {
      chronoConditions.push(
        sql`(${nods.publishedAt}, ${nods.id}) < (${data.cursor.publishedAt}::timestamp, ${data.cursor.id}::uuid)`,
      )
    }

    const sortOrder: SQL = data.sort === 'popular'
      ? sql`(${nods.reactionCount} + ${nods.commentCount} + ${nods.boostCount}) DESC, ${nods.publishedAt} DESC`
      : desc(nods.publishedAt)

    const rows = await queryFeedRows(
      chronoConditions,
      sortOrder,
      limit + 1,
    )

    const hasMore = rows.length > limit
    const pageRows = rows.slice(0, limit)

    const allRows = [...pinned, ...pageRows]
    const allNodIds = allRows.map((r) => r.id)

    let valueTagsMap = new Map<string, { id: string; name: string; emoji: string | null; color: string | null }[]>()
    let recipientsMap = new Map<string, { id: string; name: string; avatarUrl: string | null; memberId: string | null }[]>()
    let userReactionsMap = new Map<string, string[]>()
    let userBoostSet = new Set<string>()
    let pileOnMap = new Map<string, PileOnData>()
    let hiddenMilestoneNodIds = new Set<string>()

    if (allNodIds.length > 0) {
      const [vt, rp, ur, ub, po] = await Promise.all([
        loadValueTags(allNodIds),
        loadRecipients(allNodIds),
        loadUserReactions(allNodIds, session.user.id),
        loadUserBoosts(allNodIds, member.id),
        loadMilestonePileOnData(allRows, session.user.id, member.id),
      ])
      valueTagsMap = vt
      recipientsMap = rp
      userReactionsMap = ur
      userBoostSet = ub
      pileOnMap = po.pileOnMap
      hiddenMilestoneNodIds = po.hiddenNodIds
    }

    const mapRow = (row: (typeof allRows)[number]) => ({
      id: row.id,
      slug: row.slug,
      postType: row.postType,
      messageBody: row.messageBody,
      messagePreview: row.messageBody.replace(/<[^>]*>/g, '').slice(0, 280),
      summary: row.summary,
      mediaUrl: row.mediaUrl,
      mediaType: row.mediaType,
      mediaWidth: row.mediaWidth ?? null,
      mediaHeight: row.mediaHeight ?? null,
      hashtags: row.hashtags ?? [],
      metadata: row.metadata ?? {},
      pinnedUntil: row.pinnedUntil?.toISOString() ?? null,
      publishedAt: row.publishedAt!.toISOString(),
      sender: {
        id: row.senderId!,
        name: row.senderDisplayName || row.senderName || 'Unknown',
        avatarUrl: row.senderImage,
        jobTitle: row.senderJobTitle,
        department: row.senderDepartment,
      },
      recipients: recipientsMap.get(row.id) ?? [],
      values: valueTagsMap.get(row.id) ?? [],
      reactionCount: row.reactionCount ?? 0,
      commentCount: row.commentCount ?? 0,
      boostCount: row.boostCount ?? 0,
      boostPointsTotal: row.boostPointsTotal ?? 0,
      userReactions: userReactionsMap.get(row.id) ?? [],
      userHasBoosted: userBoostSet.has(row.id),
      pointsAwarded: row.pointsPerRecipient ?? null,
      pointsDistributionMode: row.pointsDistributionMode ?? null,
      senderRole: row.senderRole ?? null,
      hiddenFromWall: row.hiddenFromWall ?? false,
      pileOn: pileOnMap.get(row.id) ?? null,
    })

    const nextCursor = hasMore && pageRows.length > 0
      ? {
          publishedAt: pageRows[pageRows.length - 1]!.publishedAt!.toISOString(),
          id: pageRows[pageRows.length - 1]!.id,
        }
      : null

    return {
      pinned: pinned.filter((r) => !hiddenMilestoneNodIds.has(r.id)).map(mapRow),
      items: pageRows.filter((r) => !hiddenMilestoneNodIds.has(r.id)).map(mapRow),
      nextCursor,
    }
  })

// ── getNewPostsCount ─────────────────────────────────────────────────────

const newPostsCountSchema = z.object({
  slug: z.string(),
  since: z.string(),
})

export const getNewPostsCount = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => newPostsCountSchema.parse(data))
  .handler(async ({ data }) => {
    const {
      workspace: { id: workspaceId },
    } = await requireWorkspaceMember(data.slug)

    const [result] = await db
      .select({ value: count() })
      .from(nods)
      .where(
        and(
          eq(nods.workspaceId, workspaceId),
          ...publishedNodConditions(),
          eq(nods.hiddenFromWall, false),
          gt(nods.publishedAt, sql`${data.since}::timestamp`),
        ),
      )

    return { count: result?.value ?? 0 }
  })

// ── createFeedPost ───────────────────────────────────────────────────────

const createFeedPostSchema = z.object({
  slug: z.string(),
  recipientUserId: z.uuid(),
  messageBody: z.string().min(1).max(30000),
  summary: z.string().max(150).optional(),
  valueIds: z.array(z.uuid()).max(5).optional(),
  pointsToSend: z.number().int().min(0).max(10000).optional(),
  mediaUrl: gifOrOwnMediaUrl.optional(),
  mediaType: z.enum(['image', 'gif']).optional(),
  mediaWidth: z.number().int().positive().optional(),
  mediaHeight: z.number().int().positive().optional(),
})

export const createFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const {
      session,
      workspace,
      member: senderMember,
    } = await requireWorkspaceMember(data.slug)
    const workspaceId = workspace.id

    const rl = await rateLimit({
      name: 'create-feed-post',
      key: session.user.id,
      limit: 20,
      windowMs: 86_400_000,
    })
    if (!rl.ok) throw new Error("You've reached the limit for posting (20 per day). Please try again later.")

    if (data.recipientUserId === session.user.id) {
      throw new Error('Cannot recognize yourself')
    }

    if ((data.mediaUrl && !data.mediaType) || (!data.mediaUrl && data.mediaType)) {
      throw new Error('Media URL and media type must both be provided or both omitted')
    }

    const textContent = data.messageBody.replace(/<[^>]*>/g, '').trim()
    if (!textContent) throw new Error('Message is required')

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

    const pointsReq = workspace.peerRecognitionPointsRequirement ?? 'optional'
    const pts = data.pointsToSend ?? 0

    if (pointsReq === 'required' && pts <= 0) {
      throw new Error('Points are required for peer recognition in this workspace')
    }
    if (pointsReq === 'disabled') {
      data.pointsToSend = 0
    }

    const hashtags = extractHashtags(textContent)
    const slug = generateSlug(data.summary || textContent)
    const now = new Date()

    const nodId = await db.transaction(async (tx) => {
      const [nod] = await tx
        .insert(nods)
        .values({
          senderId: session.user.id,
          workspaceId,
          messageBody: data.messageBody,
          summary: data.summary || null,
          postType: 'peer_recognition',
          mediaUrl: data.mediaUrl ?? null,
          mediaType: data.mediaType ?? null,
          mediaWidth: data.mediaWidth ?? null,
          mediaHeight: data.mediaHeight ?? null,
          hashtags: hashtags.length > 0 ? hashtags : null,
          metadata: {},
          customization: {},
          status: 'published',
          hiddenFromWall: false,
          publishedAt: now,
          slug,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: nods.id })

      const id = nod!.id

      const recipientName =
        recipientMember.userDisplayName || recipientMember.userName
      await tx.insert(nodRecipients).values({
        nodId: id,
        recipientName,
        email: recipientMember.userEmail,
        claimedByUserId: recipientMember.userId,
        sendPhysicalCopy: false,
      })

      if (data.valueIds?.length) {
        const validValues = await tx
          .select({ id: workspaceValues.id })
          .from(workspaceValues)
          .where(
            and(
              inArray(workspaceValues.id, data.valueIds),
              eq(workspaceValues.workspaceId, workspaceId),
            ),
          )
        const validIds = new Set(validValues.map((v) => v.id))
        const filtered = data.valueIds.filter((vid) => validIds.has(vid))
        if (filtered.length > 0) {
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

    if (pts > 0 && workspace.recognitionMode !== 'cash') {
      await awardPoints({
        workspaceId,
        memberId: senderMember.id,
        balanceType: 'allowance',
        type: 'given',
        points: -pts,
        nodId,
      })
      await awardPoints({
        workspaceId,
        memberId: recipientMember.memberId,
        balanceType: 'redeemable',
        type: 'received',
        points: pts,
        nodId,
      })
    }

    const [sender] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1)

    const senderName = sender?.name || 'A teammate'

    if (recipientMember.userEmail) {
      sendWorkspaceNodEmail({
        recipientEmail: recipientMember.userEmail,
        senderName,
        workspaceName: workspace.name,
        workspaceSlug: data.slug,
      }).catch(console.error)
    }

    // Notify recipient: recognition_received
    createNotification({
      userId: data.recipientUserId,
      type: 'recognition_received',
      title: `${senderName} recognized you`,
      body: textContent.slice(0, 150),
      data: { nodId, workspaceSlug: data.slug },
    }).catch(() => {})

    // If points > 0, also notify: points_received
    if (pts > 0) {
      createNotification({
        userId: data.recipientUserId,
        type: 'points_received',
        title: `You received ${pts} points`,
        body: `${senderName} sent you ${pts} points with their recognition`,
        data: { nodId, workspaceSlug: data.slug, points: pts },
      }).catch(() => {})
    }

    return { nodId, slug }
  })

function extractHashtags(text: string): string[] {
  const matches = text.match(/#\w+/g)
  if (!matches) return []
  return [...new Set(matches.map((m) => m.toLowerCase()))].slice(0, 10)
}

// ── toggleFeedReaction ──────────────────────────────────────────────────

const ALLOWED_EMOJIS = ['❤️', '😊', '🎉', '👏', '🙏', '😍'] as const

const toggleFeedReactionSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  emoji: z.string().max(10),
})

export const toggleFeedReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleFeedReactionSchema.parse(data))
  .handler(async ({ data }) => {
    const { session } = await requireWorkspaceMember(data.slug)
    const userId = session.user.id

    const rl = await rateLimit({
      name: 'feed-reaction',
      key: userId,
      limit: 20,
      windowMs: 60_000,
    })
    if (!rl.ok) throw new Error("You've reached the limit for reactions (20 per minute). Please try again later.")

    if (!ALLOWED_EMOJIS.includes(data.emoji as (typeof ALLOWED_EMOJIS)[number])) {
      throw new Error('Invalid emoji')
    }

    const [existing] = await db
      .select({ id: nodReactions.id })
      .from(nodReactions)
      .where(
        and(
          eq(nodReactions.nodId, data.postId),
          eq(nodReactions.userId, userId),
          eq(nodReactions.emoji, data.emoji),
        ),
      )

    if (existing) {
      await db.transaction(async (tx) => {
        await tx.delete(nodReactions).where(eq(nodReactions.id, existing.id))
        await tx
          .update(nods)
          .set({ reactionCount: sql`GREATEST(${nods.reactionCount} - 1, 0)` })
          .where(eq(nods.id, data.postId))
      })
      return { added: false }
    }

    await db.transaction(async (tx) => {
      await tx.insert(nodReactions).values({
        nodId: data.postId,
        userId,
        emoji: data.emoji,
      })
      await tx
        .update(nods)
        .set({ reactionCount: sql`${nods.reactionCount} + 1` })
        .where(eq(nods.id, data.postId))
    })

    // Notify post owner about reaction (fire-and-forget)
    db.select({ senderId: nods.senderId })
      .from(nods)
      .where(eq(nods.id, data.postId))
      .limit(1)
      .then(([post]) => {
        if (post?.senderId && post.senderId !== userId) {
          createNotification({
            userId: post.senderId,
            type: 'reaction',
            title: 'Someone reacted to your recognition',
            body: `reacted with ${data.emoji}`,
            data: { nodId: data.postId, emoji: data.emoji },
          }).catch(() => {})
        }
      })
      .catch(() => {})

    return { added: true }
  })

// ── getReactionDetails ──────────────────────────────────────────────────

const getReactionDetailsSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
})

export const getReactionDetails = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getReactionDetailsSchema.parse(data))
  .handler(async ({ data }) => {
    await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        emoji: nodReactions.emoji,
        userId: nodReactions.userId,
        userName: users.name,
        userDisplayName: users.displayName,
        userImage: users.image,
      })
      .from(nodReactions)
      .leftJoin(users, eq(users.id, nodReactions.userId))
      .where(eq(nodReactions.nodId, data.postId))
      .orderBy(nodReactions.createdAt)

    const grouped = new Map<
      string,
      { emoji: string; count: number; users: { id: string; name: string; avatarUrl: string | null }[] }
    >()

    for (const r of rows) {
      const entry = grouped.get(r.emoji) ?? { emoji: r.emoji, count: 0, users: [] }
      entry.count++
      if (r.userId) {
        entry.users.push({
          id: r.userId,
          name: r.userDisplayName || r.userName || 'Unknown',
          avatarUrl: r.userImage,
        })
      }
      grouped.set(r.emoji, entry)
    }

    return [...grouped.values()]
  })

// ── addFeedComment ──────────────────────────────────────────────────────

const addFeedCommentSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  body: z.string().min(1).max(2000),
})

export const addFeedComment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addFeedCommentSchema.parse(data))
  .handler(async ({ data }) => {
    const { session } = await requireWorkspaceMember(data.slug)
    const userId = session.user.id

    const rl = await rateLimit({
      name: 'feed-comment',
      key: userId,
      limit: 30,
      windowMs: 3_600_000,
    })
    if (!rl.ok) throw new Error("You've reached the limit for comments (30 per hour). Please try again later.")

    if (!data.body.trim()) throw new Error('Comment cannot be empty')

    const [comment] = await db.transaction(async (tx) => {
      const inserted = await tx
        .insert(nodResponses)
        .values({
          nodId: data.postId,
          userId,
          responseBody: data.body,
        })
        .returning({
          id: nodResponses.id,
          createdAt: nodResponses.createdAt,
        })

      await tx
        .update(nods)
        .set({ commentCount: sql`${nods.commentCount} + 1` })
        .where(eq(nods.id, data.postId))

      return inserted
    })

    const [user] = await db
      .select({
        name: users.name,
        displayName: users.displayName,
        image: users.image,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    // Notify post owner about comment
    db.select({ senderId: nods.senderId })
      .from(nods)
      .where(eq(nods.id, data.postId))
      .limit(1)
      .then(([post]) => {
        if (post?.senderId && post.senderId !== userId) {
          const commenterName = user?.displayName || user?.name || 'Someone'
          createNotification({
            userId: post.senderId,
            type: 'response',
            title: `${commenterName} commented on your recognition`,
            body: data.body.slice(0, 150),
            data: { nodId: data.postId },
          }).catch(() => {})
        }
      })
      .catch(() => {})

    return {
      id: comment!.id,
      body: data.body,
      user: {
        id: userId,
        name: user?.displayName || user?.name || 'Unknown',
        avatarUrl: user?.image ?? null,
      },
      createdAt: comment!.createdAt?.toISOString() ?? new Date().toISOString(),
    }
  })

// ── deleteFeedComment ───────────────────────────────────────────────────

const deleteFeedCommentSchema = z.object({
  slug: z.string(),
  commentId: z.uuid(),
})

export const deleteFeedComment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteFeedCommentSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, effectiveRole } = await requireWorkspaceMember(data.slug)

    const [comment] = await db
      .select({
        id: nodResponses.id,
        nodId: nodResponses.nodId,
        userId: nodResponses.userId,
      })
      .from(nodResponses)
      .where(eq(nodResponses.id, data.commentId))

    if (!comment) throw new Error('Comment not found')

    const isOwner = comment.userId === session.user.id
    const isAdmin = hasMinRole(effectiveRole, 'workspace_admin')
    if (!isOwner && !isAdmin) throw new Error('Not authorized')

    await db.transaction(async (tx) => {
      await tx.delete(nodResponses).where(eq(nodResponses.id, data.commentId))
      await tx
        .update(nods)
        .set({ commentCount: sql`GREATEST(${nods.commentCount} - 1, 0)` })
        .where(eq(nods.id, comment.nodId))
    })

    return { deleted: true }
  })

// ── getFeedComments ─────────────────────────────────────────────────────

const getFeedCommentsSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).optional(),
})

export const getFeedComments = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getFeedCommentsSchema.parse(data))
  .handler(async ({ data }) => {
    await requireWorkspaceMember(data.slug)
    const limit = data.limit ?? 20

    const conditions = [eq(nodResponses.nodId, data.postId)]

    if (data.cursor) {
      conditions.push(gt(nodResponses.createdAt, sql`${data.cursor}::timestamp`))
    }

    const rows = await db
      .select({
        id: nodResponses.id,
        body: nodResponses.responseBody,
        userId: nodResponses.userId,
        userName: users.name,
        userDisplayName: users.displayName,
        userImage: users.image,
        createdAt: nodResponses.createdAt,
      })
      .from(nodResponses)
      .leftJoin(users, eq(users.id, nodResponses.userId))
      .where(and(...conditions))
      .orderBy(nodResponses.createdAt)
      .limit(limit + 1)

    const hasMore = rows.length > limit
    const items = rows.slice(0, limit)

    return {
      items: items.map((r) => ({
        id: r.id,
        body: r.body,
        user: {
          id: r.userId ?? '',
          name: r.userDisplayName || r.userName || 'Unknown',
          avatarUrl: r.userImage ?? null,
        },
        createdAt: r.createdAt?.toISOString() ?? new Date().toISOString(),
      })),
      nextCursor: hasMore && items.length > 0
        ? items[items.length - 1]!.createdAt?.toISOString() ?? null
        : null,
    }
  })

// ── boostFeedPost ───────────────────────────────────────────────────────

const boostFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  points: z.number().int().min(1).max(100).optional(),
})

export const boostFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => boostFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(data.slug)
    const workspaceId = workspace.id
    const boostPoints = data.points ?? 1

    const [nod] = await db
      .select({ id: nods.id, senderId: nods.senderId })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.postId),
          eq(nods.workspaceId, workspaceId),
          eq(nods.status, 'published'),
        ),
      )
      .limit(1)

    if (!nod) throw new Error('Post not found')

    const [recipientRow] = await db
      .select({ memberId: workspaceMembers.id })
      .from(nodRecipients)
      .innerJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
          eq(workspaceMembers.workspaceId, workspaceId),
        ),
      )
      .where(eq(nodRecipients.nodId, data.postId))
      .limit(1)

    if (recipientRow?.memberId === member.id) {
      throw new Error('Cannot boost your own recognition')
    }

    const [existingVote] = await db
      .select({ id: recognitionVotes.id })
      .from(recognitionVotes)
      .where(
        and(
          eq(recognitionVotes.nodId, data.postId),
          eq(recognitionVotes.voterMemberId, member.id),
        ),
      )
      .limit(1)

    if (existingVote) throw new Error('Already boosted this post')

    await db.transaction(async (tx) => {
      await tx.insert(recognitionVotes).values({
        workspaceId,
        nodId: data.postId,
        voterMemberId: member.id,
        pointsAwarded: boostPoints,
      })

      await tx
        .update(nods)
        .set({
          boostCount: sql`${nods.boostCount} + 1`,
          boostPointsTotal: sql`${nods.boostPointsTotal} + ${boostPoints}`,
        })
        .where(eq(nods.id, data.postId))
    })

    const costMode = workspace.voteCostMode ?? 'allowance'
    if (costMode === 'allowance') {
      await awardPoints({
        workspaceId,
        memberId: member.id,
        balanceType: 'allowance',
        type: 'vote_given',
        points: -boostPoints,
        nodId: data.postId,
      })
    }

    if (recipientRow?.memberId) {
      await awardPoints({
        workspaceId,
        memberId: recipientRow.memberId,
        balanceType: 'redeemable',
        type: 'vote_received',
        points: boostPoints,
        nodId: data.postId,
      })
    }

    // Notify post sender about boost
    if (nod.senderId && nod.senderId !== session.user.id) {
      createNotification({
        userId: nod.senderId,
        type: 'points_voted',
        title: 'Someone boosted your recognition',
        body: `Your recognition received a ${boostPoints}-point boost`,
        data: { nodId: data.postId, points: boostPoints },
      }).catch(() => {})
    }

    return { success: true }
  })

// ── removeFeedBoost ─────────────────────────────────────────────────────

const removeFeedBoostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
})

export const removeFeedBoost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeFeedBoostSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [vote] = await db
      .select({
        id: recognitionVotes.id,
        pointsAwarded: recognitionVotes.pointsAwarded,
      })
      .from(recognitionVotes)
      .where(
        and(
          eq(recognitionVotes.nodId, data.postId),
          eq(recognitionVotes.voterMemberId, member.id),
        ),
      )
      .limit(1)

    if (!vote) return { success: true }

    const pts = vote.pointsAwarded ?? 1

    await db.transaction(async (tx) => {
      await tx.delete(recognitionVotes).where(eq(recognitionVotes.id, vote.id))
      await tx
        .update(nods)
        .set({
          boostCount: sql`GREATEST(${nods.boostCount} - 1, 0)`,
          boostPointsTotal: sql`GREATEST(${nods.boostPointsTotal} - ${pts}, 0)`,
        })
        .where(eq(nods.id, data.postId))
    })

    const costMode = workspace.voteCostMode ?? 'allowance'
    if (costMode === 'allowance') {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: member.id,
        balanceType: 'allowance',
        type: 'refund',
        points: pts,
        nodId: data.postId,
      })
    }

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
      .where(eq(nodRecipients.nodId, data.postId))
      .limit(1)

    if (recipientRow?.memberId) {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: recipientRow.memberId,
        balanceType: 'redeemable',
        type: 'refund',
        points: -pts,
        nodId: data.postId,
      })
    }

    return { success: true }
  })

// ── pinFeedPost ───────────────────────────────────────────────────────

const pinFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  durationDays: z.number().int().min(1).max(30).default(7),
})

export const pinFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => pinFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'feed.moderate')

    const [post] = await db
      .select({ id: nods.id })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.postId),
          eq(nods.workspaceId, workspace.id),
          ...publishedNodConditions(),
        ),
      )
      .limit(1)

    if (!post) throw new Error('Post not found')

    const pinnedUntil = new Date(
      Date.now() + data.durationDays * 24 * 60 * 60 * 1000,
    )

    await db
      .update(nods)
      .set({ pinnedUntil })
      .where(eq(nods.id, data.postId))

    return { success: true, pinnedUntil: pinnedUntil.toISOString() }
  })

// ── unpinFeedPost ─────────────────────────────────────────────────────

const unpinFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
})

export const unpinFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => unpinFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'feed.moderate')

    await db
      .update(nods)
      .set({ pinnedUntil: null })
      .where(
        and(eq(nods.id, data.postId), eq(nods.workspaceId, workspace.id)),
      )

    return { success: true }
  })

// ── deleteFeedPost ────────────────────────────────────────────────────

const deleteFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
})

export const deleteFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, effectiveRole } =
      await requireWorkspaceMember(data.slug)

    const [post] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.postId),
          eq(nods.workspaceId, workspace.id),
          ...publishedNodConditions(),
        ),
      )
      .limit(1)

    if (!post) throw new Error('Post not found')

    const isOwner = post.senderId === session.user.id
    const isAdmin = hasMinRole(effectiveRole, 'workspace_admin')
    if (!isOwner && !isAdmin) throw new Error('Not authorized')

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set({ deletedAt: new Date() })
        .where(eq(nods.id, data.postId))

      const pointsTxRows = await tx
        .select({
          memberId: pointsTransactions.memberId,
          balanceType: pointsTransactions.balanceType,
          points: pointsTransactions.points,
        })
        .from(pointsTransactions)
        .where(eq(pointsTransactions.nodId, data.postId))

      for (const ptx of pointsTxRows) {
        await awardPoints({
          workspaceId: workspace.id,
          memberId: ptx.memberId,
          balanceType: ptx.balanceType as 'allowance' | 'redeemable',
          type: 'refund',
          points: -ptx.points,
          nodId: data.postId,
          tx,
        })
      }
    })

    return { success: true }
  })

// ── updateFeedPost ────────────────────────────────────────────────────

const updateFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  messageBody: z.string().min(1).max(5000).optional(),
  valueIds: z.array(z.uuid()).max(5).optional(),
})

export const updateFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceMember(data.slug)

    const [post] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        postType: nods.postType,
        publishedAt: nods.publishedAt,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.postId),
          eq(nods.workspaceId, workspace.id),
          ...publishedNodConditions(),
        ),
      )
      .limit(1)

    if (!post) throw new Error('Post not found')
    if (post.senderId !== session.user.id) throw new Error('Not authorized')
    if (post.postType !== 'peer_recognition')
      throw new Error('Only peer recognition posts can be edited')

    const editWindowMs = 15 * 60 * 1000
    const elapsed = Date.now() - new Date(post.publishedAt!).getTime()
    if (elapsed > editWindowMs)
      throw new Error('Edit window has expired (15 minutes)')

    const updates: Record<string, unknown> = { updatedAt: new Date() }

    if (data.messageBody) {
      const textContent = data.messageBody.replace(/<[^>]*>/g, '').trim()
      if (!textContent) throw new Error('Message is required')
      updates.messageBody = data.messageBody
      updates.hashtags = extractHashtags(textContent) || null
    }

    await db.transaction(async (tx) => {
      await tx.update(nods).set(updates).where(eq(nods.id, data.postId))

      if (data.valueIds) {
        await tx
          .delete(nodValueTags)
          .where(eq(nodValueTags.nodId, data.postId))

        if (data.valueIds.length > 0) {
          const validValues = await tx
            .select({ id: workspaceValues.id })
            .from(workspaceValues)
            .where(
              and(
                inArray(workspaceValues.id, data.valueIds),
                eq(workspaceValues.workspaceId, workspace.id),
              ),
            )
          const validIds = new Set(validValues.map((v) => v.id))
          const filtered = data.valueIds.filter((vid) => validIds.has(vid))
          if (filtered.length > 0) {
            await tx.insert(nodValueTags).values(
              filtered.map((vid) => ({
                nodId: data.postId,
                workspaceValueId: vid,
              })),
            )
          }
        }
      }
    })

    return { success: true }
  })

// ── reportFeedPost ────────────────────────────────────────────────────

const reportFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  reason: z.enum(['inappropriate', 'harassment', 'spam', 'other']),
  details: z.string().max(500).optional(),
})

export const reportFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => reportFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceMember(data.slug)

    const [post] = await db
      .select({ id: nods.id })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.postId),
          eq(nods.workspaceId, workspace.id),
          ...publishedNodConditions(),
        ),
      )
      .limit(1)

    if (!post) throw new Error('Post not found')

    const existing = await db
      .select({ id: flagReports.id })
      .from(flagReports)
      .where(
        and(
          eq(flagReports.nodId, data.postId),
          eq(flagReports.reportedByUserId, session.user.id),
        ),
      )
      .limit(1)

    if (existing.length > 0) throw new Error('You have already reported this post')

    await db.insert(flagReports).values({
      nodId: data.postId,
      reportedByUserId: session.user.id,
      reason: data.reason,
      description: data.details ?? null,
    })

    return { success: true }
  })

// ── getTrendingValues ──────────────────────────────────────────────────

const getTrendingValuesSchema = z.object({
  slug: z.string(),
  limit: z.number().int().min(1).max(10).optional(),
})

export const getTrendingValues = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getTrendingValuesSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)
    const max = data.limit ?? 5

    const rows = await db
      .select({
        id: workspaceValues.id,
        name: workspaceValues.name,
        emoji: workspaceValues.emoji,
        color: workspaceValues.color,
        mentions: count(nodValueTags.id),
      })
      .from(nodValueTags)
      .innerJoin(workspaceValues, eq(workspaceValues.id, nodValueTags.workspaceValueId))
      .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          ...publishedNodConditions(),
          gt(nods.publishedAt, sql`now() - interval '30 days'`),
        ),
      )
      .groupBy(workspaceValues.id, workspaceValues.name, workspaceValues.emoji, workspaceValues.color)
      .orderBy(desc(count(nodValueTags.id)))
      .limit(max)

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      emoji: r.emoji,
      color: r.color,
      mentions: Number(r.mentions),
    }))
  })

// ── getFeedStats ──────────────────────────────────────────────────────

const getFeedStatsSchema = z.object({
  slug: z.string(),
})

export const getFeedStats = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getFeedStatsSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } =
      await requireWorkspaceMember(data.slug)

    const thirtyDaysAgo = sql`now() - interval '30 days'`

    const [sentResult] = await db
      .select({ total: count(nods.id) })
      .from(nods)
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          eq(nods.senderId, session.user.id),
          ...publishedNodConditions(),
          gt(nods.publishedAt, thirtyDaysAgo),
        ),
      )

    const [receivedResult] = await db
      .select({ total: count(nodRecipients.id) })
      .from(nodRecipients)
      .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          eq(nodRecipients.claimedByUserId, session.user.id),
          ...publishedNodConditions(),
          gt(nods.publishedAt, thirtyDaysAgo),
        ),
      )

    return {
      sentThisMonth: Number(sentResult?.total ?? 0),
      receivedThisMonth: Number(receivedResult?.total ?? 0),
      memberId: member.id,
    }
  })

// ── getFeedPost (single) ────────────────────────────────────────────────

const getFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
})

export const getFeedPost = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const {
      session,
      workspace: { id: workspaceId },
      member,
    } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: nods.id,
        slug: nods.slug,
        postType: nods.postType,
        messageBody: nods.messageBody,
        summary: nods.summary,
        mediaUrl: nods.mediaUrl,
        mediaType: nods.mediaType,
        mediaWidth: nods.mediaWidth,
        mediaHeight: nods.mediaHeight,
        hashtags: nods.hashtags,
        metadata: nods.metadata,
        pinnedUntil: nods.pinnedUntil,
        publishedAt: nods.publishedAt,
        senderId: nods.senderId,
        senderName: users.name,
        senderDisplayName: users.displayName,
        senderImage: users.image,
        senderJobTitle: workspaceMembers.jobTitle,
        senderDepartment: workspaceMembers.department,
        reactionCount: nods.reactionCount,
        commentCount: nods.commentCount,
        boostCount: nods.boostCount,
        boostPointsTotal: nods.boostPointsTotal,
        hiddenFromWall: nods.hiddenFromWall,
        pointsPerRecipient: nods.pointsPerRecipient,
        pointsDistributionMode: nods.pointsDistributionMode,
        senderRole: workspaceMembers.role,
      })
      .from(nods)
      .leftJoin(users, eq(users.id, nods.senderId))
      .leftJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.userId, nods.senderId),
          eq(workspaceMembers.workspaceId, nods.workspaceId),
        ),
      )
      .where(
        and(
          eq(nods.id, data.postId),
          eq(nods.workspaceId, workspaceId),
          ...publishedNodConditions(),
        ),
      )
      .limit(1)

    const row = rows[0]
    if (!row) throw new Error('Post not found')

    const [singleVt, singleRp, singleUr, singleUb, singlePo] =
      await Promise.all([
        loadValueTags([row.id]),
        loadRecipients([row.id]),
        loadUserReactions([row.id], session.user.id),
        loadUserBoosts([row.id], member.id),
        loadMilestonePileOnData([row], session.user.id, member.id),
      ])
    const valueTagsMap = singleVt
    const recipientsMap = singleRp
    const userReactionsMap = singleUr
    const userBoostSet = singleUb
    const pileOnMap = singlePo.pileOnMap
    if (singlePo.hiddenNodIds.has(row.id)) {
      throw new Error('Post not found')
    }

    return {
      id: row.id,
      slug: row.slug,
      postType: row.postType,
      messageBody: row.messageBody,
      messagePreview: row.messageBody.replace(/<[^>]*>/g, '').slice(0, 280),
      summary: row.summary,
      mediaUrl: row.mediaUrl,
      mediaType: row.mediaType,
      mediaWidth: row.mediaWidth ?? null,
      mediaHeight: row.mediaHeight ?? null,
      hashtags: row.hashtags ?? [],
      metadata: row.metadata ?? {},
      pinnedUntil: row.pinnedUntil?.toISOString() ?? null,
      publishedAt: row.publishedAt!.toISOString(),
      sender: {
        id: row.senderId!,
        name: row.senderDisplayName || row.senderName || 'Unknown',
        avatarUrl: row.senderImage,
        jobTitle: row.senderJobTitle,
        department: row.senderDepartment,
      },
      recipients: recipientsMap.get(row.id) ?? [],
      values: valueTagsMap.get(row.id) ?? [],
      reactionCount: row.reactionCount ?? 0,
      commentCount: row.commentCount ?? 0,
      boostCount: row.boostCount ?? 0,
      boostPointsTotal: row.boostPointsTotal ?? 0,
      userReactions: userReactionsMap.get(row.id) ?? [],
      userHasBoosted: userBoostSet.has(row.id),
      pointsAwarded: row.pointsPerRecipient ?? null,
      pointsDistributionMode: row.pointsDistributionMode ?? null,
      senderRole: row.senderRole ?? null,
      hiddenFromWall: row.hiddenFromWall ?? false,
      pileOn: pileOnMap.get(row.id) ?? null,
    }
  })

// ── hideFeedPost ─────────────────────────────────────────────────────────

const hideFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
  reason: z.string().max(500).optional(),
})

export const hideFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => hideFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requirePermission(data.slug, 'feed.moderate')

    const [nod] = await db
      .select({ id: nods.id, workspaceId: nods.workspaceId, customization: nods.customization })
      .from(nods)
      .where(and(eq(nods.id, data.postId), eq(nods.workspaceId, workspace.id)))
      .limit(1)

    if (!nod) throw new Error('Post not found')

    const existing = (nod.customization ?? {}) as Record<string, unknown>
    const moderation = ((existing.moderation as Record<string, unknown>) ?? { actions: [] })
    const actions = (Array.isArray(moderation.actions) ? moderation.actions : [])

    actions.push({
      action: 'hidden',
      reason: data.reason ?? null,
      by: member.id,
      at: new Date().toISOString(),
    })

    await db.update(nods).set({
      hiddenFromWall: true,
      customization: { ...existing, moderation: { ...moderation, actions } },
    }).where(eq(nods.id, data.postId))

    return { success: true }
  })

// ── unhideFeedPost ───────────────────────────────────────────────────────

const unhideFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.uuid(),
})

export const unhideFeedPost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => unhideFeedPostSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requirePermission(data.slug, 'feed.moderate')

    const [nod] = await db
      .select({ id: nods.id, workspaceId: nods.workspaceId, customization: nods.customization })
      .from(nods)
      .where(and(eq(nods.id, data.postId), eq(nods.workspaceId, workspace.id)))
      .limit(1)

    if (!nod) throw new Error('Post not found')

    const existing = (nod.customization ?? {}) as Record<string, unknown>
    const moderation = ((existing.moderation as Record<string, unknown>) ?? { actions: [] })
    const actions = (Array.isArray(moderation.actions) ? moderation.actions : [])

    actions.push({
      action: 'unhidden',
      by: member.id,
      at: new Date().toISOString(),
    })

    await db.update(nods).set({
      hiddenFromWall: false,
      customization: { ...existing, moderation: { ...moderation, actions } },
    }).where(eq(nods.id, data.postId))

    return { success: true }
  })

// ── Internal helpers ─────────────────────────────────────────────────────

async function queryFeedRows(
  conditions: ReturnType<typeof and>[],
  orderBy: SQL,
  limit: number,
) {
  return db
    .select({
      id: nods.id,
      slug: nods.slug,
      postType: nods.postType,
      messageBody: nods.messageBody,
      summary: nods.summary,
      mediaUrl: nods.mediaUrl,
      mediaType: nods.mediaType,
      mediaWidth: nods.mediaWidth,
      mediaHeight: nods.mediaHeight,
      hashtags: nods.hashtags,
      metadata: nods.metadata,
      pinnedUntil: nods.pinnedUntil,
      publishedAt: nods.publishedAt,
      senderId: nods.senderId,
      senderName: users.name,
      senderDisplayName: users.displayName,
      senderImage: users.image,
      senderJobTitle: workspaceMembers.jobTitle,
      senderDepartment: workspaceMembers.department,
      reactionCount: nods.reactionCount,
      commentCount: nods.commentCount,
      boostCount: nods.boostCount,
      boostPointsTotal: nods.boostPointsTotal,
      hiddenFromWall: nods.hiddenFromWall,
      pointsPerRecipient: nods.pointsPerRecipient,
      pointsDistributionMode: nods.pointsDistributionMode,
      senderRole: workspaceMembers.role,
    })
    .from(nods)
    .leftJoin(users, eq(users.id, nods.senderId))
    .leftJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.userId, nods.senderId),
        eq(workspaceMembers.workspaceId, nods.workspaceId),
      ),
    )
    .where(and(...conditions))
    .orderBy(orderBy)
    .limit(limit)
}

async function loadValueTags(nodIds: string[]) {
  const rows = await db
    .select({
      nodId: nodValueTags.nodId,
      id: workspaceValues.id,
      name: workspaceValues.name,
      emoji: workspaceValues.emoji,
      color: workspaceValues.color,
    })
    .from(nodValueTags)
    .innerJoin(workspaceValues, eq(workspaceValues.id, nodValueTags.workspaceValueId))
    .where(inArray(nodValueTags.nodId, nodIds))

  const map = new Map<string, { id: string; name: string; emoji: string | null; color: string | null }[]>()
  for (const r of rows) {
    const arr = map.get(r.nodId) ?? []
    arr.push({ id: r.id, name: r.name, emoji: r.emoji, color: r.color })
    map.set(r.nodId, arr)
  }
  return map
}

async function loadRecipients(nodIds: string[]) {
  const rows = await db
    .select({
      nodId: nodRecipients.nodId,
      id: nodRecipients.id,
      name: nodRecipients.recipientName,
      avatarUrl: users.image,
      memberId: workspaceMembers.id,
    })
    .from(nodRecipients)
    .leftJoin(users, eq(users.id, nodRecipients.claimedByUserId))
    .leftJoin(workspaceMembers, eq(workspaceMembers.userId, nodRecipients.claimedByUserId))
    .where(inArray(nodRecipients.nodId, nodIds))

  const map = new Map<string, { id: string; name: string; avatarUrl: string | null; memberId: string | null }[]>()
  for (const r of rows) {
    if (!r.nodId) continue
    const arr = map.get(r.nodId) ?? []
    arr.push({
      id: r.id,
      name: r.name,
      avatarUrl: r.avatarUrl,
      memberId: r.memberId,
    })
    map.set(r.nodId, arr)
  }
  return map
}

async function loadUserReactions(nodIds: string[], userId: string) {
  const rows = await db
    .select({
      nodId: nodReactions.nodId,
      emoji: nodReactions.emoji,
    })
    .from(nodReactions)
    .where(
      and(inArray(nodReactions.nodId, nodIds), eq(nodReactions.userId, userId)),
    )

  const map = new Map<string, string[]>()
  for (const r of rows) {
    const arr = map.get(r.nodId) ?? []
    arr.push(r.emoji)
    map.set(r.nodId, arr)
  }
  return map
}

async function loadUserBoosts(nodIds: string[], memberId: string) {
  const rows = await db
    .select({ nodId: recognitionVotes.nodId })
    .from(recognitionVotes)
    .where(
      and(
        inArray(recognitionVotes.nodId, nodIds),
        eq(recognitionVotes.voterMemberId, memberId),
      ),
    )

  return new Set(rows.map((r) => r.nodId))
}

type PileOnReactionSummary = { emoji: string; count: number; userReacted: boolean }

type PileOnData = {
  milestoneEventId: string
  pileOnOpensAt: string | null
  pileOnClosesAt: string | null
  celebrantUserId: string | null
  currentUserMessageId: string | null
  cardUrl: string | null
  celebrationFormat: string | null
  cardTheme: string | null
  messages: Array<{
    id: string
    authorName: string
    authorAvatarUrl: string | null
    messageBody: string
    gifUrl: string | null
    audioUrl: string | null
    audioDuration: number | null
    emojiStamp: string | null
    reactions: PileOnReactionSummary[]
  }>
}

async function loadMilestonePileOnData(
  rows: Array<{ id: string; postType: string | null; metadata: unknown }>,
  currentUserId: string,
  currentMemberId: string,
) {
  const milestoneNods = rows.filter((r) => r.postType === 'milestone')
  if (milestoneNods.length === 0) return { pileOnMap: new Map<string, PileOnData>(), hiddenNodIds: new Set<string>() }

  const eventIds: string[] = []
  const nodToEventId = new Map<string, string>()
  for (const n of milestoneNods) {
    const meta = n.metadata as Record<string, unknown> | null
    const eid = meta?.milestoneEventId as string | undefined
    if (eid) {
      eventIds.push(eid)
      nodToEventId.set(n.id, eid)
    }
  }

  if (eventIds.length === 0) return { pileOnMap: new Map<string, PileOnData>(), hiddenNodIds: new Set<string>() }

  const [events, messages, reactionRows] = await Promise.all([
    db
      .select({
        id: milestoneEvents.id,
        pileOnOpensAt: milestoneEvents.pileOnOpensAt,
        pileOnClosesAt: milestoneEvents.pileOnClosesAt,
        celebrantUserId: workspaceMembers.userId,
        scope: milestoneEvents.scope,
        cardUrl: milestoneEvents.cardUrl,
        celebrantMemberId: milestoneEvents.memberId,
        celebrantDepartmentId: workspaceMembers.departmentId,
        eventCelebrationFormat: milestoneEvents.celebrationFormat,
        eventCardTheme: milestoneEvents.cardTheme,
        configCelebrationFormat: workspaceMilestoneConfigs.celebrationFormat,
        configCardTheme: workspaceMilestoneConfigs.cardTheme,
      })
      .from(milestoneEvents)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneEvents.memberId))
      .leftJoin(
        workspaceMilestoneConfigs,
        and(
          eq(workspaceMilestoneConfigs.workspaceId, milestoneEvents.workspaceId),
          eq(workspaceMilestoneConfigs.milestoneType, milestoneEvents.type),
        ),
      )
      .where(inArray(milestoneEvents.id, eventIds)),
    db
      .select({
        id: milestoneMessages.id,
        milestoneEventId: milestoneMessages.milestoneEventId,
        messageBody: milestoneMessages.messageBody,
        gifUrl: milestoneMessages.gifUrl,
        audioUrl: milestoneMessages.audioUrl,
        audioDuration: milestoneMessages.audioDuration,
        emojiStamp: milestoneMessages.emojiStamp,
        authorMemberId: milestoneMessages.authorMemberId,
        authorName: users.name,
        authorDisplayName: users.displayName,
        authorImage: users.image,
        authorUserId: workspaceMembers.userId,
      })
      .from(milestoneMessages)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneMessages.authorMemberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(inArray(milestoneMessages.milestoneEventId, eventIds))
      .orderBy(milestoneMessages.displayOrder, milestoneMessages.createdAt),
    db
      .select({
        messageId: milestoneMessageReactions.messageId,
        emoji: milestoneMessageReactions.emoji,
        memberId: milestoneMessageReactions.memberId,
      })
      .from(milestoneMessageReactions)
      .innerJoin(milestoneMessages, eq(milestoneMessages.id, milestoneMessageReactions.messageId))
      .where(inArray(milestoneMessages.milestoneEventId, eventIds)),
  ])

  const scopedEvents = events.filter((e) => e.scope === 'company')
  const deptScopedEvents = events.filter((e) => e.scope === 'department')
  const teamScopedEvents = events.filter((e) => e.scope === 'team')

  let viewerDeptId: string | null = null
  let viewerTeamIds: string[] = []

  if (deptScopedEvents.length > 0 || teamScopedEvents.length > 0) {
    const [memberInfo, teamMemberships] = await Promise.all([
      db
        .select({ departmentId: workspaceMembers.departmentId })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.id, currentMemberId))
        .limit(1),
      teamScopedEvents.length > 0
        ? db
            .select({ teamId: orgTeamMembers.teamId })
            .from(orgTeamMembers)
            .where(eq(orgTeamMembers.memberId, currentMemberId))
        : Promise.resolve([]),
    ])
    viewerDeptId = memberInfo[0]?.departmentId ?? null
    viewerTeamIds = teamMemberships.map((t) => t.teamId)
  }

  const visibleEventIds = new Set<string>()
  for (const e of scopedEvents) visibleEventIds.add(e.id)
  for (const e of deptScopedEvents) {
    if (viewerDeptId && e.celebrantDepartmentId === viewerDeptId) {
      visibleEventIds.add(e.id)
    }
  }
  if (teamScopedEvents.length > 0) {
    const viewerTeamSet = new Set(viewerTeamIds)
    const celebrantMemberIds = teamScopedEvents.map((e) => e.celebrantMemberId)
    const celebrantTeams = await db
      .select({
        memberId: orgTeamMembers.memberId,
        teamId: orgTeamMembers.teamId,
      })
      .from(orgTeamMembers)
      .where(inArray(orgTeamMembers.memberId, celebrantMemberIds))
    const celebrantTeamsByMember = new Map<string, string[]>()
    for (const ct of celebrantTeams) {
      const arr = celebrantTeamsByMember.get(ct.memberId) ?? []
      arr.push(ct.teamId)
      celebrantTeamsByMember.set(ct.memberId, arr)
    }
    for (const e of teamScopedEvents) {
      const cTeams = celebrantTeamsByMember.get(e.celebrantMemberId) ?? []
      if (cTeams.some((tid) => viewerTeamSet.has(tid))) {
        visibleEventIds.add(e.id)
      }
    }
  }

  const eventMap = new Map(events.filter((e) => visibleEventIds.has(e.id)).map((e) => [e.id, e]))
  const msgsByEvent = new Map<string, typeof messages>()
  for (const m of messages) {
    const arr = msgsByEvent.get(m.milestoneEventId) ?? []
    arr.push(m)
    msgsByEvent.set(m.milestoneEventId, arr)
  }

  const reactionsByMsg = new Map<string, PileOnReactionSummary[]>()
  for (const r of reactionRows) {
    if (!reactionsByMsg.has(r.messageId)) reactionsByMsg.set(r.messageId, [])
  }
  const rawByMsg = new Map<string, Array<{ emoji: string; memberId: string }>>()
  for (const r of reactionRows) {
    const arr = rawByMsg.get(r.messageId) ?? []
    arr.push({ emoji: r.emoji, memberId: r.memberId })
    rawByMsg.set(r.messageId, arr)
  }
  for (const [msgId, raws] of rawByMsg) {
    const emojiMap = new Map<string, { count: number; userReacted: boolean }>()
    for (const r of raws) {
      const entry = emojiMap.get(r.emoji) ?? { count: 0, userReacted: false }
      entry.count++
      if (r.memberId === currentMemberId) entry.userReacted = true
      emojiMap.set(r.emoji, entry)
    }
    reactionsByMsg.set(
      msgId,
      Array.from(emojiMap.entries()).map(([emoji, d]) => ({ emoji, ...d })),
    )
  }

  const hiddenNodIds = new Set<string>()
  const result = new Map<string, PileOnData>()
  for (const [nodId, eventId] of nodToEventId) {
    if (!visibleEventIds.has(eventId)) {
      hiddenNodIds.add(nodId)
      continue
    }
    const event = eventMap.get(eventId)
    if (!event) continue

    const eventMsgs = msgsByEvent.get(eventId) ?? []
    const currentUserMsg = eventMsgs.find((m) => m.authorUserId === currentUserId)

    result.set(nodId, {
      milestoneEventId: eventId,
      pileOnOpensAt: event.pileOnOpensAt?.toISOString() ?? null,
      pileOnClosesAt: event.pileOnClosesAt?.toISOString() ?? null,
      celebrantUserId: event.celebrantUserId,
      currentUserMessageId: currentUserMsg?.id ?? null,
      cardUrl: event.cardUrl ?? null,
      celebrationFormat: event.eventCelebrationFormat ?? event.configCelebrationFormat ?? null,
      cardTheme: event.eventCardTheme ?? event.configCardTheme ?? null,
      messages: eventMsgs.map((m) => ({
        id: m.id,
        authorName: m.authorDisplayName || m.authorName || 'Unknown',
        authorAvatarUrl: m.authorImage,
        messageBody: m.messageBody,
        gifUrl: m.gifUrl,
        audioUrl: m.audioUrl,
        audioDuration: m.audioDuration,
        emojiStamp: m.emojiStamp ?? null,
        reactions: reactionsByMsg.get(m.id) ?? [],
      })),
    })
  }
  return { pileOnMap: result, hiddenNodIds }
}
