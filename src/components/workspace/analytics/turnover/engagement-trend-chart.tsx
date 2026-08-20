import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { Card } from '@/components/ui/card'
import { CHART_DEFAULTS } from '@/components/ui/chart-config'

const TIER_COLORS = {
  thriving: '#10b981',
  healthy: '#3b82f6',
  cooling: '#f59e0b',
  atRisk: '#f97316',
  disengaged: '#ef4444',
}

export function EngagementTrendChart({
  data,
}: {
  data: {
    weeklyAvgScore: Array<{ week: string; avgScore: number; memberCount: number }>
    tierBreakdown: Array<{
      week: string
      thriving: number
      healthy: number
      cooling: number
      atRisk: number
      disengaged: number
    }>
  }
}) {
  const trendData = data.weeklyAvgScore.map((w) => ({
    week: new Date(w.week + 'T00:00:00Z').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    'Avg Score': w.avgScore,
  }))

  const tierData = data.tierBreakdown.map((w) => ({
    week: new Date(w.week + 'T00:00:00Z').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    }),
    Thriving: w.thriving,
    Healthy: w.healthy,
    Cooling: w.cooling,
    'At Risk': w.atRisk,
    Disengaged: w.disengaged,
  }))

  if (trendData.length === 0) {
    return (
      <Card className="p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Engagement Trend (12 Weeks)
        </h3>
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-xs text-muted-foreground">No engagement data yet</p>
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-5">
      <h3 className="mb-4 text-sm font-semibold text-foreground">
        Engagement Trend (12 Weeks)
      </h3>

      <div className="mb-6">
        <p className="mb-2 text-[11px] font-medium text-muted-foreground">Average Score</p>
        <ResponsiveContainer width="100%" height={140}>
          <AreaChart data={trendData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
            <XAxis
              dataKey="week"
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={CHART_DEFAULTS.tooltipStyle} />
            <Area
              type="monotone"
              dataKey="Avg Score"
              fill="rgba(59, 130, 246, 0.15)"
              stroke="#3b82f6"
              fillOpacity={0.4}
              animationDuration={CHART_DEFAULTS.animationDuration}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {tierData.length > 0 && (
        <div>
          <p className="mb-2 text-[11px] font-medium text-muted-foreground">Tier Breakdown</p>
          <ResponsiveContainer width="100%" height={160}>
            <AreaChart data={tierData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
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
              <Area type="monotone" dataKey="Thriving" stackId="1" fill={TIER_COLORS.thriving} stroke={TIER_COLORS.thriving} fillOpacity={0.6} animationDuration={CHART_DEFAULTS.animationDuration} />
              <Area type="monotone" dataKey="Healthy" stackId="1" fill={TIER_COLORS.healthy} stroke={TIER_COLORS.healthy} fillOpacity={0.6} animationDuration={CHART_DEFAULTS.animationDuration} />
              <Area type="monotone" dataKey="Cooling" stackId="1" fill={TIER_COLORS.cooling} stroke={TIER_COLORS.cooling} fillOpacity={0.6} animationDuration={CHART_DEFAULTS.animationDuration} />
              <Area type="monotone" dataKey="At Risk" stackId="1" fill={TIER_COLORS.atRisk} stroke={TIER_COLORS.atRisk} fillOpacity={0.6} animationDuration={CHART_DEFAULTS.animationDuration} />
              <Area type="monotone" dataKey="Disengaged" stackId="1" fill={TIER_COLORS.disengaged} stroke={TIER_COLORS.disengaged} fillOpacity={0.6} animationDuration={CHART_DEFAULTS.animationDuration} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  )
}
