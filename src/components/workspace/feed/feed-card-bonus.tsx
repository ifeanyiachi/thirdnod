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
        <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-eyebrow uppercase text-warning-strong">
          <Zap className="size-3 fill-current" />
          Bonus
        </span>
        {post.senderRole && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">
            {post.senderRole === 'workspace_admin' ? 'Admin' : 'Manager'}
          </span>
        )}
      </div>

      {/* Message body */}
      {post.messagePreview && (
        <p className="text-body leading-relaxed text-foreground/90">
          {post.messagePreview}
        </p>
      )}

      {/* Recipient */}
      {recipient && (
        <div className="mt-3 flex items-center gap-2.5">
          <Avatar src={recipient.avatarUrl} name={recipient.name} size="md" />
          <div className="min-w-0">
            <p className="text-body font-semibold text-foreground">
              {recipient.name}
            </p>
            <p className="text-caption text-muted-foreground">Received a bonus</p>
          </div>
        </div>
      )}

      {/* Points callout */}
      {showAmount && post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-warning-soft px-3 py-1.5 text-caption font-medium text-warning-strong">
          <Coins className="size-3.5" />
          {post.pointsAwarded} pts
        </div>
      )}
    </>
  )
}
