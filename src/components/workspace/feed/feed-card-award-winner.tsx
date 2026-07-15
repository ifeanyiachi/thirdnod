import { Trophy, Coins } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import type { FeedPost } from './feed-card'

export function FeedCardAwardWinner({
  post,
}: {
  post: FeedPost
  workspaceSlug?: string
}) {
  const meta = post.metadata as {
    programName?: string
    programEmoji?: string
    reason?: string
  } | null

  const winner = post.recipients[0]
  const emoji = meta?.programEmoji ?? '🏆'
  const programName = meta?.programName ?? 'Award'

  return (
    <>
      <div className="mb-3 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-amber-700">
          <Trophy className="size-3 fill-current" />
          Award Winner
        </span>
      </div>

      <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-amber-50 to-orange-50 p-4">
        <div className="flex items-center gap-3">
          <span className="text-3xl">{emoji}</span>
          <div className="min-w-0">
            <p className="text-lg font-bold text-foreground">{programName}</p>
            {winner && (
              <div className="mt-1 flex items-center gap-2">
                <Avatar src={winner.avatarUrl} name={winner.name} size="sm" />
                <span className="text-sm font-semibold text-foreground">
                  {winner.name}
                </span>
              </div>
            )}
          </div>
        </div>

        {meta?.reason && (
          <p className="mt-3 text-sm leading-relaxed text-foreground/80">
            &ldquo;{meta.reason.split('\n---\n')[0]}&rdquo;
          </p>
        )}
      </div>

      {post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
          <Coins className="size-3.5" />
          {post.pointsAwarded} pts awarded
        </div>
      )}
    </>
  )
}
