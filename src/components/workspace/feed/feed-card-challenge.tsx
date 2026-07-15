import { Trophy, Coins, Target } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { FeedPost } from './feed-card'

type ChallengeMetadata = {
  challengeId?: string
  challengeName?: string
  challengeType?: string
  goalTarget?: number
  goalMetric?: string
  pointsAwarded?: number
}

const TYPE_LABELS: Record<string, string> = {
  individual: 'Individual',
  team: 'Team',
  habit: 'Habit',
}

export function FeedCardChallenge({
  post,
}: {
  post: FeedPost
  workspaceSlug?: string
}) {
  const meta = (post.metadata ?? {}) as ChallengeMetadata
  const challengeName = meta.challengeName ?? 'Challenge'
  const typeLabel = meta.challengeType ? TYPE_LABELS[meta.challengeType] : null

  return (
    <>
      <div className="mb-3 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-emerald-700">
          <Trophy className="size-3 fill-current" />
          Challenge Complete
        </span>
        {typeLabel && (
          <Badge variant="secondary" shape="pill">
            {typeLabel}
          </Badge>
        )}
      </div>

      <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-4">
        <div className="flex items-center gap-3">
          <span className="text-3xl">🏆</span>
          <div className="min-w-0">
            <p className="text-lg font-bold text-foreground">{challengeName}</p>
            {meta.goalTarget && (
              <div className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                <Target className="size-3.5" />
                <span>
                  Goal: {meta.goalTarget} {meta.goalMetric ?? 'units'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {post.messageBody && (
        <p className="mt-3 text-sm leading-relaxed text-foreground/90">
          {post.messagePreview.length < post.messageBody.replace(/<[^>]*>/g, '').length ? (
            <>
              <span>{post.messagePreview}</span>
              <span className="cursor-pointer text-xs font-medium text-brand"> Read more</span>
            </>
          ) : (
            <span>{post.messagePreview}</span>
          )}
        </p>
      )}

      {(post.pointsAwarded ?? meta.pointsAwarded ?? 0) > 0 && (
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
          <Coins className="size-3.5" />
          {post.pointsAwarded ?? meta.pointsAwarded} pts awarded
        </div>
      )}
    </>
  )
}
