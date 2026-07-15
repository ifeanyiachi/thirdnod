import { useState, useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { Target, Trophy, Flame, UsersRound } from 'lucide-react'
import { getMyChallenges } from '@/lib/workspace-challenges.functions'

type MyChallenge = Awaited<ReturnType<typeof getMyChallenges>>[number]

const TYPE_ICONS: Record<string, typeof Target> = {
  individual: Target,
  team: UsersRound,
  habit: Flame,
}

export function ActiveChallengesWidget({ slug }: { slug: string }) {
  const [challenges, setChallenges] = useState<MyChallenge[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getMyChallenges({ data: { slug, status: 'active' } })
      .then((data) => setChallenges(data.slice(0, 3)))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  if (!loading && challenges.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <Target className="size-4 text-brand" />
          <h3 className="text-xs font-semibold text-foreground">My Active Challenges</h3>
        </div>
        <p className="text-xs text-muted-foreground">
          You're not in any active challenges.{' '}
          <Link
            to="/workspace/$slug/challenges"
            params={{ slug }}
            className="text-brand hover:underline"
          >
            Browse challenges
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Target className="size-4 text-brand" />
          <h3 className="text-xs font-semibold text-foreground">My Active Challenges</h3>
        </div>
        <Link
          to="/workspace/$slug/challenges"
          params={{ slug }}
          className="text-[11px] font-medium text-brand transition-opacity hover:opacity-80"
        >
          View all
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-2">
              <div className="size-5 rounded-full bg-muted" />
              <div className="h-3 flex-1 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {challenges.map((c) => {
            const Icon = TYPE_ICONS[c.challengeType ?? 'individual'] ?? Target
            return (
              <Link
                key={c.participantId}
                to="/workspace/$slug/challenges/$challengeId"
                params={{ slug, challengeId: c.challengeId }}
                className="block rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center gap-2">
                  {c.imageUrl ? (
                    <img
                      src={c.imageUrl}
                      alt=""
                      className="size-5 shrink-0 rounded object-cover"
                    />
                  ) : (
                    <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="flex-1 truncate text-xs font-medium text-foreground">
                    {c.challengeName}
                  </span>
                  <span className="shrink-0 text-[10px] font-medium tabular-nums text-muted-foreground">
                    {c.progressPercent}%
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${c.progressPercent}%` }}
                    />
                  </div>
                  {(c.pointsReward ?? 0) > 0 && (
                    <span className="flex items-center gap-0.5 text-[9px] text-muted-foreground">
                      <Trophy className="size-2.5" />
                      {c.pointsReward}
                    </span>
                  )}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
