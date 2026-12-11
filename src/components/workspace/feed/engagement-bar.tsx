import { useState, useCallback } from 'react'
import { Heart, MessageCircle, Rocket, Link2, Check } from 'lucide-react'
import { toggleFeedReaction } from '@/lib/workspace-feed.functions'
import { ReactionPicker } from './reaction-picker'
import { BoostPopover } from './boost-popover'
import { cn } from '@/lib/utils'

export function EngagementBar({
  slug,
  postId,
  reactionCount,
  commentCount,
  boostCount,
  boostPointsTotal,
  userReactions,
  userHasBoosted,
  commentsOpen,
  onToggleComments,
  onEngagementChange,
  className,
}: {
  slug: string
  postId: string
  reactionCount: number
  commentCount: number
  boostCount: number
  boostPointsTotal: number
  userReactions: string[]
  userHasBoosted: boolean
  commentsOpen: boolean
  onToggleComments: () => void
  onEngagementChange: (updates: {
    reactionCount?: number
    commentCount?: number
    boostCount?: number
    boostPointsTotal?: number
    userReactions?: string[]
    userHasBoosted?: boolean
  }) => void
  className?: string
}) {
  const [showReactionPicker, setShowReactionPicker] = useState(false)
  const [showBoostPopover, setShowBoostPopover] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleToggleReaction = useCallback(
    async (emoji: string) => {
      const wasReacted = userReactions.includes(emoji)

      onEngagementChange({
        reactionCount: wasReacted ? reactionCount - 1 : reactionCount + 1,
        userReactions: wasReacted
          ? userReactions.filter((e) => e !== emoji)
          : [...userReactions, emoji],
      })

      try {
        await toggleFeedReaction({ data: { slug, postId, emoji } })
      } catch {
        onEngagementChange({
          reactionCount,
          userReactions,
        })
      }
    },
    [slug, postId, userReactions, reactionCount, onEngagementChange],
  )

  const handleQuickReact = useCallback(() => {
    const defaultEmoji = '❤️'
    handleToggleReaction(defaultEmoji)
  }, [handleToggleReaction])

  const handleBoosted = useCallback(
    (points: number) => {
      onEngagementChange({
        boostCount: boostCount + 1,
        boostPointsTotal: boostPointsTotal + points,
        userHasBoosted: true,
      })
    },
    [boostCount, boostPointsTotal, onEngagementChange],
  )

  const handleUnboosted = useCallback(() => {
    onEngagementChange({
      boostCount: Math.max(boostCount - 1, 0),
      boostPointsTotal: 0,
      userHasBoosted: false,
    })
  }, [boostCount, onEngagementChange])

  const handleShare = useCallback(() => {
    const url = `${window.location.origin}/workspace/${slug}/feed/${postId}`
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }, [slug, postId])

  return (
    <div
      className={cn(
        'flex items-center gap-1 text-caption text-muted-foreground',
        className,
      )}
    >
      {/* Reactions */}
      <div className="relative">
        <button
          type="button"
          onClick={handleQuickReact}
          onContextMenu={(e) => {
            e.preventDefault()
            setShowReactionPicker(true)
          }}
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60',
            userReactions.length > 0 && 'text-brand',
          )}
        >
          <Heart
            className={cn(
              'size-3.5',
              userReactions.length > 0 && 'fill-brand',
            )}
          />
          {reactionCount > 0 && (
            <span className="tabular-nums">{reactionCount}</span>
          )}
        </button>

        {/* Emoji chips for user's reactions */}
        {userReactions.length > 0 && (
          <span className="ml-0.5 inline-flex gap-0.5">
            {userReactions.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleToggleReaction(emoji)}
                className="rounded-sm text-micro transition-transform hover:scale-110"
              >
                {emoji}
              </button>
            ))}
          </span>
        )}

        {/* "+" to open full picker */}
        <button
          type="button"
          onClick={() => setShowReactionPicker(!showReactionPicker)}
          className="inline-flex items-center rounded-md px-1 py-1.5 text-micro transition-colors hover:bg-muted/60"
        >
          +
        </button>

        {showReactionPicker && (
          <ReactionPicker
            userReactions={userReactions}
            onToggle={(emoji) => {
              handleToggleReaction(emoji)
              setShowReactionPicker(false)
            }}
            onClose={() => setShowReactionPicker(false)}
          />
        )}
      </div>

      {/* Comments */}
      <button
        type="button"
        onClick={onToggleComments}
        className={cn(
          'inline-flex items-center gap-1 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60',
          commentsOpen && 'text-brand',
        )}
      >
        <MessageCircle
          className={cn('size-3.5', commentsOpen && 'fill-brand')}
        />
        {commentCount > 0 && (
          <span className="tabular-nums">{commentCount}</span>
        )}
      </button>

      {/* Boost */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowBoostPopover(!showBoostPopover)}
          className={cn(
            'inline-flex items-center gap-1 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60',
            userHasBoosted && 'text-brand',
          )}
        >
          <Rocket
            className={cn('size-3.5', userHasBoosted && 'fill-brand')}
          />
          {boostCount > 0 && (
            <span className="tabular-nums">
              {boostCount}
              {boostPointsTotal > 0 && ` (${boostPointsTotal} pts)`}
            </span>
          )}
        </button>

        {showBoostPopover && (
          <BoostPopover
            slug={slug}
            postId={postId}
            userHasBoosted={userHasBoosted}
            onBoosted={handleBoosted}
            onUnboosted={handleUnboosted}
            onClose={() => setShowBoostPopover(false)}
          />
        )}
      </div>

      {/* Share */}
      <button
        type="button"
        onClick={handleShare}
        className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/60"
      >
        {copied ? (
          <>
            <Check className="size-3.5 text-success-strong" />
            <span className="text-success-strong">Copied</span>
          </>
        ) : (
          <Link2 className="size-3.5" />
        )}
      </button>
    </div>
  )
}
