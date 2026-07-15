import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Cake,
  Briefcase,
  AlertTriangle,
  Star,
  Target,
} from 'lucide-react'
import {
  getAnalyticsOverview,
  getValueBreakdown,
  getPeopleInsights,
  getPointsAnalytics,
  getUpcomingMilestones,
  getDepartmentBreakdown,
  getSpotlightAnalytics,
  getChallengeAnalytics,
} from '@/lib/workspace-analytics.functions'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { StatCard } from '@/components/workspace/stat-card'
import { cn } from '@/lib/utils'

type DateRange = 'month' | 'quarter' | 'year' | 'all'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/insights',
)({
  loader: async ({ params }) => {
    const slug = params.slug
    const [overview, values, people, points, milestones, departments, spotlights, challengeStats] = await Promise.all([
      getAnalyticsOverview({ data: { slug, dateRange: 'month' } }),
      getValueBreakdown({ data: { slug, dateRange: 'month' } }),
      getPeopleInsights({ data: { slug, dateRange: 'month' } }),
      getPointsAnalytics({ data: { slug, dateRange: 'month' } }),
      getUpcomingMilestones({ data: { slug } }),
      getDepartmentBreakdown({ data: { slug, dateRange: 'month' } }),
      getSpotlightAnalytics({ data: { slug, dateRange: 'month' } }),
      getChallengeAnalytics({ data: { slug, dateRange: 'month' } }),
    ])
    return { overview, values, people, points, milestones, departments, spotlights, challengeStats }
  },
  component: InsightsPage,
})

function InsightsPage() {
  const initialData = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { workspace } = Route.useRouteContext()

  const [range, setRange] = useState<DateRange>('month')
  const [overview, setOverview] = useState(initialData.overview)
  const [values, setValues] = useState(initialData.values)
  const [people, setPeople] = useState(initialData.people)
  const [points, setPoints] = useState(initialData.points)
  const [departments, setDepartments] = useState(initialData.departments)
  const [spotlights, setSpotlights] = useState(initialData.spotlights)
  const [challengeStats, setChallengeStats] = useState(initialData.challengeStats)
  const [loading, setLoading] = useState(false)

  const showPoints = workspace.recognitionMode !== 'cash'

  async function handleRangeChange(newRange: DateRange) {
    setRange(newRange)
    setLoading(true)
    try {
      const [o, v, p, pt, d, sp, cs] = await Promise.all([
        getAnalyticsOverview({ data: { slug, dateRange: newRange } }),
        getValueBreakdown({ data: { slug, dateRange: newRange } }),
        getPeopleInsights({ data: { slug, dateRange: newRange } }),
        getPointsAnalytics({ data: { slug, dateRange: newRange } }),
        getDepartmentBreakdown({ data: { slug, dateRange: newRange } }),
        getSpotlightAnalytics({ data: { slug, dateRange: newRange } }),
        getChallengeAnalytics({ data: { slug, dateRange: newRange } }),
      ])
      setOverview(o)
      setValues(v)
      setPeople(p)
      setPoints(pt)
      setDepartments(d)
      setSpotlights(sp)
      setChallengeStats(cs)
    } catch {
      // keep previous data on error
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Insights"
          action={
            <FilterBar
              options={[
                { value: 'month' as DateRange, label: 'This Month' },
                { value: 'quarter' as DateRange, label: 'Quarter' },
                { value: 'year' as DateRange, label: 'Year' },
                { value: 'all' as DateRange, label: 'All Time' },
              ]}
              value={range}
              onChange={handleRangeChange}
            />
          }
          className="mb-8"
        />

        <div className={cn('space-y-8', loading && 'opacity-60 transition-opacity')}>
          {/* Overview Stats */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              value={`${overview.participationRate}%`}
              label="Participation"
              dotColor="blue"
            />
            <StatCard
              value={`${overview.engagementRate}%`}
              label="Engagement"
              dotColor="red"
            />
            <StatCard
              value={overview.totalNods}
              label="Nods"
              dotColor="green"
            />
            <StatCard
              value={overview.avgPerMember}
              label="Avg / Member"
              dotColor="amber"
            />
            <StatCard
              value={overview.activeGivers}
              label="Active Givers"
              dotColor="brand"
            />
          </div>

          {/* Weekly Trend */}
          {overview.weeklyTrend.length > 0 && (
            <TrendSection data={overview.weeklyTrend} />
          )}

          {/* Value Breakdown */}
          {values.values.length > 0 && (
            <ValueSection data={values.values} />
          )}

          {/* Department Breakdown */}
          {departments.departments.length > 0 && (
            <DepartmentSection data={departments.departments} />
          )}

          {/* People Insights */}
          <PeopleSection data={people} />

          {/* Spotlight Analytics */}
          {spotlights.totalSpotlights > 0 && (
            <SpotlightAnalyticsSection data={spotlights} />
          )}

          {/* Points Analytics */}
          {showPoints && <PointsSection data={points} />}

          {/* Challenge Analytics */}
          {challengeStats.totalChallenges > 0 && (
            <ChallengeAnalyticsSection data={challengeStats} />
          )}

          {/* Upcoming Milestones */}
          {initialData.milestones.milestones.length > 0 && (
            <MilestonesSection data={initialData.milestones.milestones} />
          )}
        </div>
      </div>
    </div>
  )
}

// ── Trend ─────────────────────────────────────────────────────────────────

function TrendSection({
  data,
}: {
  data: { week: string; count: number }[]
}) {
  const max = Math.max(...data.map((d) => d.count), 1)

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Weekly Activity
      </h2>
      <div className="flex items-end gap-2" style={{ height: 120 }}>
        {data.map((d) => {
          const pct = (d.count / max) * 100
          const weekLabel = new Date(d.week + 'T00:00:00Z').toLocaleDateString(
            'en-US',
            { month: 'short', day: 'numeric' },
          )
          return (
            <div
              key={d.week}
              className="flex flex-1 flex-col items-center gap-1"
            >
              <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                {d.count}
              </span>
              <div
                className="w-full rounded-t-md bg-brand/70"
                style={{ height: `${Math.max(pct, 4)}%` }}
              />
              <span className="text-[9px] text-muted-foreground">
                {weekLabel}
              </span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ── Values ────────────────────────────────────────────────────────────────

function ValueSection({
  data,
}: {
  data: { id: string; name: string; emoji: string | null; color: string | null; count: number }[]
}) {
  const max = Math.max(...data.map((d) => d.count), 1)

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Values Breakdown
      </h2>
      <div className="space-y-3">
        {data.map((v) => {
          const pct = (v.count / max) * 100
          return (
            <div key={v.id} className="flex items-center gap-3">
              <span className="w-6 text-center text-base">
                {v.emoji ?? ''}
              </span>
              <span className="w-28 truncate text-sm font-medium text-foreground">
                {v.name}
              </span>
              <div className="flex-1">
                <div className="h-5 w-full overflow-hidden rounded-full bg-muted/50">
                  <div
                    className="h-full rounded-full bg-brand/60"
                    style={{ width: `${Math.max(pct, 3)}%` }}
                  />
                </div>
              </div>
              <span className="w-8 text-right text-xs font-medium tabular-nums text-muted-foreground">
                {v.count}
              </span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ── Departments ──────────────────────────────────────────────────────────

function DepartmentSection({
  data,
}: {
  data: { department: string; count: number }[]
}) {
  const max = Math.max(...data.map((d) => d.count), 1)

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Department Breakdown
      </h2>
      <div className="space-y-3">
        {data.map((d) => {
          const pct = (d.count / max) * 100
          return (
            <div key={d.department} className="flex items-center gap-3">
              <span className="w-28 truncate text-sm font-medium text-foreground">
                {d.department}
              </span>
              <div className="flex-1">
                <div className="h-5 w-full overflow-hidden rounded-full bg-muted/50">
                  <div
                    className="h-full rounded-full bg-blue-400/60"
                    style={{ width: `${Math.max(pct, 3)}%` }}
                  />
                </div>
              </div>
              <span className="w-8 text-right text-xs font-medium tabular-nums text-muted-foreground">
                {d.count}
              </span>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

// ── People ────────────────────────────────────────────────────────────────

function PeopleSection({
  data,
}: {
  data: {
    topGivers: { userId: string | null; name: string | null; image: string | null; count: number }[]
    topRecognized: { userId: string; name: string | null; image: string | null; count: number }[]
    gapsSending: number
    gapsReceiving: number
  }
}) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        People Insights
      </h2>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Top Givers
          </p>
          {data.topGivers.length === 0 ? (
            <p className="text-xs text-muted-foreground/60">No data yet</p>
          ) : (
            <div className="space-y-2">
              {data.topGivers.map((g, i) => (
                <div key={g.userId} className="flex items-center gap-2">
                  <span className="w-4 text-right text-[11px] font-medium tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  {g.image ? (
                    <img
                      src={g.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[9px] font-bold text-muted-foreground">
                      {(g.name ?? '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="flex-1 truncate text-sm text-foreground">
                    {g.name ?? 'Unknown'}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {g.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Most Recognized
          </p>
          {data.topRecognized.length === 0 ? (
            <p className="text-xs text-muted-foreground/60">No data yet</p>
          ) : (
            <div className="space-y-2">
              {data.topRecognized.map((g, i) => (
                <div key={g.userId} className="flex items-center gap-2">
                  <span className="w-4 text-right text-[11px] font-medium tabular-nums text-muted-foreground">
                    {i + 1}
                  </span>
                  {g.image ? (
                    <img
                      src={g.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-5 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex size-5 items-center justify-center rounded-full bg-muted text-[9px] font-bold text-muted-foreground">
                      {(g.name ?? '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="flex-1 truncate text-sm text-foreground">
                    {g.name ?? 'Unknown'}
                  </span>
                  <span className="text-xs font-medium tabular-nums text-muted-foreground">
                    {g.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {(data.gapsSending > 0 || data.gapsReceiving > 0) && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <p className="text-xs text-amber-800">
            {data.gapsSending > 0 && (
              <span>
                <strong>{data.gapsSending}</strong> member{data.gapsSending !== 1 ? 's haven\'t' : ' hasn\'t'} sent any nods.{' '}
              </span>
            )}
            {data.gapsReceiving > 0 && (
              <span>
                <strong>{data.gapsReceiving}</strong> member{data.gapsReceiving !== 1 ? 's haven\'t' : ' hasn\'t'} received any.
              </span>
            )}
          </p>
        </div>
      )}
    </Card>
  )
}

// ── Points ────────────────────────────────────────────────────────────────

function PointsSection({
  data,
}: {
  data: {
    pointsIssued: number
    pointsGiven: number
    pointsRedeemed: number
    outstandingBalance: number
  }
}) {
  const stats = [
    { label: 'Issued', value: data.pointsIssued },
    { label: 'Given', value: data.pointsGiven },
    { label: 'Redeemed', value: data.pointsRedeemed },
    { label: 'Outstanding', value: data.outstandingBalance },
  ]

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Points Economy
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-muted/40 px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">
              {s.label}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {s.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ── Milestones ────────────────────────────────────────────────────────────

function MilestonesSection({
  data,
}: {
  data: {
    memberId: string
    memberName: string | null
    type: 'birthday' | 'work_anniversary'
    daysUntil: number
    yearsOfService: number | null
  }[]
}) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Upcoming Milestones
      </h2>
      <div className="space-y-2">
        {data.map((m) => (
          <div
            key={`${m.memberId}-${m.type}`}
            className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-muted/40"
          >
            {m.type === 'birthday' ? (
              <Cake className="size-4 text-pink-500" />
            ) : (
              <Briefcase className="size-4 text-blue-500" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {m.memberName ?? 'Team member'}
              </p>
              <p className="text-xs text-muted-foreground">
                {m.type === 'birthday'
                  ? 'Birthday'
                  : `${m.yearsOfService}-year anniversary`}
              </p>
            </div>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[10px] font-medium',
                m.daysUntil === 0
                  ? 'bg-brand/10 text-brand'
                  : m.daysUntil <= 7
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-muted text-muted-foreground',
              )}
            >
              {m.daysUntil === 0
                ? 'Today'
                : m.daysUntil === 1
                  ? 'Tomorrow'
                  : `In ${m.daysUntil} days`}
            </span>
          </div>
        ))}
      </div>
    </Card>
  )
}

// ── Spotlights ───────────────────────────────────────────────────────────

function SpotlightAnalyticsSection({
  data,
}: {
  data: {
    totalSpotlights: number
    pointsViaSpotlights: number
    topCreators: { senderId: string | null; name: string | null; image: string | null; count: number }[]
  }
}) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Star className="size-4 text-brand" />
        Spotlights
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Total Spotlights
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {data.totalSpotlights}
          </p>
        </div>
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Points Awarded
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {data.pointsViaSpotlights.toLocaleString()}
          </p>
        </div>
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Top Creators
          </p>
          {data.topCreators.length === 0 ? (
            <p className="mt-1 text-xs text-muted-foreground/60">No data yet</p>
          ) : (
            <div className="mt-1.5 space-y-1.5">
              {data.topCreators.slice(0, 3).map((c) => (
                <div key={c.senderId} className="flex items-center gap-1.5">
                  {c.image ? (
                    <img
                      src={c.image}
                      alt=""
                      className="size-4 rounded-full object-cover"
                    />
                  ) : (
                    <span className="flex size-4 items-center justify-center rounded-full bg-muted text-[8px] font-bold text-muted-foreground">
                      {(c.name ?? '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="flex-1 truncate text-xs text-foreground">
                    {c.name ?? 'Unknown'}
                  </span>
                  <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                    {c.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Card>
  )
}

// ── Challenges ──────────────────────────────────────────────────────────

const TYPE_LABELS: Record<string, string> = {
  individual: 'Individual',
  team: 'Team',
  habit: 'Habit',
}

function ChallengeAnalyticsSection({
  data,
}: {
  data: {
    totalChallenges: number
    activeChallenges: number
    completedChallenges: number
    uniqueParticipants: number
    completions: number
    completionRate: number
    byType: { type: string; count: number }[]
    pointsDistributed: number
  }
}) {
  const stats = [
    { label: 'Total', value: data.totalChallenges },
    { label: 'Active', value: data.activeChallenges },
    { label: 'Completed', value: data.completedChallenges },
    { label: 'Participants', value: data.uniqueParticipants },
    { label: 'Completions', value: data.completions },
    { label: 'Completion Rate', value: `${data.completionRate}%` },
  ]

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Target className="size-4 text-brand" />
        Challenges
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-muted/40 px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">
              {s.label}
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {typeof s.value === 'number' ? s.value.toLocaleString() : s.value}
            </p>
          </div>
        ))}
      </div>

      {data.byType.length > 0 && (
        <div className="mt-4 flex items-center gap-4 border-t border-border pt-4">
          <span className="text-[11px] font-medium text-muted-foreground">By type:</span>
          {data.byType.map((t) => (
            <span
              key={t.type}
              className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground"
            >
              {TYPE_LABELS[t.type] ?? t.type} ({t.count})
            </span>
          ))}
        </div>
      )}

      {data.pointsDistributed > 0 && (
        <div className="mt-3 text-xs text-muted-foreground">
          <strong>{data.pointsDistributed.toLocaleString()}</strong> points distributed via challenges
        </div>
      )}
    </Card>
  )
}
