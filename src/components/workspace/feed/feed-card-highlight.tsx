import { Link } from '@tanstack/react-router'
import { Star, Coins, Users } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import type { FeedPost } from './feed-card'

export function FeedCardHighlight({
  post,
  workspaceSlug,
}: {
  post: FeedPost
  workspaceSlug?: string
}) {
  const recipientCount = post.recipients.length

  return (
    <>
      {/* Highlight badge */}
      <div className="mb-3 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2.5 py-1 text-eyebrow uppercase text-brand-strong">
          <Star className="size-3 fill-current" />
          Highlight
        </span>
        {post.senderRole && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">
            {post.senderRole === 'workspace_admin' ? 'Admin' : 'Manager'}
          </span>
        )}
      </div>

      {/* Hero image */}
      {post.mediaUrl && (
        <div className="-mx-4 mb-3 overflow-hidden sm:-mx-5">
          <img
            src={post.mediaUrl}
            alt={post.summary ? `Highlight: ${post.summary}` : 'Highlight hero image'}
            className="aspect-video w-full object-cover"
            loading="lazy"
          />
        </div>
      )}

      {/* Message body */}
      <div className="text-body leading-relaxed text-foreground/90">
        {post.messagePreview.length <
        post.messageBody.replace(/<[^>]*>/g, '').length ? (
          <>
            <span>{post.messagePreview}</span>
            {workspaceSlug ? (
              <Link
                to="/workspace/$slug/highlights/$highlightId"
                params={{ slug: workspaceSlug, highlightId: post.id }}
                className="text-caption font-medium text-brand-strong hover:underline focus:outline-none focus:ring-1 focus:ring-brand focus:ring-offset-1 rounded"
              >
                {' '}
                Read more
              </Link>
            ) : (
              <span className="cursor-pointer text-caption font-medium text-brand-strong">
                {' '}
                Read more
              </span>
            )}
          </>
        ) : (
          <span>{post.messagePreview}</span>
        )}
      </div>

      {/* Recipients */}
      {recipientCount > 0 && (
        <div className="mt-3">
          <div className="mb-1.5 flex items-center gap-1 text-caption font-medium text-muted-foreground">
            <Users className="size-3" />
            Recognizing
          </div>
          <div className="flex items-center gap-2 overflow-x-auto">
            {post.recipients.slice(0, 5).map((r) => (
              <div key={r.id} className="flex shrink-0 items-center gap-1.5">
                <Avatar src={r.avatarUrl} name={r.name} size="sm" />
                <span className="text-body font-medium text-foreground">
                  {r.name}
                </span>
              </div>
            ))}
            {recipientCount > 5 && (
              <span className="shrink-0 text-caption text-muted-foreground">
                +{recipientCount - 5} more
              </span>
            )}
          </div>
        </div>
      )}

      {/* Value tags */}
      {post.values.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {post.values.map((v) => (
            <Badge key={v.id} variant="brand" shape="pill">
              {v.emoji && <span>{v.emoji}</span>}
              {v.name}
            </Badge>
          ))}
        </div>
      )}

      {/* Points callout */}
      {post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-warning-soft px-3 py-1.5 text-caption font-medium text-warning-strong">
          <Coins className="size-3.5" />
          {post.pointsDistributionMode === 'split' && recipientCount > 1
            ? `${post.pointsAwarded} pts split among ${recipientCount}`
            : recipientCount > 1
              ? `${post.pointsAwarded} pts each`
              : `${post.pointsAwarded} pts`}
        </div>
      )}
    </>
  )
}
