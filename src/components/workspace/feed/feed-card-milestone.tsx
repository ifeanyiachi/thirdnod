import { useState } from 'react'
import { Cake, Trophy, Sparkles, Coins, MessageSquare } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import type { FeedPost } from './feed-card'

type MilestoneMetadata = {
  milestoneType?: string
  milestoneEventId?: string
  yearsOfService?: number
  customMilestoneIcon?: string
  customMilestoneColor?: string
  customMilestoneName?: string
  pileOnMessages?: Array<{
    id: string
    authorName: string
    authorAvatarUrl: string | null
    messageBody: string
    gifUrl: string | null
  }>
}

const MILESTONE_ICONS: Record<string, typeof Cake> = {
  birthday: Cake,
  work_anniversary: Trophy,
}

const MILESTONE_LABELS: Record<string, string> = {
  birthday: 'Birthday',
  work_anniversary: 'Work Anniversary',
}

const MILESTONE_COLORS: Record<string, { badge: string; border: string }> = {
  birthday: {
    badge: 'bg-pink-50 text-pink-700',
    border: 'border-l-pink-400',
  },
  work_anniversary: {
    badge: 'bg-blue-50 text-blue-700',
    border: 'border-l-blue-400',
  },
}

export function FeedCardMilestone({
  post,
}: {
  post: FeedPost
  workspaceSlug?: string
}) {
  const meta = (post.metadata ?? {}) as MilestoneMetadata
  const milestoneType = meta.milestoneType ?? 'birthday'
  const isCustom = !MILESTONE_LABELS[milestoneType]

  const Icon = isCustom ? Sparkles : (MILESTONE_ICONS[milestoneType] ?? Sparkles)
  const label = isCustom ? (meta.customMilestoneName ?? 'Milestone') : MILESTONE_LABELS[milestoneType]
  const colors = isCustom
    ? { badge: 'bg-purple-50 text-purple-700', border: 'border-l-purple-400' }
    : (MILESTONE_COLORS[milestoneType] ?? MILESTONE_COLORS.birthday)

  const pileOnMessages = meta.pileOnMessages ?? []
  const [showAllMessages, setShowAllMessages] = useState(false)
  const visibleMessages = showAllMessages ? pileOnMessages : pileOnMessages.slice(0, 3)

  return (
    <>
      {/* Milestone type badge */}
      <div className={`-mx-4 -mt-3 mb-3 border-l-4 px-4 pt-3 sm:-mx-5 sm:px-5 ${colors.border}`}>
        <div className="mb-2 flex items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-wide ${colors.badge}`}
            style={isCustom && meta.customMilestoneColor ? { backgroundColor: `${meta.customMilestoneColor}15`, color: meta.customMilestoneColor } : undefined}
          >
            {isCustom && meta.customMilestoneIcon ? (
              <span className="text-sm">{meta.customMilestoneIcon}</span>
            ) : (
              <Icon className="size-3 fill-current" />
            )}
            {label}
          </span>
          {milestoneType === 'work_anniversary' && meta.yearsOfService && (
            <Badge variant="secondary" shape="pill">
              {meta.yearsOfService} {meta.yearsOfService === 1 ? 'year' : 'years'}
            </Badge>
          )}
        </div>
      </div>

      {/* Message body */}
      <div className="text-sm leading-relaxed text-foreground/90">
        {post.messagePreview.length < post.messageBody.replace(/<[^>]*>/g, '').length ? (
          <>
            <span>{post.messagePreview}</span>
            <span className="cursor-pointer text-xs font-medium text-brand"> Read more</span>
          </>
        ) : (
          <span>{post.messagePreview}</span>
        )}
      </div>

      {/* Hero image */}
      {post.mediaUrl && (
        <div className="mt-3 overflow-hidden rounded-lg">
          <img
            src={post.mediaUrl}
            alt=""
            className="max-h-96 w-full object-contain"
            loading="lazy"
          />
        </div>
      )}

      {/* Pile-on messages (sealed card) */}
      {pileOnMessages.length > 0 && (
        <div className="mt-3 rounded-lg border border-border bg-muted/30 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <MessageSquare className="size-3" />
            {pileOnMessages.length} {pileOnMessages.length === 1 ? 'message' : 'messages'} from the team
          </div>
          <div className="space-y-2">
            {visibleMessages.map((msg) => (
              <div key={msg.id} className="flex gap-2">
                <Avatar src={msg.authorAvatarUrl} name={msg.authorName} size="xs" />
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-medium text-foreground">{msg.authorName}</span>
                  <p className="text-xs text-foreground/80">{msg.messageBody}</p>
                  {msg.gifUrl && (
                    <img src={msg.gifUrl} alt="" className="mt-1 max-h-24 rounded" loading="lazy" />
                  )}
                </div>
              </div>
            ))}
          </div>
          {pileOnMessages.length > 3 && !showAllMessages && (
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setShowAllMessages(true)
              }}
              className="mt-2 h-auto px-0 py-0.5 text-xs text-brand"
            >
              Show {pileOnMessages.length - 3} more messages
            </Button>
          )}
        </div>
      )}

      {/* Points callout */}
      {post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
          <Coins className="size-3.5" />
          {post.pointsAwarded} pts awarded
        </div>
      )}
    </>
  )
}
