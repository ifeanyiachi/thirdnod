import { useState, useEffect } from 'react'
import { Trophy } from 'lucide-react'
import { getMilestoneLeaderboard } from '@/lib/workspace-milestones.functions'
import { UserRowSkeleton } from '@/components/workspace/user-row'

type LeaderboardEntry = Awaited<ReturnType<typeof getMilestoneLeaderboard>>[number]
type Period = 'month' | 'quarter' | 'year' | 'all_time'

const PERIOD_LABELS: Record<Period, string> = {
  month: 'This Month',
  quarter: 'This Quarter',
  year: 'This Year',
  all_time: 'All Time',
}

const RANK_STYLES: Record<number, string> = {
  1: 'text-amber-500',
  2: 'text-slate-400',
  3: 'text-amber-700',
}

function initials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

export function MilestoneLeaderboardWidget({ slug }: { slug: string }) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<Period>('month')

  useEffect(() => {
    setLoading(true)
    getMilestoneLeaderboard({ data: { slug, period } })
      .then((data) => setEntries(data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug, period])

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="size-4 text-amber-500" />
          <h3 className="text-xs font-semibold text-foreground">Milestone Champions</h3>
        </div>
        <select aria-label="Leaderboard period"
          value={period}
          onChange={(e) => setPeriod(e.target.value as Period)}
          className="rounded-md border border-border bg-white px-2 py-0.5 text-[10px] font-medium text-muted-foreground outline-none focus:ring-1 focus:ring-brand"
        >
          {Object.entries(PERIOD_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <UserRowSkeleton count={3} size="xs" className="space-y-2.5" />
      ) : entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No milestone activity yet for this period.
        </p>
      ) : (
        <div className="space-y-1.5">
          {entries.slice(0, 5).map((entry) => (
            <div key={entry.memberId} className="flex items-center gap-2">
              <span
                className={`w-4 text-right text-[11px] font-bold tabular-nums ${RANK_STYLES[entry.rank] ?? 'text-muted-foreground'}`}
              >
                {entry.rank}
              </span>

              {entry.memberAvatarUrl ? (
                <img
                  src={entry.memberAvatarUrl}
                  alt=""
                  className="size-5 shrink-0 rounded-full object-cover"
                />
              ) : (
                <div className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[8px] font-semibold text-muted-foreground">
                  {initials(entry.memberName)}
                </div>
              )}

              <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                {entry.memberName}
              </span>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {entry.contributions}m
                </span>
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {entry.reactionsGiven}r
                </span>
                <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-700">
                  {entry.score}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {entries.length > 5 && (
        <p className="mt-2 text-center text-[10px] text-muted-foreground">
          +{entries.length - 5} more
        </p>
      )}
    </div>
  )
}
