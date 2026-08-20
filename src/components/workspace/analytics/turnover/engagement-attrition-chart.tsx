import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { Card } from '@/components/ui/card'
import { CHART_DEFAULTS } from '@/components/ui/chart-config'

const TIER_COLORS: Record<string, string> = {
  thriving: '#10b981',
  healthy: '#3b82f6',
  cooling: '#f59e0b',
  at_risk: '#f97316',
  disengaged: '#ef4444',
}

const TIER_LABELS: Record<string, string> = {
  thriving: 'Thriving',
  healthy: 'Healthy',
  cooling: 'Cooling',
  at_risk: 'At Risk',
  disengaged: 'Disengaged',
}

export function EngagementAttritionChart({
  data,
}: {
  data: {
    departedByTier: Array<{ tier: string; count: number; percentage: number }>
    avgScoreBeforeDeparture: number
    avgScoreActiveMember: number
    correlationInsight: string
  }
}) {
  const chartData = data.departedByTier.map((t) => ({
    name: TIER_LABELS[t.tier] ?? t.tier,
    count: t.count,
    percentage: t.percentage,
    tier: t.tier,
  }))

  const hasData = data.departedByTier.length > 0 && data.departedByTier.some((t) => t.count > 0)

  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-semibold text-foreground">
        Engagement & Attrition
      </h3>
      <p className="mb-4 text-[11px] text-muted-foreground">
        Pre-departure engagement tier of departed members
      </p>

      {!hasData ? (
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-xs text-muted-foreground">
            Not enough departure data yet
          </p>
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
              <XAxis
                dataKey="name"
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
                formatter={(value, _name, props) => [
                  `${value} (${(props.payload as { percentage: number }).percentage}%)`,
                  'Departed',
                ]}
                cursor={{ fill: 'rgba(0,0,0,0.04)' }}
              />
              <Bar
                dataKey="count"
                radius={CHART_DEFAULTS.barRadius}
                animationDuration={CHART_DEFAULTS.animationDuration}
              >
                {chartData.map((entry) => (
                  <Cell
                    key={entry.tier}
                    fill={TIER_COLORS[entry.tier] ?? '#a1a1aa'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>

          <div className="mt-4 space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Avg score before departure</span>
              <span className="font-medium tabular-nums text-foreground">
                {data.avgScoreBeforeDeparture}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Avg score active members</span>
              <span className="font-medium tabular-nums text-foreground">
                {data.avgScoreActiveMember}
              </span>
            </div>
          </div>

          {data.correlationInsight && (
            <div className="mt-3 rounded-lg bg-blue-50 px-4 py-3">
              <p className="text-xs text-blue-800">{data.correlationInsight}</p>
            </div>
          )}
        </>
      )}
    </Card>
  )
}
