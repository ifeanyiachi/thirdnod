import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useCallback } from 'react'
import { Trophy } from 'lucide-react'
import { getWorkspaceLeaderboard } from '@/lib/workspace-nods.functions'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

type LeaderboardSearchParams = {
  time?: 'all' | 'week' | 'month'
  metric?: 'sent' | 'received'
}

export const Route = createFileRoute(
  '/_protected/workspace/$slug/leaderboard',
)({
  validateSearch: (search: Record<string, unknown>): LeaderboardSearchParams => ({
    time: ['all', 'week', 'month'].includes(search.time as string)
      ? (search.time as LeaderboardSearchParams['time'])
      : undefined,
    metric: ['sent', 'received'].includes(search.metric as string)
      ? (search.metric as LeaderboardSearchParams['metric'])
      : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: ({ params, deps }) =>
    getWorkspaceLeaderboard({
      data: {
        slug: params.slug,
        time: deps.time,
        metric: deps.metric,
      },
    }),
  component: LeaderboardPage,
})

type LeaderboardEntry = Awaited<ReturnType<typeof getWorkspaceLeaderboard>>[number]

const MEDAL_COLORS = ['text-amber-500', 'text-gray-400', 'text-amber-700']

function LeaderboardPage() {
  const entries = Route.useLoaderData()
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
            ]}
            value={currentMetric}
            onChange={(v) => updateFilters({ metric: v })}
          />
          <FilterBar
            options={[
              { value: 'all', label: 'All time' },
              { value: 'week', label: 'This week' },
              { value: 'month', label: 'This month' },
            ]}
            value={currentTime}
            onChange={(v) => updateFilters({ time: v })}
          />
        </div>

        {entries.length === 0 ? (
          <EmptyState
            icon={Trophy}
            title="No activity yet"
            description="Start recognizing teammates!"
          />
        ) : (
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
                    {currentMetric === 'sent' ? 'Nods Sent' : 'Nods Received'}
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
        )}
      </div>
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
