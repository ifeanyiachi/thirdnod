import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, useEffect, useCallback } from 'react'
import { Trophy } from 'lucide-react'
import { getWorkspaceLeaderboard } from '@/lib/workspace-nods.functions'
import { getStreakLeaderboard } from '@/lib/workspace-badges.functions'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

type LeaderboardSearchParams = {
  time?: 'all' | 'week' | 'month'
  metric?: 'sent' | 'received' | 'streak'
}

export const Route = createFileRoute(
  '/_protected/workspace/$slug/leaderboard',
)({
  validateSearch: (search: Record<string, unknown>): LeaderboardSearchParams => ({
    time: ['all', 'week', 'month'].includes(search.time as string)
      ? (search.time as LeaderboardSearchParams['time'])
      : undefined,
    metric: ['sent', 'received', 'streak'].includes(search.metric as string)
      ? (search.metric as LeaderboardSearchParams['metric'])
      : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    deps.metric === 'streak'
      ? null
      : getWorkspaceLeaderboard({
          data: {
            slug: params.slug,
            time: deps.time,
            metric: deps.metric === 'received' ? 'received' : 'sent',
          },
        }),
  component: LeaderboardPage,
})

type LeaderboardEntry = Awaited<ReturnType<typeof getWorkspaceLeaderboard>>[number]

const MEDAL_COLORS = ['text-amber-500', 'text-gray-400', 'text-amber-700']

const METRIC_COLUMN_LABELS: Record<string, string> = {
  sent: 'Nods Sent',
  received: 'Nods Received',
  streak: 'Current Streak',
}

function LeaderboardPage() {
  const loaderData = Route.useLoaderData()
  const { slug } = Route.useParams()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()

  const currentTime = searchParams.time ?? 'all'
  const currentMetric = searchParams.metric ?? 'sent'

  const updateFilters = useCallback(
    (updates: Partial<LeaderboardSearchParams>) => {
      const next = { ...searchParams, ...updates }
      if (next.time === 'all') delete next.time
      if (next.metric === 'sent') delete next.metric
      navigate({
        to: '/workspace/$slug/leaderboard',
        params: { slug },
        search: next,
        replace: true,
      })
    },
    [searchParams, navigate, slug],
  )

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Leaderboard"
          subtitle="Top contributors in your team"
          className="mb-8"
        />

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <FilterBar
            options={[
              { value: 'sent', label: 'Most Sent' },
              { value: 'received', label: 'Most Received' },
              { value: 'streak', label: 'Longest Streak' },
            ]}
            value={currentMetric}
            onChange={(v) => updateFilters({ metric: v })}
          />
          {currentMetric !== 'streak' && (
            <FilterBar
              options={[
                { value: 'all', label: 'All time' },
                { value: 'week', label: 'This week' },
                { value: 'month', label: 'This month' },
              ]}
              value={currentTime}
              onChange={(v) => updateFilters({ time: v })}
            />
          )}
        </div>

        {currentMetric === 'streak' ? (
          <StreakLeaderboard slug={slug} />
        ) : (
          <StandardLeaderboard
            entries={loaderData ?? []}
            metricLabel={METRIC_COLUMN_LABELS[currentMetric] ?? 'Count'}
          />
        )}
      </div>
    </div>
  )
}

function StandardLeaderboard({
  entries,
  metricLabel,
}: {
  entries: LeaderboardEntry[]
  metricLabel: string
}) {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="No activity yet"
        description="Start recognizing teammates!"
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border bg-muted/50">
            <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Rank
            </th>
            <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Member
            </th>
            <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {metricLabel}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {entries.map((entry) => (
            <LeaderboardRow
              key={entry.userId}
              entry={entry}
            />
          ))}
        </tbody>
      </table>
    </div>
  )
}

function LeaderboardRow({ entry }: { entry: LeaderboardEntry }) {
  const isTopThree = entry.rank <= 3

  return (
    <tr className="transition-colors hover:bg-muted/30">
      <td className="w-16 px-4 py-3">
        {isTopThree ? (
          <span className={cn('text-lg font-bold', MEDAL_COLORS[entry.rank - 1])}>
            {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : '🥉'}
          </span>
        ) : (
          <span className="text-sm font-medium tabular-nums text-muted-foreground">
            {entry.rank}
          </span>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          {entry.userImage ? (
            <img
              src={entry.userImage}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-8 shrink-0 rounded-full object-cover"
            />
          ) : (
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand">
              {(entry.userName ?? 'M').charAt(0).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className={cn(
              'truncate text-sm text-foreground',
              isTopThree && 'font-semibold',
            )}>
              {entry.userName ?? 'Member'}
            </p>
            {entry.department && (
              <p className="truncate text-xs text-muted-foreground">
                {entry.department}
              </p>
            )}
          </div>
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <span className={cn(
          'tabular-nums',
          isTopThree ? 'text-lg font-bold text-foreground' : 'text-sm text-muted-foreground',
        )}>
          {entry.nodCount}
        </span>
      </td>
    </tr>
  )
}

type StreakEntry = {
  memberId: string
  currentStreak: number | null
  longestStreak: number | null
  userName: string | null
  userDisplayName: string | null
  userImage: string | null
  department: string | null
}

function StreakLeaderboard({ slug }: { slug: string }) {
  const [entries, setEntries] = useState<StreakEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getStreakLeaderboard({ data: { slug, limit: 50 } })
      .then(setEntries)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  if (loading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="flex animate-pulse items-center gap-3 rounded-xl bg-card p-4">
            <div className="size-8 rounded-full bg-muted" />
            <div className="h-4 flex-1 rounded bg-muted" />
          </div>
        ))}
      </div>
    )
  }

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={Trophy}
        title="No streaks yet"
        description="Send a recognition every week to build your streak!"
      />
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border bg-muted/50">
            <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Rank
            </th>
            <th className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Member
            </th>
            <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Current Streak
            </th>
            <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Best
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {entries.map((entry, i) => {
            const rank = i + 1
            const isTopThree = rank <= 3
            const name = entry.userDisplayName || entry.userName || 'Member'

            return (
              <tr key={entry.memberId} className="transition-colors hover:bg-muted/30">
                <td className="w-16 px-4 py-3">
                  {isTopThree ? (
                    <span className={cn('text-lg font-bold', MEDAL_COLORS[rank - 1])}>
                      {rank === 1 ? '🥇' : rank === 2 ? '🥈' : '🥉'}
                    </span>
                  ) : (
                    <span className="text-sm font-medium tabular-nums text-muted-foreground">
                      {rank}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {entry.userImage ? (
                      <img
                        src={entry.userImage}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand">
                        {name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className={cn(
                        'truncate text-sm text-foreground',
                        isTopThree && 'font-semibold',
                      )}>
                        {name}
                      </p>
                      {entry.department && (
                        <p className="truncate text-xs text-muted-foreground">
                          {entry.department}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <span className={cn(
                    'tabular-nums',
                    isTopThree ? 'text-lg font-bold text-foreground' : 'text-sm text-muted-foreground',
                  )}>
                    🔥 {entry.currentStreak ?? 0}w
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {entry.longestStreak ?? 0}w
                  </span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
