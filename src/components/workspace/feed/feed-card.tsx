import { memo, useState, useCallback } from 'react'
import { Link, useRouter } from '@tanstack/react-router'
import { Pin } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { EngagementBar } from './engagement-bar'
import { CommentSection } from './comment-section'
import { CardMenu } from './card-menu'
import { ReportDialog } from './report-dialog'
import { EditPostDialog } from './edit-post-dialog'
import { FeedCardPeer } from './feed-card-peer'
import { FeedCardHighlight } from './feed-card-highlight'
import { FeedCardMilestone } from './feed-card-milestone'
import { FeedCardBadge } from './feed-card-badge'
import { FeedCardLevelUp } from './feed-card-levelup'
import { FeedCardAwardWinner } from './feed-card-award-winner'
import { FeedCardBonus } from './feed-card-bonus'
import { FeedCardSigning } from './feed-card-signing'
import { cn, formatShortDate } from '@/lib/utils'

export type FeedPost = {
  id: string
  slug: string | null
  postType: string | null
  messageBody: string
  messagePreview: string
  summary: string | null
  mediaUrl: string | null
  mediaType: string | null
  mediaWidth: number | null
  mediaHeight: number | null
  hashtags: string[]
  metadata: object
  pinnedUntil: string | null
  publishedAt: string
  sender: {
    id: string
    name: string
    avatarUrl: string | null
    jobTitle: string | null
    department: string | null
  }
  recipients: {
    id: string
    name: string
    avatarUrl: string | null
    memberId: string | null
  }[]
  values: {
    id: string
    name: string
    emoji: string | null
    color: string | null
  }[]
  reactionCount: number
  commentCount: number
  boostCount: number
  boostPointsTotal: number
  userReactions: string[]
  userHasBoosted: boolean
  pointsAwarded: number | null
  pointsDistributionMode: string | null
  senderRole: string | null
  hiddenFromWall: boolean
  pileOn: {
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
      reactions: Array<{ emoji: string; count: number; userReacted: boolean }>
    }>
  } | null
}

const POST_TYPE_VERB: Record<string, string> = {
  peer_recognition: 'recognized',
  highlight: 'highlighted',
  milestone: 'celebrates',
  nomination_winner: 'won an award for',
  badge_earned: 'earned a badge',
  level_up: 'leveled up',
  group_recognition: 'was recognized by the team',
  bonus: 'gave a bonus to',
  card_signing: 'created a card for',
}

export const FeedCard = memo(function FeedCard({
  post,
  slug,
  isPinned,
  currentUserId,
  isAdmin,
}: {
  post: FeedPost
  slug: string
  isPinned?: boolean
  currentUserId: string
  isAdmin: boolean
}) {
  const router = useRouter()
  const verb = (post.postType ? POST_TYPE_VERB[post.postType] : undefined) ?? 'recognized'
  const primaryRecipient = post.recipients[0]
  const extraRecipients = post.recipients.length - 1

  const isOwner = post.sender.id === currentUserId
  const editWindowMs = 15 * 60 * 1000
  const elapsed = Date.now() - new Date(post.publishedAt).getTime()
  const isEditable = isOwner && post.postType === 'peer_recognition' && elapsed < editWindowMs

  const [engagement, setEngagement] = useState({
    reactionCount: post.reactionCount,
    commentCount: post.commentCount,
    boostCount: post.boostCount,
    boostPointsTotal: post.boostPointsTotal,
    userReactions: post.userReactions,
    userHasBoosted: post.userHasBoosted,
  })

  const [commentsOpen, setCommentsOpen] = useState(false)
  const [showReport, setShowReport] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [pinState, setPinState] = useState(isPinned ?? false)
  const [deleted, setDeleted] = useState(false)
  const [messageBody, setMessageBody] = useState(post.messageBody)
  const [hidden, setHidden] = useState(post.hiddenFromWall ?? false)

  const handleHiddenChanged = useCallback((isHidden: boolean) => {
    setHidden(isHidden)
    if (isHidden) {
      router.invalidate()
    }
  }, [router])

  const handleEngagementChange = useCallback(
    (updates: Partial<typeof engagement>) => {
      setEngagement((prev) => ({ ...prev, ...updates }))
    },
    [],
  )

  const handleCommentCountChange = useCallback((delta: number) => {
    setEngagement((prev) => ({
      ...prev,
      commentCount: Math.max(prev.commentCount + delta, 0),
    }))
  }, [])

  const handleDeleted = useCallback(() => {
    setDeleted(true)
    router.invalidate()
  }, [router])

  const handlePinChanged = useCallback((pinnedUntil: string | null) => {
    setPinState(!!pinnedUntil)
  }, [])

  const handlePostUpdated = useCallback((newBody: string) => {
    setMessageBody(newBody)
  }, [])

  if (deleted) return null

  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-white shadow-sm transition-shadow hover:shadow-md',
        pinState && 'ring-1 ring-brand/20',
      )}
    >
      {/* Header */}
      <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <Avatar
          src={post.sender.avatarUrl}
          name={post.sender.name}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-body">
            <span className="font-semibold text-foreground">
              {post.sender.name}
            </span>
            <span className="text-muted-foreground">{verb}</span>
            {primaryRecipient && (
              <>
                <span className="font-semibold text-foreground">
                  {primaryRecipient.name}
                </span>
                {extraRecipients > 0 && (
                  <span className="text-muted-foreground">
                    +{extraRecipients} {extraRecipients === 1 ? 'other' : 'others'}
                  </span>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-2 text-caption text-muted-foreground">
            {post.sender.jobTitle && <span>{post.sender.jobTitle}</span>}
            {post.sender.jobTitle && post.sender.department && <span>·</span>}
            {post.sender.department && <span>{post.sender.department}</span>}
            <span>·</span>
            <time dateTime={post.publishedAt}>
              {formatTimeAgo(post.publishedAt)}
            </time>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {pinState && (
            <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-0.5 text-micro font-medium text-brand-strong">
              <Pin className="size-2.5" />
              Pinned
            </span>
          )}
          <CardMenu
            slug={slug}
            postId={post.id}
            isPinned={pinState}
            isOwner={isOwner}
            isAdmin={isAdmin}
            isEditable={isEditable}
            isHidden={hidden}
            onEdit={() => setShowEdit(true)}
            onReport={() => setShowReport(true)}
            onDeleted={handleDeleted}
            onPinChanged={handlePinChanged}
            onHiddenChanged={handleHiddenChanged}
          />
        </div>
      </div>

      {/* Report dialog */}
      {showReport && (
        <ReportDialog
          slug={slug}
          postId={post.id}
          onClose={() => setShowReport(false)}
        />
      )}

      {/* Edit dialog */}
      {showEdit && (
        <EditPostDialog
          slug={slug}
          postId={post.id}
          initialBody={messageBody}
          onClose={() => setShowEdit(false)}
          onUpdated={handlePostUpdated}
        />
      )}

      {/* Body */}
      <Link
        to="/workspace/$slug/feed/$postId"
        params={{ slug, postId: post.id }}
        className="block px-4 pb-3 pt-3 sm:px-5"
      >
        <FeedCardBody post={{ ...post, messageBody }} slug={slug} currentUserId={currentUserId} />
      </Link>

      {/* Engagement bar */}
      <div className="border-t border-border px-4 py-2 sm:px-5">
        <EngagementBar
          slug={slug}
          postId={post.id}
          reactionCount={engagement.reactionCount}
          commentCount={engagement.commentCount}
          boostCount={engagement.boostCount}
          boostPointsTotal={engagement.boostPointsTotal}
          userReactions={engagement.userReactions}
          userHasBoosted={engagement.userHasBoosted}
          commentsOpen={commentsOpen}
          onToggleComments={() => setCommentsOpen(!commentsOpen)}
          onEngagementChange={handleEngagementChange}
        />
      </div>

      {/* Comments section */}
      {commentsOpen && (
        <div className="border-t border-border px-4 py-3 sm:px-5">
          <CommentSection
            slug={slug}
            postId={post.id}
            commentCount={engagement.commentCount}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            onCountChange={handleCommentCountChange}
          />
        </div>
      )}
    </div>
  )
})

function FeedCardBody({ post, slug, currentUserId }: { post: FeedPost; slug: string; currentUserId: string }) {
  switch (post.postType) {
    case 'highlight':
      return <FeedCardHighlight post={post} workspaceSlug={slug} />
    case 'milestone':
      return <FeedCardMilestone post={post} workspaceSlug={slug} currentUserId={currentUserId} />
    case 'badge_earned':
      return <FeedCardBadge post={post} workspaceSlug={slug} />
    case 'level_up':
      return <FeedCardLevelUp post={post} workspaceSlug={slug} />
    case 'nomination_winner':
      return <FeedCardAwardWinner post={post} workspaceSlug={slug} />
    case 'bonus':
      return <FeedCardBonus post={post} workspaceSlug={slug} />
    case 'card_signing':
      return <FeedCardSigning post={post} workspaceSlug={slug} />
    case 'peer_recognition':
    default:
      return <FeedCardPeer post={post} workspaceSlug={slug} />
  }
}

function formatTimeAgo(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diffMs = now - then
  const diffMins = Math.floor(diffMs / 60_000)

  if (diffMins < 1) return 'just now'
  if (diffMins < 60) return `${diffMins}m`

  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}d`

  return formatShortDate(dateStr)
}
