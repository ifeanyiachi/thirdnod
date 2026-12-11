import type { FeedPost } from './feed-card'

export function FeedCardBadge({
  post,
}: {
  post: FeedPost
  workspaceSlug: string
}) {
  const metadata = post.metadata as { badgeName?: string; badgeEmoji?: string; note?: string } | null

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 rounded-lg border border-warning/30 bg-warning-soft/50 p-3">
        <span className="text-title-lg font-normal">{metadata?.badgeEmoji || '🏅'}</span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-foreground">
            {metadata?.badgeName || 'Badge Earned'}
          </p>
          {metadata?.note && (
            <p className="text-caption text-muted-foreground">{metadata.note}</p>
          )}
        </div>
      </div>
      {post.messageBody && (
        <p className="text-body leading-relaxed text-foreground/90">
          {post.messageBody}
        </p>
      )}
    </div>
  )
}
