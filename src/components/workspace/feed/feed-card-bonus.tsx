import { Zap, Coins } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import type { FeedPost } from './feed-card'

export function FeedCardBonus({
  post,
}: {
  post: FeedPost
  workspaceSlug?: string
}) {
  const recipient = post.recipients[0]
  const meta = post.metadata as { showAmountInFeed?: boolean } | null
  const showAmount = meta?.showAmountInFeed !== false

  return (
    <>
      {/* Bonus badge */}
      <div className="mb-3 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-amber-700">
          <Zap className="size-3 fill-current" />
          Bonus
        </span>
        {post.senderRole && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {post.senderRole === 'workspace_admin' ? 'Admin' : 'Manager'}
          </span>
        )}
      </div>

      {/* Message body */}
      {post.messagePreview && (
        <p className="text-sm leading-relaxed text-foreground/90">
          {post.messagePreview}
        </p>
      )}

      {/* Recipient */}
      {recipient && (
        <div className="mt-3 flex items-center gap-2.5">
          <Avatar src={recipient.avatarUrl} name={recipient.name} size="md" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">
              {recipient.name}
            </p>
            <p className="text-xs text-muted-foreground">Received a bonus</p>
          </div>
        </div>
      )}

      {/* Points callout */}
      {showAmount && post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
          <Coins className="size-3.5" />
          {post.pointsAwarded} pts
        </div>
      )}
    </>
  )
}
