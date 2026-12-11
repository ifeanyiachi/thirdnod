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
    programImageUrl?: string | null
    programThemeColor?: string | null
    reason?: string
  } | null

  const winner = post.recipients[0]
  const programName = meta?.programName ?? 'Award'
  const themeColor = meta?.programThemeColor ?? '#d97706'

  return (
    <>
      <div className="mb-3 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-1 text-eyebrow uppercase text-warning-strong">
          <Trophy className="size-3 fill-current" />
          Award Winner
        </span>
      </div>

      <div
        className="rounded-xl border p-4"
        style={{
          borderColor: `${themeColor}33`,
          background: `linear-gradient(135deg, ${themeColor}0D, ${themeColor}1A)`,
        }}
      >
        <div className="flex items-center gap-3">
          {meta?.programImageUrl ? (
            <img
              src={meta.programImageUrl}
              alt={programName}
              className="size-12 rounded-lg object-cover"
            />
          ) : (
            <span className="flex size-12 items-center justify-center rounded-lg bg-warning-soft text-title-lg font-normal">
              <Trophy className="size-6 text-warning-strong" />
            </span>
          )}
          <div className="min-w-0">
            <p className="text-title-sm font-bold text-foreground">{programName}</p>
            {winner && (
              <div className="mt-1 flex items-center gap-2">
                <Avatar src={winner.avatarUrl} name={winner.name} size="sm" />
                <span className="text-body font-semibold text-foreground">
                  {winner.name}
                </span>
              </div>
            )}
          </div>
        </div>

        {meta?.reason && (
          <p className="mt-3 text-body leading-relaxed text-foreground/80">
            &ldquo;{meta.reason.split('\n---\n')[0]}&rdquo;
          </p>
        )}
      </div>

      {post.pointsAwarded != null && post.pointsAwarded > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-warning-soft px-3 py-1.5 text-caption font-medium text-warning-strong">
          <Coins className="size-3.5" />
          {post.pointsAwarded} pts awarded
        </div>
      )}
    </>
  )
}
