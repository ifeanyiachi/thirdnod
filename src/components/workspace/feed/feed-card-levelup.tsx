import type { FeedPost } from './feed-card'

export function FeedCardLevelUp({
  post,
}: {
  post: FeedPost
  workspaceSlug: string
}) {
  const metadata = post.metadata as {
    level?: number
    levelName?: string
    levelEmoji?: string
  } | null

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 rounded-lg border border-contributor/30 bg-contributor-soft/50 p-3">
        <span className="text-title-lg font-normal">{metadata?.levelEmoji || '⬆️'}</span>
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold text-foreground">
            Leveled up to {metadata?.levelName || `Level ${metadata?.level || '?'}`}
          </p>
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
