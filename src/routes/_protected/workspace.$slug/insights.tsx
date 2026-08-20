import { createFileRoute, redirect } from '@tanstack/react-router'
import { useState, useCallback, useEffect, useMemo } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  Legend,
} from 'recharts'
import {
  Cake,
  Briefcase,
  AlertTriangle,
  Star,
  Download,
  Heart,
  PartyPopper,
  MessageSquare,
  Smile,
  Trophy,
  TrendingDown,
  Award,
  Shield,
  Zap,
  Coins,
  Network,
  BarChart3,
  ArrowUpDown,
  UserCheck,
  TrendingUp,
} from 'lucide-react'
import {
  getAnalyticsOverview,
  getValueBreakdown,
  getValueGapAnalysis,
  getPeopleInsights,
  getPointsAnalytics,
  getUpcomingMilestones,
  getDepartmentBreakdown,
  getHighlightAnalytics,
  getValueTrends,
  getCrossDepartmentValueMap,
  getMilestoneAnalytics,
  getTurnoverOverview,
  getEngagementDistribution,
  getEngagementTrends,
  getDepartmentTurnoverMap,
  getManagerEngagementView,
  getTenureRiskAnalysis,
  getEngagementAttritionCorrelation,
  getTurnoverBenchmarks,
  getPredictiveRiskScores,
  getAttritionCorrelationReport,
  getEngagementWeights,
  updateEngagementWeights,
  resetEngagementWeights,
  getAwardsAnalytics,
  getBadgeAnalytics,
  getEngagementBreakdown,
  getPointsTimeline,
  getCrossDepartmentFlow,
  getTeamComparison,
  getManagerEffectiveness,
  getValueTrendsByDepartment,
} from '@/lib/workspace-analytics.functions'
import { getBonusAnalytics } from '@/lib/workspace-bonus.functions'
import { listDepartments, listTeamsForFilter } from '@/lib/workspace-directory.functions'
import { Avatar } from '@/components/ui/avatar'
import { Card } from '@/components/ui/card'
import { EmptyState } from '@/components/workspace/empty-state'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { StatCard } from '@/components/workspace/stat-card'
import { CHART_COLORS, VALUE_PALETTE, CHART_DEFAULTS } from '@/components/ui/chart-config'
import { ValueGapCallout } from '@/components/workspace/analytics/value-gap-callout'
import { ValueDetailDrilldown } from '@/components/workspace/analytics/value-detail-drilldown'
import { ValueHeatmap } from '@/components/workspace/analytics/value-heatmap'
import { TurnoverOverviewStats } from '@/components/workspace/analytics/turnover/turnover-overview-stats'
import { TurnoverTrendChart } from '@/components/workspace/analytics/turnover/turnover-trend-chart'
import { EngagementDistribution } from '@/components/workspace/analytics/turnover/engagement-distribution'
import { EngagementTrendChart } from '@/components/workspace/analytics/turnover/engagement-trend-chart'
import { DepartmentRiskHeatmap } from '@/components/workspace/analytics/turnover/department-risk-heatmap'
import { ManagerEngagementTable } from '@/components/workspace/analytics/turnover/manager-engagement-table'
import { TenureRiskChart } from '@/components/workspace/analytics/turnover/tenure-risk-chart'
import { EngagementAttritionChart } from '@/components/workspace/analytics/turnover/engagement-attrition-chart'
import { ScoreCalibrationPanel } from '@/components/workspace/analytics/turnover/score-calibration-panel'
import { AttritionCorrelationReport } from '@/components/workspace/analytics/turnover/attrition-correlation-report'
import { DeptFlowChart } from '@/components/workspace/analytics/dept-flow-chart'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatShortDate } from '@/lib/utils'

type DateRange = 'month' | 'quarter' | 'year' | 'all'
type TabValue = 'overview' | 'values' | 'people' | 'managers' | 'rewards' | 'retention'

const TABS: { value: TabValue; label: string }[] = [
  { value: 'overview', label: 'Overview' },
  { value: 'values', label: 'Values' },
  { value: 'people', label: 'People & Teams' },
  { value: 'managers', label: 'Managers' },
  { value: 'rewards', label: 'Rewards' },
  { value: 'retention', label: 'Retention Risk' },
]

export const Route = createFileRoute(
  '/_protected/workspace/$slug/insights',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasPermission(role, 'analytics.view')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  loader: async ({ params }) => {
    const slug = params.slug
    const [overview, values, valueGaps, people, points, milestones, departments, highlights, valueTrends, deptValueMap, deptList, teamList, milestoneAnalytics] = await Promise.all([
      getAnalyticsOverview({ data: { slug, dateRange: 'month' } }),
      getValueBreakdown({ data: { slug, dateRange: 'month' } }),
      getValueGapAnalysis({ data: { slug, dateRange: 'month' } }),
      getPeopleInsights({ data: { slug, dateRange: 'month' } }),
      getPointsAnalytics({ data: { slug, dateRange: 'month' } }),
      getUpcomingMilestones({ data: { slug } }),
      getDepartmentBreakdown({ data: { slug, dateRange: 'month' } }),
      getHighlightAnalytics({ data: { slug, dateRange: 'month' } }),
      getValueTrends({ data: { slug, dateRange: 'month' } }),
      getCrossDepartmentValueMap({ data: { slug, dateRange: 'month' } }),
      listDepartments({ data: { slug } }),
      listTeamsForFilter({ data: { slug } }),
      getMilestoneAnalytics({ data: { slug, dateRange: 'month' } }),
    ])
    return { overview, values, valueGaps, people, points, milestones, departments, highlights, valueTrends, deptValueMap, deptList, teamList, milestoneAnalytics }
  },
  component: InsightsPage,
})

// ── Skeletons ──────────────────────────────────────────────────────────

function ChartSkeleton({ height = 160 }: { height?: number }) {
  return (
    <Card className="p-5">
      <Skeleton className="mb-4 h-4 w-32 rounded" />
      <Skeleton className="rounded" style={{ height }} />
    </Card>
  )
}

function StatsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Card key={i} className="px-5 py-4">
          <Skeleton className="h-7 w-16 rounded" />
          <div className="mt-2 flex items-center gap-1.5">
            <Skeleton className="size-1.5 rounded-full" />
            <Skeleton className="h-3 w-20 rounded" />
          </div>
        </Card>
      ))}
    </div>
  )
}

function PeopleSkeleton() {
  return (
    <Card className="p-5">
      <Skeleton className="mb-4 h-4 w-28 rounded" />
      <div className="grid gap-6 sm:grid-cols-2">
        {[0, 1].map((col) => (
          <div key={col}>
            <Skeleton className="mb-3 h-3 w-20 rounded" />
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="mb-2 flex items-center gap-2">
                <Skeleton className="size-5 rounded-full" />
                <Skeleton className="h-3 flex-1 rounded" />
                <Skeleton className="h-3 w-6 rounded" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  )
}

// ── Empty States ──────────────────────────────────────────────────────

function InsightsEmptyState() {
  return (
    <EmptyState
      icon={Heart}
      title="No recognition data yet"
      description="Once your team starts sending nods, you'll see trends, value breakdowns, and team insights here."
    />
  )
}

function SectionEmptyState({ label }: { label: string }) {
  return (
    <EmptyState size="compact" title={`No ${label} data for this period`} />
  )
}

function InsightsPage() {
  const initialData = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { workspace, member, isOwner } = Route.useRouteContext()
  const { isAdmin } = usePermissions(member.role, isOwner)

  const [range, setRange] = useState<DateRange>('month')
  const [departmentId, setDepartmentId] = useState<string | undefined>()
  const [teamId, setTeamId] = useState<string | undefined>()
  const [overview, setOverview] = useState(initialData.overview)
  const [values, setValues] = useState(initialData.values)
  const [valueGaps, setValueGaps] = useState(initialData.valueGaps)
  const [people, setPeople] = useState(initialData.people)
  const [points, setPoints] = useState(initialData.points)
  const [departments, setDepartments] = useState(initialData.departments)
  const [highlights, setHighlights] = useState(initialData.highlights)
  const [valueTrends, setValueTrends] = useState(initialData.valueTrends)
  const [deptValueMap, setDeptValueMap] = useState(initialData.deptValueMap)
  const [milestoneAnalytics, setMilestoneAnalytics] = useState(initialData.milestoneAnalytics)
  const [includeIntraDept, setIncludeIntraDept] = useState(false)
  const [selectedValue, setSelectedValue] = useState<{
    id: string; name: string; emoji: string | null; color: string | null; count: number
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<TabValue>('overview')

  const showPoints = workspace.recognitionMode !== 'cash'

  const fetchAllData = useCallback(async (
    dateRange: DateRange,
    deptId?: string,
    tmId?: string,
  ) => {
    setLoading(true)
    try {
      const params = { slug, dateRange, departmentId: deptId, teamId: tmId }
      const [o, v, vg, p, pt, d, sp, vt, dvm, ma] = await Promise.all([
        getAnalyticsOverview({ data: params }),
        getValueBreakdown({ data: params }),
        getValueGapAnalysis({ data: params }),
        getPeopleInsights({ data: params }),
        getPointsAnalytics({ data: params }),
        getDepartmentBreakdown({ data: params }),
        getHighlightAnalytics({ data: params }),
        getValueTrends({ data: params }),
        getCrossDepartmentValueMap({ data: params }),
        getMilestoneAnalytics({ data: params }),
      ])
      setOverview(o)
      setValues(v)
      setValueGaps(vg)
      setPeople(p)
      setPoints(pt)
      setDepartments(d)
      setHighlights(sp)
      setValueTrends(vt)
      setDeptValueMap(dvm)
      setMilestoneAnalytics(ma)
      setSelectedValue(null)
    } catch {
      // keep previous data on error
    } finally {
      setLoading(false)
    }
  }, [slug])

  function handleRangeChange(newRange: DateRange) {
    setRange(newRange)
    fetchAllData(newRange, departmentId, teamId)
  }

  function handleDepartmentChange(deptId: string | undefined) {
    setDepartmentId(deptId)
    setTeamId(undefined)
    fetchAllData(range, deptId, undefined)
  }

  function handleTeamChange(tmId: string | undefined) {
    setTeamId(tmId)
    fetchAllData(range, departmentId, tmId)
  }

  function downloadValuesCSV() {
    const rows = [['Value', 'Count']]
    for (const v of values.values) {
      rows.push([v.name, String(v.count)])
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'value-breakdown.csv'
    a.click()
    URL.revokeObjectURL(url)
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
          className="mb-4"
        />

        {/* Department & Team Filters */}
        {(initialData.deptList.length > 0 || initialData.teamList.length > 0) && (
          <div className="mb-6 flex flex-wrap items-center gap-3">
            {initialData.deptList.length > 0 && (
              <select aria-label="Filter by department"
                value={departmentId ?? ''}
                onChange={(e) => handleDepartmentChange(e.target.value || undefined)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-foreground/30 focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="">All Departments</option>
                {initialData.deptList.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.memberCount})
                  </option>
                ))}
              </select>
            )}
            {initialData.teamList.length > 0 && (
              <select aria-label="Filter by team"
                value={teamId ?? ''}
                onChange={(e) => handleTeamChange(e.target.value || undefined)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-foreground/30 focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                <option value="">All Teams</option>
                {initialData.teamList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.memberCount})
                  </option>
                ))}
              </select>
            )}
            {(departmentId || teamId) && (
              <button
                type="button"
                onClick={() => {
                  setDepartmentId(undefined)
                  setTeamId(undefined)
                  fetchAllData(range, undefined, undefined)
                }}
                className="text-xs font-medium text-brand hover:text-brand/80 transition-colors"
              >
                Clear filters
              </button>
            )}
          </div>
        )}

        {/* Tab Bar */}
        <div className="mb-8 flex items-center gap-1 border-b border-border">
          {TABS.map(tab => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={cn(
                'px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px',
                activeTab === tab.value
                  ? 'border-brand text-brand'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="space-y-8" aria-busy="true" aria-label="Loading insights data">
            <StatsSkeleton />
            <ChartSkeleton height={160} />
            <ChartSkeleton height={200} />
            <PeopleSkeleton />
            <ChartSkeleton height={160} />
          </div>
        ) : overview.totalNods === 0 && values.values.length === 0 ? (
          <InsightsEmptyState />
        ) : (
          <>
            {/* Overview Tab */}
            {activeTab === 'overview' && (
              <div className="space-y-8">
                {/* KPI Stat Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" role="group" aria-label="Key metrics">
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
                {overview.weeklyTrend.length > 0 ? (
                  <TrendSection data={overview.weeklyTrend} />
                ) : (
                  <Card className="p-5">
                    <h2 className="mb-4 text-sm font-semibold text-foreground">Weekly Activity</h2>
                    <SectionEmptyState label="weekly activity" />
                  </Card>
                )}

                {/* Engagement Breakdown */}
                <EngagementBreakdownSection slug={slug} dateRange={range} departmentId={departmentId} teamId={teamId} active={activeTab === 'overview'} />

                {/* Points Over Time */}
                {showPoints && <PointsTimelineSection slug={slug} dateRange={range} departmentId={departmentId} teamId={teamId} active={activeTab === 'overview'} />}
              </div>
            )}

            {/* Values Tab */}
            {activeTab === 'values' && (
              <div className="space-y-8">
                {/* Value Breakdown */}
                {values.values.length > 0 ? (
                  <ValueSection
                    data={values.values}
                    onValueClick={(v) => setSelectedValue(selectedValue?.id === v.id ? null : v)}
                    selectedValueId={selectedValue?.id ?? null}
                    onExport={downloadValuesCSV}
                  />
                ) : (
                  <Card className="p-5">
                    <h2 className="mb-4 text-sm font-semibold text-foreground">Values Breakdown</h2>
                    <SectionEmptyState label="value" />
                  </Card>
                )}

                {/* Value Drill-down */}
                {selectedValue && (
                  <ValueDetailDrilldown
                    slug={slug}
                    value={selectedValue}
                    dateRange={range}
                    onClose={() => setSelectedValue(null)}
                  />
                )}

                {/* Value Health */}
                {valueGaps.values.length > 0 && (
                  <ValueHealthSection data={valueGaps} />
                )}

                {/* Value Trends */}
                {valueTrends.weeks.length > 0 && (
                  <ValueTrendsSection data={valueTrends} />
                )}

                {/* Dept x Value Heatmap */}
                {deptValueMap.matrix.length > 0 && deptValueMap.valueNames.length > 0 && (
                  <Card className="p-5">
                    <h2 className="mb-4 text-sm font-semibold text-foreground">
                      Values by Department
                    </h2>
                    <ValueHeatmap
                      matrix={deptValueMap.matrix}
                      departmentNames={deptValueMap.departmentNames}
                      valueNames={deptValueMap.valueNames}
                    />
                  </Card>
                )}
              </div>
            )}

            {/* People & Teams Tab */}
            {activeTab === 'people' && (
              <div className="space-y-8">
                {/* Department Breakdown */}
                {departments.departments.length > 0 && (
                  <DepartmentSection
                    data={departments.departments}
                    deptList={initialData.deptList}
                    onDepartmentClick={(deptName: string) => {
                      const dept = initialData.deptList.find((d) => d.name === deptName)
                      if (dept) handleDepartmentChange(dept.id)
                    }}
                  />
                )}

                {/* Cross-Department Recognition Flow */}
                <CrossDeptFlowSection
                  slug={slug}
                  dateRange={range}
                  departmentId={departmentId}
                  teamId={teamId}
                  includeIntra={includeIntraDept}
                  onToggleIntra={() => setIncludeIntraDept(!includeIntraDept)}
                  active={activeTab === 'people'}
                />

                {/* Team Comparison */}
                <TeamComparisonSection
                  slug={slug}
                  dateRange={range}
                  departmentId={departmentId}
                  teamId={teamId}
                  onDepartmentClick={(groupId: string) => handleDepartmentChange(groupId)}
                  active={activeTab === 'people'}
                />

                {/* People Insights */}
                <PeopleSection data={people} />

                {/* Highlight Analytics */}
                {highlights.totalHighlights > 0 && (
                  <HighlightAnalyticsSection data={highlights} />
                )}
              </div>
            )}

            {/* Managers Tab */}
            {activeTab === 'managers' && (
              <div className="space-y-8">
                <ManagerEffectivenessSection
                  slug={slug}
                  dateRange={range}
                  deptList={initialData.deptList}
                  active={activeTab === 'managers'}
                />
              </div>
            )}

            {/* Rewards Tab */}
            {activeTab === 'rewards' && (
              <div className="space-y-8">
                {/* Points Analytics */}
                {showPoints && <PointsSection data={points} />}

                {/* Bonus Analytics */}
                <BonusAnalyticsSection slug={slug} dateRange={range} active={activeTab === 'rewards'} />

                {/* Awards Analytics */}
                <AwardsAnalyticsSection slug={slug} dateRange={range} departmentId={departmentId} teamId={teamId} active={activeTab === 'rewards'} />

                {/* Badge Analytics */}
                <BadgeAnalyticsSection slug={slug} dateRange={range} departmentId={departmentId} teamId={teamId} active={activeTab === 'rewards'} />

                {/* Milestone Analytics */}
                {milestoneAnalytics.totalEvents > 0 && (
                  <MilestoneAnalyticsSection data={milestoneAnalytics} />
                )}

                {/* Upcoming Milestones */}
                {initialData.milestones.milestones.length > 0 && (
                  <MilestonesSection data={initialData.milestones.milestones} />
                )}
              </div>
            )}

            {/* Retention Risk Tab */}
            {activeTab === 'retention' && (
              <div className="space-y-8">
                <TurnoverSection
                  slug={slug}
                  dateRange={range}
                  departmentId={departmentId}
                  teamId={teamId}
                  isAdmin={isAdmin}
                  active={activeTab === 'retention'}
                />
              </div>
            )}
          </>
        )}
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
  const chartData = data.map((d) => ({
    week: new Date(d.week + 'T00:00:00Z').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    count: d.count,
  }))

  const srSummary = chartData.map((d) => `${d.week}: ${d.count} nods`).join(', ')

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Weekly Activity
      </h2>
      <div role="img" aria-label={`Weekly nod activity chart. ${srSummary}`}>
        <ResponsiveContainer width="100%" height={160}>
          <BarChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
            <XAxis
              dataKey="week"
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={CHART_DEFAULTS.tooltipStyle}
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
            />
            <Bar
              dataKey="count"
              name="Nods"
              fill={CHART_COLORS.brandLight}
              radius={CHART_DEFAULTS.barRadius}
              animationDuration={CHART_DEFAULTS.animationDuration}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

// ── Values ────────────────────────────────────────────────────────────────

function ValueSection({
  data,
  onValueClick,
  selectedValueId,
  onExport,
}: {
  data: { id: string; name: string; emoji: string | null; color: string | null; count: number }[]
  onValueClick?: (value: { id: string; name: string; emoji: string | null; color: string | null; count: number }) => void
  selectedValueId?: string | null
  onExport?: () => void
}) {
  const chartData = data.map((v, i) => ({
    name: `${v.emoji ?? ''} ${v.name}`.trim(),
    count: v.count,
    fill: v.color || VALUE_PALETTE[i % VALUE_PALETTE.length],
    id: v.id,
  }))

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">
          Values Breakdown
        </h2>
        {onExport && (
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Download as CSV"
          >
            <Download className="size-3" />
            CSV
          </button>
        )}
      </div>
      {onValueClick && (
        <p className="mb-2 text-[11px] text-muted-foreground">
          Click a bar to see who gives &amp; receives this value
        </p>
      )}
      <div role="img" aria-label={`Values breakdown chart. ${data.map((v) => `${v.name}: ${v.count}`).join(', ')}`}>
        <ResponsiveContainer width="100%" height={Math.max(data.length * 40, 120)}>
          <BarChart
            data={selectedValueId
              ? chartData.map((d) => ({ ...d, fill: d.id === selectedValueId ? d.fill : `${d.fill}66` }))
              : chartData
            }
            layout="vertical"
            margin={{ top: 0, right: 30, bottom: 0, left: 0 }}
            onClick={(state) => {
              if (!onValueClick) return
              const idx = typeof state.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1
              if (idx >= 0 && idx < data.length) onValueClick(data[idx])
            }}
            style={{ cursor: onValueClick ? 'pointer' : undefined }}
          >
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={140}
              tick={{ fontSize: 12, fill: 'var(--color-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={CHART_DEFAULTS.tooltipStyle}
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
            />
            <Bar
              dataKey="count"
              name="Recognitions"
              radius={CHART_DEFAULTS.horizontalBarRadius}
              animationDuration={CHART_DEFAULTS.animationDuration}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

// ── Value Health ─────────────────────────────────────────────────────────

function ValueHealthSection({
  data,
}: {
  data: {
    values: { id: string; name: string; emoji: string | null; color: string | null; count: number; percentageOfTotal: number; isGap: boolean }[]
    totalTags: number
    avgCount: number
  }
}) {
  const gaps = data.values.filter((v) => v.isGap)
  const chartData = data.values.map((v, i) => ({
    name: `${v.emoji ?? ''} ${v.name}`.trim(),
    count: v.count,
    fill: v.isGap
      ? '#f59e0b'
      : (v.color || VALUE_PALETTE[i % VALUE_PALETTE.length]),
  }))

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Value Health
      </h2>
      <div role="img" aria-label={`Value health chart. ${gaps.length} gap${gaps.length !== 1 ? 's' : ''} identified: ${gaps.map((g) => g.name).join(', ') || 'none'}`}>
        <ResponsiveContainer width="100%" height={Math.max(data.values.length * 40, 120)}>
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 0, right: 30, bottom: 0, left: 0 }}
          >
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={140}
              tick={{ fontSize: 12, fill: 'var(--color-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={CHART_DEFAULTS.tooltipStyle}
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
            />
            <Bar
              dataKey="count"
              name="Recognitions"
              radius={CHART_DEFAULTS.horizontalBarRadius}
              animationDuration={CHART_DEFAULTS.animationDuration}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ValueGapCallout gaps={gaps} />
    </Card>
  )
}

// ── Value Trends ────────────────────────────────────────────────────────

function ValueTrendsSection({
  data,
}: {
  data: {
    weeks: Record<string, string | number>[]
    values: { id: string; name: string; emoji: string | null; color: string | null }[]
  }
}) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Value Trends (12 weeks)
      </h2>
      <div role="img" aria-label={`Value trends over ${data.weeks.length} weeks for ${data.values.map((v) => v.name).join(', ')}`}>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={data.weeks} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
            <XAxis
              dataKey="week"
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={CHART_DEFAULTS.tooltipStyle} />
            <Legend
              wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
            />
            {data.values.map((v, i) => (
              <Area
                key={v.id}
                type="monotone"
                dataKey={v.name}
                stackId="1"
                fill={v.color || VALUE_PALETTE[i % VALUE_PALETTE.length]}
                stroke={v.color || VALUE_PALETTE[i % VALUE_PALETTE.length]}
                fillOpacity={0.6}
                animationDuration={CHART_DEFAULTS.animationDuration}
              />
            ))}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  )
}

// ── Departments ──────────────────────────────────────────────────────────

function DepartmentSection({
  data,
  deptList,
  onDepartmentClick,
}: {
  data: { department: string; count: number }[]
  deptList?: { id: string; name: string }[]
  onDepartmentClick?: (departmentName: string) => void
}) {
  const clickable = !!onDepartmentClick && !!deptList?.length
  const chartData = data.map((d, i) => ({
    name: d.department,
    count: d.count,
    fill: VALUE_PALETTE[(i + 1) % VALUE_PALETTE.length],
  }))

  return (
    <Card className="p-5">
      <h2 className="mb-4 text-sm font-semibold text-foreground">
        Department Breakdown
      </h2>
      {clickable && (
        <p className="mb-2 text-[11px] text-muted-foreground">
          Click a bar to filter all charts by department
        </p>
      )}
      <div role="img" aria-label={`Department breakdown chart. ${data.map((d) => `${d.department}: ${d.count} nods`).join(', ')}`}>
        <ResponsiveContainer width="100%" height={Math.max(data.length * 40, 120)}>
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ top: 0, right: 30, bottom: 0, left: 0 }}
            onClick={(state) => {
              if (!clickable) return
              const idx = typeof state.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1
              if (idx >= 0 && idx < data.length) onDepartmentClick(data[idx].department)
            }}
            style={{ cursor: clickable ? 'pointer' : undefined }}
          >
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={140}
              tick={{ fontSize: 12, fill: 'var(--color-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={CHART_DEFAULTS.tooltipStyle}
              cursor={{ fill: 'rgba(0,0,0,0.04)' }}
            />
            <Bar
            dataKey="count"
            name="Nods"
            radius={CHART_DEFAULTS.horizontalBarRadius}
            animationDuration={CHART_DEFAULTS.animationDuration}
          />
        </BarChart>
      </ResponsiveContainer>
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
                  <Avatar src={g.image} name={g.name} size="xs" />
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
                  <Avatar src={g.image} name={g.name} size="xs" />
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

// ── Milestone Analytics ───────────────────────────────────────────────────

function MilestoneAnalyticsSection({
  data,
}: {
  data: {
    totalEvents: number
    birthdayCount: number
    anniversaryCount: number
    totalMessages: number
    totalReactions: number
    uniqueContributors: number
    avgMessagesPerEvent: number
    participationRate: number
    topContributors: Array<{
      memberId: string
      name: string | null
      image: string | null
      contributions: number
      reactionsGiven: number
    }>
  }
}) {
  const stats = [
    { label: 'Celebrations', value: data.totalEvents, icon: PartyPopper },
    { label: 'Messages', value: data.totalMessages, icon: MessageSquare },
    { label: 'Reactions', value: data.totalReactions, icon: Smile },
    { label: 'Avg / Event', value: data.avgMessagesPerEvent, icon: Trophy },
    { label: 'Participation', value: `${data.participationRate}%`, icon: Star },
  ]

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Cake className="size-4 text-pink-500" />
        Milestone Celebrations
      </h2>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-muted/40 px-4 py-3">
            <div className="flex items-center gap-1.5">
              <s.icon className="size-3 text-muted-foreground" />
              <p className="text-[11px] font-medium text-muted-foreground">{s.label}</p>
            </div>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
              {typeof s.value === 'number' ? s.value.toLocaleString() : s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Type breakdown */}
      {(data.birthdayCount > 0 || data.anniversaryCount > 0) && (
        <div className="mt-4 flex items-center gap-4 border-t border-border pt-4">
          {data.birthdayCount > 0 && (
            <div className="flex items-center gap-1.5">
              <Cake className="size-3 text-pink-500" />
              <span className="text-xs text-foreground">
                {data.birthdayCount} {data.birthdayCount === 1 ? 'birthday' : 'birthdays'}
              </span>
            </div>
          )}
          {data.anniversaryCount > 0 && (
            <div className="flex items-center gap-1.5">
              <Briefcase className="size-3 text-blue-500" />
              <span className="text-xs text-foreground">
                {data.anniversaryCount} {data.anniversaryCount === 1 ? 'anniversary' : 'anniversaries'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Top contributors */}
      {data.topContributors.length > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Top Contributors
          </p>
          <div className="space-y-1.5">
            {data.topContributors.slice(0, 5).map((c, i) => (
              <div key={c.memberId} className="flex items-center gap-2">
                <span className="w-4 text-right text-[10px] font-medium tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <Avatar src={c.image} name={c.name} size="xs" />
                <span className="flex-1 truncate text-xs text-foreground">
                  {c.name ?? 'Unknown'}
                </span>
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {c.contributions} msg
                </span>
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {c.reactionsGiven} rxn
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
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

// ── Highlights ───────────────────────────────────────────────────────────

function HighlightAnalyticsSection({
  data,
}: {
  data: {
    totalHighlights: number
    pointsViaHighlights: number
    topCreators: { senderId: string | null; name: string | null; image: string | null; count: number }[]
  }
}) {
  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Star className="size-4 text-brand" />
        Highlights
      </h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Total Highlights
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {data.totalHighlights}
          </p>
        </div>
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-[11px] font-medium text-muted-foreground">
            Points Awarded
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">
            {data.pointsViaHighlights.toLocaleString()}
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
                  <Avatar src={c.image} name={c.name} size="xs" />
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

// ── Turnover & Engagement Risk ──────────────────────────────────────────

type TurnoverData = {
  overview: Awaited<ReturnType<typeof getTurnoverOverview>> | null
  distribution: Awaited<ReturnType<typeof getEngagementDistribution>> | null
  trends: Awaited<ReturnType<typeof getEngagementTrends>> | null
  deptMap: Awaited<ReturnType<typeof getDepartmentTurnoverMap>> | null
  managerView: Awaited<ReturnType<typeof getManagerEngagementView>> | null
  tenureRisk: Awaited<ReturnType<typeof getTenureRiskAnalysis>> | null
  attrition: Awaited<ReturnType<typeof getEngagementAttritionCorrelation>> | null
  benchmarks: Awaited<ReturnType<typeof getTurnoverBenchmarks>> | null
  predictions: Awaited<ReturnType<typeof getPredictiveRiskScores>> | null
  correlationReport: Awaited<ReturnType<typeof getAttritionCorrelationReport>> | null
  weights: Awaited<ReturnType<typeof getEngagementWeights>> | null
}

function TurnoverSection({
  slug,
  dateRange,
  departmentId,
  teamId,
  isAdmin,
  active,
}: {
  slug: string
  dateRange: DateRange
  departmentId?: string
  teamId?: string
  isAdmin?: boolean
  active: boolean
}) {
  const [data, setData] = useState<TurnoverData | null>(null)
  const [loading, setLoading] = useState(false)
  const [lastParams, setLastParams] = useState('')

  const paramsKey = `${slug}-${dateRange}-${departmentId ?? ''}-${teamId ?? ''}`

  useEffect(() => {
    if (!active) return
    if (lastParams === paramsKey && data) return

    setLoading(true)
    const params = { slug, dateRange, departmentId, teamId }
    Promise.all([
      getTurnoverOverview({ data: params }),
      getEngagementDistribution({ data: params }),
      getEngagementTrends({ data: params }),
      getDepartmentTurnoverMap({ data: params }),
      getManagerEngagementView({ data: params }),
      getTenureRiskAnalysis({ data: params }),
      getEngagementAttritionCorrelation({ data: params }),
      getTurnoverBenchmarks({ data: params }).catch(() => null),
      getPredictiveRiskScores({ data: { slug } }).catch(() => null),
      getAttritionCorrelationReport({ data: params }).catch(() => null),
      getEngagementWeights({ data: { slug } }).catch(() => null),
    ])
      .then(([overview, distribution, trends, deptMap, managerView, tenureRisk, attrition, benchmarks, predictions, correlationReport, weights]) => {
        setData({ overview, distribution, trends, deptMap, managerView, tenureRisk, attrition, benchmarks, predictions, correlationReport, weights })
        setLastParams(paramsKey)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, paramsKey, slug, dateRange, departmentId, teamId, lastParams, data])

  function downloadTurnoverCSV() {
    if (!data?.overview) return
    const rows = [['Month', 'Departures', 'Headcount', 'Rate %']]
    for (const m of data.overview.monthlyTrend) {
      rows.push([m.month, String(m.departures), String(m.headcount), String(m.rate)])
    }
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'turnover-trend.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  function downloadDeptCSV() {
    if (!data?.deptMap) return
    const rows = [['Department', 'Headcount', 'Departures', 'Turnover %', 'Avg Engagement', 'At Risk']]
    for (const d of data.deptMap) {
      rows.push([
        d.departmentName,
        String(d.headcount),
        String(d.departures),
        String(d.turnoverRate),
        String(d.avgEngagementScore),
        String(d.atRiskCount),
      ])
    }
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'department-turnover.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleSaveWeights(weights: { nodsSent: number; reactionsComments: number; pointsActivity: number; streakHealth: number; milestoneNomination: number; badgeProgression: number; recency: number }) {
    await updateEngagementWeights({ data: { slug, weights } })
    setData((prev) => prev ? { ...prev, weights: { weights, isCustom: true } } : prev)
  }

  async function handleResetWeights() {
    await resetEngagementWeights({ data: { slug } })
    const fresh = await getEngagementWeights({ data: { slug } })
    setData((prev) => prev ? { ...prev, weights: fresh } : prev)
  }

  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <TrendingDown className="size-4 text-brand" />
        <h2 className="text-sm font-semibold text-foreground">
          Turnover & Engagement Risk
        </h2>
      </div>

      <div className="space-y-6">
        {loading ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="px-5 py-4">
                  <Skeleton className="h-7 w-16 rounded" />
                  <div className="mt-2 flex items-center gap-1.5">
                    <Skeleton className="size-1.5 rounded-full" />
                    <Skeleton className="h-3 w-20 rounded" />
                  </div>
                </Card>
              ))}
            </div>
            <ChartSkeleton height={200} />
            <div className="grid gap-4 lg:grid-cols-2">
              <ChartSkeleton height={180} />
              <ChartSkeleton height={180} />
            </div>
          </div>
        ) : data ? (
          <>
            {data.overview && (
              <>
                <TurnoverOverviewStats
                  data={data.overview}
                  benchmarks={data.benchmarks}
                />
                <TurnoverTrendChart
                  data={data.overview.monthlyTrend}
                  onExport={downloadTurnoverCSV}
                />
              </>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              {data.distribution && (
                <EngagementDistribution
                  data={data.distribution}
                  predictions={data.predictions}
                />
              )}
              {data.trends && (
                <EngagementTrendChart data={data.trends} />
              )}
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {data.deptMap && (
                <DepartmentRiskHeatmap
                  data={data.deptMap}
                  onExport={downloadDeptCSV}
                />
              )}
              {data.managerView && (
                <ManagerEngagementTable data={data.managerView} />
              )}
            </div>

            {data.tenureRisk && (
              <TenureRiskChart data={data.tenureRisk} />
            )}

            {data.attrition && (
              <EngagementAttritionChart data={data.attrition} />
            )}

            {data.correlationReport && (
              <AttritionCorrelationReport data={data.correlationReport} />
            )}

            {data.weights && (
              <ScoreCalibrationPanel
                weights={data.weights.weights}
                isCustom={data.weights.isCustom}
                isAdmin={!!isAdmin}
                onSave={handleSaveWeights}
                onReset={handleResetWeights}
              />
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}

// ── Awards Analytics ────────────────────────────────────────────────────

type AwardsData = Awaited<ReturnType<typeof getAwardsAnalytics>>
type LazyProps = { slug: string; dateRange: DateRange; departmentId?: string; teamId?: string; active: boolean }

function AwardsAnalyticsSection({ slug, dateRange, departmentId, teamId, active }: LazyProps) {
  const [data, setData] = useState<AwardsData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return
    setLoading(true)
    getAwardsAnalytics({ data: { slug, dateRange, departmentId, teamId } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, departmentId, teamId, data])

  function downloadCSV() {
    if (!data) return
    const rows = [['Program', 'Nominations', 'Active']]
    for (const p of data.topPrograms) rows.push([p.name, String(p.nomination_count), ''])
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'awards-analytics.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Award className="size-4 text-brand" />
          Awards Analytics
        </h2>
        {data && data.topPrograms.length > 0 && (
          <button
            type="button"
            onClick={downloadCSV}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Download as CSV"
          >
            <Download className="size-3" />
            CSV
          </button>
        )}
      </div>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : data.totalPrograms === 0 ? (
          <SectionEmptyState label="awards" />
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Programs" value={data.totalPrograms} subtitle={`${data.activePrograms} active`} dotColor="brand" />
          <StatCard label="Nominations" value={data.totalNominations} dotColor="blue" />
          <StatCard label="Votes Cast" value={data.totalVotes} dotColor="amber" />
          <StatCard label="Win Rate" value={`${data.winRate}%`} dotColor="green" />
        </div>

        {data.topPrograms.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Nominations by Program</p>
            <div className="space-y-1.5">
              {data.topPrograms.map((p) => {
                const maxCount = data.topPrograms[0]?.nomination_count ?? 1
                return (
                  <div key={p.name} className="flex items-center gap-2">
                    <span className="w-28 truncate text-xs text-foreground">
                      {p.emoji && `${p.emoji} `}{p.name}
                    </span>
                    <div className="flex-1">
                      <div
                        className="h-5 rounded bg-brand/20"
                        style={{ width: `${Math.max((p.nomination_count / maxCount) * 100, 8)}%` }}
                      >
                        <div className="flex h-full items-center px-2 text-[10px] font-medium tabular-nums text-brand">
                          {p.nomination_count}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="grid gap-6 sm:grid-cols-2">
          {data.topNominated.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Most Nominated</p>
              <div className="space-y-1.5">
                {data.topNominated.map((m, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Avatar src={m.image} name={m.name} size="xs" />
                    <span className="flex-1 truncate text-xs text-foreground">{m.name}</span>
                    <span className="text-[10px] font-medium tabular-nums text-muted-foreground">{m.nomination_count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {data.topWinners.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Most Wins</p>
              <div className="space-y-1.5">
                {data.topWinners.map((m, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Avatar src={m.image} name={m.name} size="xs" />
                    <span className="flex-1 truncate text-xs text-foreground">{m.name}</span>
                    <span className="text-[10px] font-medium tabular-nums text-muted-foreground">{m.win_count}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        </>
        )}
      </div>
    </Card>
  )
}

// ── Badge Analytics ─────────────────────────────────────────────────────

type BadgeData = Awaited<ReturnType<typeof getBadgeAnalytics>>

function BadgeAnalyticsSection({ slug, dateRange, departmentId, teamId, active }: LazyProps) {
  const [data, setData] = useState<BadgeData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return
    setLoading(true)
    getBadgeAnalytics({ data: { slug, dateRange, departmentId, teamId } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, departmentId, teamId, data])

  function downloadCSV() {
    if (!data) return
    const rows = [['Badge', 'Emoji', 'Earned Count']]
    for (const b of data.mostCommon) rows.push([b.name, b.emoji ?? '', String(b.earn_count)])
    for (const b of data.leastEarned) rows.push([b.name, b.emoji ?? '', String(b.earn_count)])
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'badge-analytics.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Shield className="size-4 text-brand" />
          Badge Analytics
        </h2>
        {data && data.totalEarned > 0 && (
          <button
            type="button"
            onClick={downloadCSV}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Download as CSV"
          >
            <Download className="size-3" />
            CSV
          </button>
        )}
      </div>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : data.totalEarned === 0 ? (
          <SectionEmptyState label="badge" />
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label="Total Earned" value={data.totalEarned} dotColor="brand" />
          <StatCard label="Earn Rate" value={data.earnRate} subtitle="per member/month" dotColor="blue" />
          <StatCard label="Badge Types" value={data.mostCommon.length + data.leastEarned.length} subtitle="tracked" dotColor="amber" />
        </div>

        {data.mostCommon.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Most Common Badges</p>
            <div className="space-y-1.5">
              {data.mostCommon.map((b) => {
                const maxCount = data.mostCommon[0]?.earn_count ?? 1
                return (
                  <div key={b.name} className="flex items-center gap-2">
                    <span className="w-32 truncate text-xs text-foreground">
                      {b.emoji && `${b.emoji} `}{b.name}
                    </span>
                    <div className="flex-1">
                      <div
                        className="h-5 rounded bg-emerald-100"
                        style={{ width: `${Math.max((b.earn_count / maxCount) * 100, 8)}%` }}
                      >
                        <div className="flex h-full items-center px-2 text-[10px] font-medium tabular-nums text-emerald-700">
                          {b.earn_count}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {data.leastEarned.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Least Earned Badges</p>
            <div className="space-y-1.5">
              {data.leastEarned.map((b) => (
                <div key={b.name} className="flex items-center gap-2">
                  <span className="w-32 truncate text-xs text-foreground">
                    {b.emoji && `${b.emoji} `}{b.name}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">{b.earn_count} earned</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {data.byDepartment.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Badges by Department</p>
            <div className="space-y-1.5">
              {data.byDepartment.map((d) => {
                const maxCount = data.byDepartment[0]?.badge_count ?? 1
                return (
                  <div key={d.department} className="flex items-center gap-2">
                    <span className="w-28 truncate text-xs text-foreground">{d.department}</span>
                    <div className="flex-1">
                      <div
                        className="h-5 rounded bg-blue-100"
                        style={{ width: `${Math.max((d.badge_count / maxCount) * 100, 8)}%` }}
                      >
                        <div className="flex h-full items-center px-2 text-[10px] font-medium tabular-nums text-blue-700">
                          {d.badge_count}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {data.recentEarners.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Recent Earners</p>
            <div className="space-y-1.5">
              {data.recentEarners.slice(0, 5).map((e, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Avatar src={e.image} name={e.name} size="xs" />
                  <span className="flex-1 truncate text-xs text-foreground">{e.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {e.badge_emoji && `${e.badge_emoji} `}{e.badge_name}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        </>
        )}
      </div>
    </Card>
  )
}

// ── Engagement Breakdown ────────────────────────────────────────────────

type EngagementBreakdownData = Awaited<ReturnType<typeof getEngagementBreakdown>>

function EngagementBreakdownSection({ slug, dateRange, departmentId, teamId, active }: LazyProps) {
  const [data, setData] = useState<EngagementBreakdownData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return
    setLoading(true)
    getEngagementBreakdown({ data: { slug, dateRange, departmentId, teamId } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, departmentId, teamId, data])

  function downloadCSV() {
    if (!data) return
    const rows = [['Metric', 'Value']]
    rows.push(['Reactions', String(data.totalReactions)])
    rows.push(['Comments', String(data.totalComments)])
    rows.push(['Boosts', String(data.totalBoosts)])
    rows.push(['Votes', String(data.totalVotes)])
    rows.push(['Reactions/Nod', String(data.reactionsPerNod)])
    rows.push(['Comments/Nod', String(data.commentsPerNod)])
    rows.push(['Boosts/Nod', String(data.boostsPerNod)])
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'engagement-breakdown.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const chartData = data?.weeklyEngagement.map((w) => ({
    week: formatShortDate(w.week_start),
    Reactions: w.reactions,
    Comments: w.comments,
    Boosts: w.boosts,
  })) ?? []

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Zap className="size-4 text-brand" />
          Engagement Breakdown
        </h2>
        {data && (data.totalReactions > 0 || data.totalComments > 0) && (
          <button
            type="button"
            onClick={downloadCSV}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Download as CSV"
          >
            <Download className="size-3" />
            CSV
          </button>
        )}
      </div>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : data.totalReactions === 0 && data.totalComments === 0 && data.totalBoosts === 0 ? (
          <SectionEmptyState label="engagement" />
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Reactions" value={data.totalReactions} subtitle={`${data.uniqueReactors} unique`} dotColor="brand" />
          <StatCard label="Comments" value={data.totalComments} subtitle={`${data.uniqueCommenters} unique`} dotColor="blue" />
          <StatCard label="Boosts" value={data.totalBoosts} subtitle={`${data.boostPointsTotal} pts`} dotColor="amber" />
          <StatCard label="Votes" value={data.totalVotes} subtitle={`${data.uniqueVoters} unique`} dotColor="green" />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg bg-muted/40 px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">Reactions / Nod</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{data.reactionsPerNod}</p>
          </div>
          <div className="rounded-lg bg-muted/40 px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">Comments / Nod</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{data.commentsPerNod}</p>
          </div>
          <div className="rounded-lg bg-muted/40 px-4 py-3">
            <p className="text-[11px] font-medium text-muted-foreground">Boosts / Nod</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-foreground">{data.boostsPerNod}</p>
          </div>
        </div>

        {chartData.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">Weekly Engagement by Type</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
                <XAxis dataKey="week" tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={CHART_DEFAULTS.tooltipStyle} cursor={{ fill: 'rgba(0,0,0,0.04)' }} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Reactions" stackId="a" fill={CHART_COLORS.brand} radius={[0, 0, 0, 0]} animationDuration={CHART_DEFAULTS.animationDuration} />
                <Bar dataKey="Comments" stackId="a" fill={CHART_COLORS.blue} radius={[0, 0, 0, 0]} animationDuration={CHART_DEFAULTS.animationDuration} />
                <Bar dataKey="Boosts" stackId="a" fill={CHART_COLORS.amber} radius={CHART_DEFAULTS.barRadius} animationDuration={CHART_DEFAULTS.animationDuration} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
        </>
        )}
      </div>
    </Card>
  )
}

// ── Points Over Time ────────────────────────────────────────────────────

type PointsTimelineData = Awaited<ReturnType<typeof getPointsTimeline>>

function PointsTimelineSection({ slug, dateRange, departmentId, teamId, active }: LazyProps) {
  const [data, setData] = useState<PointsTimelineData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return
    setLoading(true)
    getPointsTimeline({ data: { slug, dateRange, departmentId, teamId } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, departmentId, teamId, data])

  const chartData = data?.data.map((d) => ({
    period: new Date(d.period_start).toLocaleDateString('en-US', {
      month: 'short',
      day: data.granularity === 'weekly' ? 'numeric' : undefined,
    }),
    Issued: Math.abs(d.points_issued),
    Given: Math.abs(d.points_given),
    Redeemed: Math.abs(d.points_redeemed),
    Net: d.net_change,
  })) ?? []

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Coins className="size-4 text-brand" />
        Points Over Time
      </h2>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : chartData.length > 0 ? (
          <div>
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              {data.granularity === 'weekly' ? 'Weekly' : 'Monthly'} Points Activity
            </p>
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={CHART_DEFAULTS.tooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line type="monotone" dataKey="Issued" stroke={CHART_COLORS.emerald} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Given" stroke={CHART_COLORS.blue} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Redeemed" stroke={CHART_COLORS.amber} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="Net" stroke={CHART_COLORS.brand} strokeWidth={2} strokeDasharray="4 4" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <SectionEmptyState label="points timeline" />
        )}
      </div>
    </Card>
  )
}

// ── Manager Effectiveness ──────────────────────────────────────────────

type ManagerEffectivenessData = Awaited<ReturnType<typeof getManagerEffectiveness>>

function ManagerEffectivenessSection({
  slug,
  dateRange,
  deptList,
  active,
}: {
  slug: string
  dateRange: DateRange
  deptList: { id: string; name: string }[]
  active: boolean
}) {
  const [data, setData] = useState<ManagerEffectivenessData | null>(null)
  const [loading, setLoading] = useState(false)
  const [valueTrends, setValueTrends] = useState<Awaited<ReturnType<typeof getValueTrendsByDepartment>> | null>(null)
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(null)
  const [loadingTrends, setLoadingTrends] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return

    setLoading(true)
    getManagerEffectiveness({ data: { slug } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, data])

  async function handleDeptClick(departmentId: string) {
    if (selectedDeptId === departmentId) {
      setSelectedDeptId(null)
      setValueTrends(null)
      return
    }
    setSelectedDeptId(departmentId)
    setLoadingTrends(true)
    try {
      const result = await getValueTrendsByDepartment({ data: { slug, dateRange, departmentId } })
      setValueTrends(result)
    } catch {
      setValueTrends(null)
    } finally {
      setLoadingTrends(false)
    }
  }

  const scoreColor = (score: number, avg: number) =>
    score >= avg + 10 ? 'text-emerald-600' : score <= avg - 10 ? 'text-red-500' : 'text-foreground'

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <UserCheck className="size-4 text-brand" />
        Manager Effectiveness
      </h2>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : data && data.managers.length > 0 ? (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Manager</th>
                    <th className="px-3 py-2 text-right font-medium">Reports</th>
                    <th className="px-3 py-2 text-right font-medium">Frequency</th>
                    <th className="px-3 py-2 text-right font-medium">Team Part.</th>
                    <th className="px-3 py-2 text-right font-medium">Team Eng.</th>
                    <th className="px-3 py-2 text-right font-medium">Equity</th>
                    <th className="px-3 py-2 text-right font-medium">Score</th>
                    <th className="px-3 py-2 text-right font-medium">Trend</th>
                  </tr>
                </thead>
                <tbody>
                  {data.orgAverage !== null && (
                    <tr className="border-b border-brand/20 bg-brand/5 font-medium">
                      <td className="px-3 py-2 text-foreground">Org Average</td>
                      <td className="px-3 py-2 text-right">—</td>
                      <td className="px-3 py-2 text-right">—</td>
                      <td className="px-3 py-2 text-right">—</td>
                      <td className="px-3 py-2 text-right">—</td>
                      <td className="px-3 py-2 text-right">—</td>
                      <td className="px-3 py-2 text-right">{data.orgAverage}</td>
                      <td className="px-3 py-2 text-right">—</td>
                    </tr>
                  )}
                  {data.managers.map((m) => (
                    <tr key={m.managerId} className="border-b border-border/50 transition-colors hover:bg-muted/50">
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Avatar src={m.managerImage} name={m.managerName} size="xs" />
                          <span className="font-medium text-foreground">{m.managerName ?? 'Unknown'}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right">{m.directReports}</td>
                      <td className={cn('px-3 py-2 text-right font-medium', scoreColor(m.recognitionFrequency, data.orgAverage ?? 50))}>
                        {m.recognitionFrequency}
                      </td>
                      <td className={cn('px-3 py-2 text-right font-medium', scoreColor(m.teamParticipation, data.orgAverage ?? 50))}>
                        {m.teamParticipation}%
                      </td>
                      <td className={cn('px-3 py-2 text-right font-medium', scoreColor(m.teamEngagement, data.orgAverage ?? 50))}>
                        {m.teamEngagement}
                      </td>
                      <td className={cn('px-3 py-2 text-right font-medium', scoreColor(m.recognitionEquity, data.orgAverage ?? 50))}>
                        {m.recognitionEquity}
                      </td>
                      <td className={cn('px-3 py-2 text-right font-bold', scoreColor(m.overallScore, data.orgAverage ?? 50))}>
                        {m.overallScore}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {m.trend > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-600">
                            <TrendingUp className="size-3" />+{m.trend}
                          </span>
                        ) : m.trend < 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-red-500">
                            <TrendingDown className="size-3" />{m.trend}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="text-[10px] text-muted-foreground">
              Score components: Recognition Frequency (25%), Team Participation (25%), Team Engagement (30%), Recognition Equity (20%). Trend compares nods sent to reports vs prior 30 days.
            </p>
          </>
        ) : data ? (
          <SectionEmptyState label="manager effectiveness" />
        ) : null}

        {deptList.length > 0 && (
          <div className="border-t border-border pt-4">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Value Trends by Department</p>
            <div className="flex flex-wrap gap-1.5">
              {deptList.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => handleDeptClick(d.id)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors',
                    selectedDeptId === d.id
                      ? 'bg-brand text-white'
                      : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                >
                  {d.name}
                </button>
              ))}
            </div>

            {loadingTrends && (
              <div className="mt-3">
                <Skeleton className="h-[200px] w-full rounded" />
              </div>
            )}

            {!loadingTrends && valueTrends && valueTrends.weeks.length > 0 && (
              <div className="mt-3">
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={valueTrends.weeks} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
                    <XAxis
                      dataKey="week"
                      tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={CHART_DEFAULTS.tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                    {valueTrends.values.map((v, i) => (
                      <Area
                        key={v.id}
                        type="monotone"
                        dataKey={v.name}
                        stackId="1"
                        fill={v.color || VALUE_PALETTE[i % VALUE_PALETTE.length]}
                        stroke={v.color || VALUE_PALETTE[i % VALUE_PALETTE.length]}
                        fillOpacity={0.6}
                        animationDuration={CHART_DEFAULTS.animationDuration}
                      />
                    ))}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}

            {!loadingTrends && valueTrends && valueTrends.weeks.length === 0 && (
              <div className="mt-3">
                <SectionEmptyState label="value trends for this department" />
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  )
}

// ── Cross-Department Recognition Flow ──────────────────────────────────

type CrossDeptFlowData = Awaited<ReturnType<typeof getCrossDepartmentFlow>>

function CrossDeptFlowSection({
  slug,
  dateRange,
  departmentId,
  teamId,
  includeIntra,
  onToggleIntra,
  active,
}: LazyProps & {
  includeIntra: boolean
  onToggleIntra: () => void
}) {
  const [data, setData] = useState<CrossDeptFlowData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return
    setLoading(true)
    getCrossDepartmentFlow({ data: { slug, dateRange, departmentId, teamId } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, departmentId, teamId, data])

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Network className="size-4 text-brand" />
        Cross-Department Recognition
      </h2>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : data.flows.length === 0 ? (
          <SectionEmptyState label="cross-department recognition" />
        ) : (
        <>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard label="Cross-Dept Nods" value={data.totalCrossDept} dotColor="brand" />
          <StatCard label="Intra-Dept Nods" value={data.totalIntraDept} dotColor="blue" />
          <StatCard
            label="Cross-Dept %"
            value={data.totalCrossDept + data.totalIntraDept > 0
              ? `${Math.round((data.totalCrossDept / (data.totalCrossDept + data.totalIntraDept)) * 100)}%`
              : '0%'}
            dotColor="green"
          />
        </div>

        <DeptFlowChart
          flows={data.flows}
          crossFlows={data.crossFlows}
          intraFlows={data.intraFlows}
          includeIntra={includeIntra}
          onToggleIntra={onToggleIntra}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          {data.mostConnected.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Most Connected</p>
              <div className="space-y-1.5">
                {data.mostConnected.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <span className="truncate text-foreground">{d.name}</span>
                    <span className="font-medium text-muted-foreground">{d.count} nods</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {data.mostIsolated.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-muted-foreground">Most Isolated</p>
              <div className="space-y-1.5">
                {data.mostIsolated.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <span className="truncate text-foreground">{d.name}</span>
                    <span className="font-medium text-muted-foreground">{d.count} nods</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        </>
        )}
      </div>
    </Card>
  )
}

// ── Team Comparison ────────────────────────────────────────────────────

type TeamComparisonData = Awaited<ReturnType<typeof getTeamComparison>>

type SortKey = 'name' | 'members' | 'nodsSent' | 'nodsReceived' | 'participationRate' | 'engagementRate'

function TeamComparisonSection({
  slug,
  dateRange,
  departmentId,
  teamId,
  onDepartmentClick,
  active,
}: LazyProps & {
  onDepartmentClick: (groupId: string) => void
}) {
  const [data, setData] = useState<TeamComparisonData | null>(null)
  const [loading, setLoading] = useState(false)
  const [mode, setMode] = useState<'departments' | 'teams'>('departments')
  const [sortKey, setSortKey] = useState<SortKey>('nodsSent')
  const [sortAsc, setSortAsc] = useState(false)

  useEffect(() => {
    if (!active) return
    setLoading(true)
    getTeamComparison({ data: { slug, dateRange, departmentId, teamId, mode } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, departmentId, teamId, mode])

  const sorted = useMemo(() => {
    if (!data) return []
    const rows = [...data.groups]
    rows.sort((a, b) => {
      const aVal = a[sortKey]
      const bVal = b[sortKey]
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal)
      }
      return sortAsc ? (aVal as number) - (bVal as number) : (bVal as number) - (aVal as number)
    })
    return rows
  }, [data?.groups, sortKey, sortAsc])

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortAsc(!sortAsc)
    } else {
      setSortKey(key)
      setSortAsc(false)
    }
  }

  const SortHeader = ({ label, field }: { label: string; field: SortKey }) => (
    <th
      className="cursor-pointer px-3 py-2 text-right font-medium select-none"
      onClick={() => handleSort(field)}
    >
      <span className="inline-flex items-center gap-1">
        {label}
        {sortKey === field && (
          <ArrowUpDown className="size-3 text-brand" />
        )}
      </span>
    </th>
  )

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <BarChart3 className="size-4 text-brand" />
        Team Comparison
      </h2>

      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('departments')}
            className={cn(
              'rounded-lg px-3 py-1 text-xs font-medium transition-colors',
              mode === 'departments'
                ? 'bg-brand text-white'
                : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            Departments
          </button>
          <button
            type="button"
            onClick={() => setMode('teams')}
            className={cn(
              'rounded-lg px-3 py-1 text-xs font-medium transition-colors',
              mode === 'teams'
                ? 'bg-brand text-white'
                : 'bg-muted text-muted-foreground hover:text-foreground',
            )}
          >
            Teams
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : data.groups.length === 0 ? (
          <SectionEmptyState label="team comparison" />
        ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th
                  className="cursor-pointer px-3 py-2 font-medium select-none"
                  onClick={() => handleSort('name')}
                >
                  <span className="inline-flex items-center gap-1">
                    {mode === 'departments' ? 'Department' : 'Team'}
                    {sortKey === 'name' && <ArrowUpDown className="size-3 text-brand" />}
                  </span>
                </th>
                <SortHeader label="Members" field="members" />
                <SortHeader label="Sent" field="nodsSent" />
                <SortHeader label="Received" field="nodsReceived" />
                <SortHeader label="Participation" field="participationRate" />
                <SortHeader label="Engagement" field="engagementRate" />
                <th className="px-3 py-2 text-right font-medium">Top Value</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-brand/20 bg-brand/5 font-medium">
                <td className="px-3 py-2 text-foreground">Org Average</td>
                <td className="px-3 py-2 text-right">{data!.orgAverage.members}</td>
                <td className="px-3 py-2 text-right">{data!.orgAverage.nodsSentPerMember}/m</td>
                <td className="px-3 py-2 text-right">{data!.orgAverage.nodsReceivedPerMember}/m</td>
                <td className="px-3 py-2 text-right">{data!.orgAverage.participationRate}%</td>
                <td className="px-3 py-2 text-right">{data!.orgAverage.engagementRate}</td>
                <td className="px-3 py-2 text-right">—</td>
              </tr>
              {sorted.map((g) => {
                const aboveAvgParticipation = g.participationRate >= data!.orgAverage.participationRate
                const aboveAvgEngagement = g.engagementRate >= data!.orgAverage.engagementRate
                return (
                  <tr
                    key={g.id}
                    className={cn(
                      'border-b border-border/50 transition-colors',
                      mode === 'departments' && 'cursor-pointer hover:bg-muted/50',
                    )}
                    onClick={() => mode === 'departments' && onDepartmentClick(g.id)}
                  >
                    <td className="px-3 py-2 font-medium text-foreground">{g.name}</td>
                    <td className="px-3 py-2 text-right">{g.members}</td>
                    <td className="px-3 py-2 text-right">
                      {g.nodsSent} <span className="text-muted-foreground">({g.nodsSentPerMember}/m)</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {g.nodsReceived} <span className="text-muted-foreground">({g.nodsReceivedPerMember}/m)</span>
                    </td>
                    <td className={cn('px-3 py-2 text-right font-medium', aboveAvgParticipation ? 'text-emerald-600' : 'text-red-500')}>
                      {g.participationRate}%
                    </td>
                    <td className={cn('px-3 py-2 text-right font-medium', aboveAvgEngagement ? 'text-emerald-600' : 'text-red-500')}>
                      {g.engagementRate}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {g.topValueEmoji && <span className="mr-1">{g.topValueEmoji}</span>}
                      {g.topValue ?? '—'}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        )}
      </div>
    </Card>
  )
}

// ── Bonus Analytics ───────────────────────────────────────────────────

type BonusData = Awaited<ReturnType<typeof getBonusAnalytics>>

function BonusAnalyticsSection({ slug, dateRange, active }: { slug: string; dateRange: DateRange; active: boolean }) {
  const [data, setData] = useState<BonusData | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!active) return
    if (data) return
    setLoading(true)
    getBonusAnalytics({ data: { slug, dateRange } })
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [active, slug, dateRange, data])

  return (
    <Card className="p-5">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
        <Zap className="size-4 text-amber-500" />
        Bonus Analytics
      </h2>

      <div className="space-y-5">
        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded" />
            ))}
          </div>
        ) : !data ? null : data.totalBonuses === 0 ? (
          <SectionEmptyState label="bonus" />
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <StatCard label="Bonuses Given" value={data.totalBonuses} dotColor="amber" />
              <StatCard label="Points Distributed" value={data.totalPoints} dotColor="brand" />
              <StatCard label="Avg Bonus" value={data.avgBonus} subtitle="pts" dotColor="blue" />
              <StatCard label="Givers" value={data.uniqueGivers} dotColor="green" />
              <StatCard label="Recipients" value={data.uniqueRecipients} dotColor="red" />
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {data.topGivers.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Top Givers</p>
                  <div className="space-y-1.5">
                    {data.topGivers.map((g, i) => (
                      <div key={g.memberId} className="flex items-center gap-2">
                        <span className="w-4 text-right text-[10px] font-medium tabular-nums text-muted-foreground">
                          {i + 1}
                        </span>
                        <Avatar src={g.image} name={g.name} size="xs" />
                        <span className="flex-1 truncate text-xs text-foreground">{g.name}</span>
                        <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                          {g.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {data.topRecipients.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-medium text-muted-foreground">Top Recipients</p>
                  <div className="space-y-1.5">
                    {data.topRecipients.map((r, i) => (
                      <div key={r.memberId} className="flex items-center gap-2">
                        <span className="w-4 text-right text-[10px] font-medium tabular-nums text-muted-foreground">
                          {i + 1}
                        </span>
                        <Avatar src={r.image} name={r.name} size="xs" />
                        <span className="flex-1 truncate text-xs text-foreground">{r.name}</span>
                        <span className="text-[10px] font-medium tabular-nums text-muted-foreground">
                          {r.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </Card>
  )
}
