import { useState, useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { Trophy, TrendingUp, BarChart3, Flame } from 'lucide-react'
import { getWorkspaceLeaderboard } from '@/lib/workspace-nods.functions'
import { getTrendingValues, getFeedStats } from '@/lib/workspace-feed.functions'
import { getMemberStreak, getMemberLevel } from '@/lib/workspace-badges.functions'
import { EmptyState } from '@/components/workspace/empty-state'
import { Avatar } from '@/components/ui/avatar'
import { UpcomingMilestonesWidget } from '@/components/workspace/upcoming-milestones-widget'

type LeaderEntry = {
  rank: number
  userId: string
  userName: string | null
  userImage: string | null
  nodCount: number
}

type TrendingValue = {
  id: string
  name: string
  emoji: string | null
  color: string | null
  mentions: number
}

type FeedStatsData = {
  sentThisMonth: number
  receivedThisMonth: number
}

type PointsData = {
  allowanceRemaining: number
  redeemableBalance: number
}

export function FeedSidebar({
  slug,
  points,
  birthdayOptOut,
  memberId,
}: {
  slug: string
  points: PointsData
  birthdayOptOut?: boolean
  memberId?: string
}) {
  return (
    <aside className="hidden w-72 shrink-0 space-y-4 lg:block">
      <UpcomingMilestonesWidget slug={slug} birthdayOptOut={birthdayOptOut} />
      {memberId && <StreakLevelWidget slug={slug} memberId={memberId} />}
      <LeaderboardWidget slug={slug} />
      <TrendingValuesWidget slug={slug} />
      <QuickStatsWidget slug={slug} points={points} />
    </aside>
  )
}

function LeaderboardWidget({ slug }: { slug: string }) {
  const [leaders, setLeaders] = useState<LeaderEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getWorkspaceLeaderboard({ data: { slug, time: 'month', metric: 'sent' } })
      .then((data) => setLeaders(data.slice(0, 5)))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <Trophy className="size-4 text-brand" />
        <h3 className="text-caption font-semibold text-foreground">
          Top Recognizers
        </h3>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-2">
              <div className="size-6 rounded-full bg-muted" />
              <div className="h-3 flex-1 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : leaders.length === 0 ? (
        <EmptyState size="compact" title="No data yet" />
      ) : (
        <div className="space-y-2">
          {leaders.map((entry, i) => (
            <div key={entry.userId} className="flex items-center gap-2">
              <span className="w-4 text-right text-micro font-medium text-muted-foreground">
                {i + 1}
              </span>
              <Avatar
                src={entry.userImage}
                name={entry.userName || '?'}
                size="xs"
              />
              <span className="min-w-0 flex-1 truncate text-caption text-foreground">
                {entry.userName || 'Unknown'}
              </span>
              <span className="text-micro tabular-nums text-muted-foreground">
                {entry.nodCount}
              </span>
            </div>
          ))}
        </div>
      )}

      <Link
        to="/workspace/$slug/leaderboard"
        params={{ slug }}
        className="mt-3 block text-micro font-medium text-brand-strong transition-colors hover:text-brand-strong/80"
      >
        View full leaderboard
      </Link>
    </div>
  )
}

function TrendingValuesWidget({ slug }: { slug: string }) {
  const [values, setValues] = useState<TrendingValue[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getTrendingValues({ data: { slug, limit: 5 } })
      .then(setValues)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  if (!loading && values.length === 0) return null

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <TrendingUp className="size-4 text-brand" />
        <h3 className="text-caption font-semibold text-foreground">
          Trending Values
        </h3>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-2">
              <div className="h-3 w-20 rounded bg-muted" />
              <div className="h-3 w-8 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          {values.map((v) => (
            <div key={v.id} className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-caption text-foreground">
                {v.emoji && <span>{v.emoji}</span>}
                {v.name}
              </span>
              <span className="text-micro tabular-nums text-muted-foreground">
                {v.mentions} {v.mentions === 1 ? 'mention' : 'mentions'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function QuickStatsWidget({
  slug,
  points,
}: {
  slug: string
  points: PointsData
}) {
  const [stats, setStats] = useState<FeedStatsData | null>(null)

  useEffect(() => {
    getFeedStats({ data: { slug } })
      .then(setStats)
      .catch(() => {})
  }, [slug])

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <BarChart3 className="size-4 text-brand" />
        <h3 className="text-caption font-semibold text-foreground">Your Activity</h3>
      </div>

      <div className="space-y-1.5 text-caption">
        {stats ? (
          <>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sent this month</span>
              <span className="font-medium tabular-nums text-foreground">
                {stats.sentThisMonth}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Received this month</span>
              <span className="font-medium tabular-nums text-foreground">
                {stats.receivedThisMonth}
              </span>
            </div>
          </>
        ) : (
          <div className="space-y-1.5">
            <div className="flex animate-pulse justify-between">
              <div className="h-3 w-24 rounded bg-muted" />
              <div className="h-3 w-6 rounded bg-muted" />
            </div>
            <div className="flex animate-pulse justify-between">
              <div className="h-3 w-28 rounded bg-muted" />
              <div className="h-3 w-6 rounded bg-muted" />
            </div>
          </div>
        )}

        <div className="border-t border-border pt-1.5">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Allowance</span>
            <span className="font-medium tabular-nums text-foreground">
              {points.allowanceRemaining} pts
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Redeemable</span>
            <span className="font-medium tabular-nums text-foreground">
              {points.redeemableBalance} pts
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

type StreakData = { currentStreak: number; longestStreak: number }
type LevelData = { level: number; levelName: string; progressPercent: number; pointsToNextLevel: number }

function StreakLevelWidget({ slug: _slug, memberId }: { slug: string; memberId: string }) {
  const [streak, setStreak] = useState<StreakData | null>(null)
  const [level, setLevel] = useState<LevelData | null>(null)

  useEffect(() => {
    getMemberStreak({ data: { memberId } })
      .then((d) => setStreak({ currentStreak: d.currentStreak, longestStreak: d.longestStreak }))
      .catch(() => {})

    getMemberLevel({ data: { memberId } })
      .then((d) => setLevel({
        level: d.level,
        levelName: d.levelName,
        progressPercent: d.progressPercent,
        pointsToNextLevel: d.pointsToNextLevel,
      }))
      .catch(() => {})
  }, [memberId])

  if (!streak && !level) return null

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center gap-2">
        <Flame className="size-4 text-brand" />
        <h3 className="text-caption font-semibold text-foreground">Your Progress</h3>
      </div>

      <div className="space-y-2 text-caption">
        {streak && streak.currentStreak > 0 && (
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-muted-foreground">
              <span className={streak.currentStreak >= 5 ? 'text-destructive-strong' : 'text-orange-400'}>
                🔥
              </span>
              Streak
            </span>
            <span className="font-medium tabular-nums text-foreground">
              {streak.currentStreak} {streak.currentStreak === 1 ? 'week' : 'weeks'}
            </span>
          </div>
        )}

        {level && (
          <>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Level</span>
              <span className="font-medium text-foreground">{level.levelName}</span>
            </div>
            {level.pointsToNextLevel > 0 && (
              <div>
                <div className="mb-1 flex justify-between text-micro text-muted-foreground">
                  <span>Progress</span>
                  <span>{level.pointsToNextLevel} pts to next</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-brand transition-all"
                    style={{ width: `${level.progressPercent}%` }}
                  />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
