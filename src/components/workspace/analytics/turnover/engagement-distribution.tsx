import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts'
import { AlertTriangle, Lightbulb } from 'lucide-react'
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

const TIER_RECOMMENDATIONS: Record<string, string> = {
  cooling: 'Consider 1:1 check-ins or peer recognition nudges for these members.',
  at_risk: 'Schedule stay interviews. Check if these members have received recognition recently.',
  disengaged: 'Urgent: these members have had minimal engagement activity. Immediate outreach recommended.',
}

type Prediction = {
  tier: string
  departureProbability: number | null
  avgTenureAtDeparture: number | null
}

export function EngagementDistribution({
  data,
  predictions,
}: {
  data: {
    tiers: Array<{ tier: string; count: number; percentage: number }>
    atRiskCount: number
    declineCount: number
    avgScore: number
    scoreDistribution: Array<{ range: string; count: number }>
  }
  predictions?: { hasSufficientData: boolean; predictions: Prediction[] } | null
}) {
  const predMap = new Map(
    predictions?.predictions.map((p) => [p.tier, p]) ?? [],
  )

  const chartData = data.tiers.map((t) => ({
    name: TIER_LABELS[t.tier] ?? t.tier,
    count: t.count,
    percentage: t.percentage,
    tier: t.tier,
  }))

  const actionableTiers = data.tiers.filter(
    (t) => (t.tier === 'cooling' || t.tier === 'at_risk' || t.tier === 'disengaged') && t.count > 0,
  )

  return (
    <Card className="p-5">
      <h3 className="mb-1 text-sm font-semibold text-foreground">
        Engagement Distribution
      </h3>
      <p className="mb-4 text-xs text-muted-foreground">
        Avg score: <span className="font-medium text-foreground">{data.avgScore}</span>
      </p>

      {chartData.length === 0 ? (
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-xs text-muted-foreground">No engagement data yet</p>
        </div>
      ) : (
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
              formatter={(value, _name, props) => {
                const payload = props.payload as { percentage: number; tier: string }
                const pred = predMap.get(payload.tier)
                const lines = [`${value} (${payload.percentage}%)`]
                if (pred?.departureProbability != null) {
                  lines.push(`Departure risk: ${pred.departureProbability}%`)
                }
                return [lines.join('\n'), 'Members']
              }}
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
      )}

      {predictions?.hasSufficientData && (
        <div className="mt-3 space-y-1">
          {predictions.predictions
            .filter((p) => p.departureProbability != null && p.departureProbability > 0)
            .sort((a, b) => (b.departureProbability ?? 0) - (a.departureProbability ?? 0))
            .slice(0, 3)
            .map((p) => (
              <div
                key={p.tier}
                className="flex items-center justify-between rounded bg-muted/40 px-3 py-1.5 text-[11px]"
              >
                <span className="font-medium text-foreground">
                  {TIER_LABELS[p.tier] ?? p.tier}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {p.departureProbability}% departure risk
                  {p.avgTenureAtDeparture != null && ` · avg ${p.avgTenureAtDeparture}mo tenure`}
                </span>
              </div>
            ))}
        </div>
      )}

      {(data.atRiskCount > 0 || data.declineCount > 0) && (
        <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
          <p className="text-xs text-amber-800">
            {data.atRiskCount > 0 && (
              <span>
                <strong>{data.atRiskCount}</strong> member{data.atRiskCount !== 1 ? 's' : ''} at risk or disengaged.{' '}
              </span>
            )}
            {data.declineCount > 0 && (
              <span>
                <strong>{data.declineCount}</strong> showing active decline.
              </span>
            )}
          </p>
        </div>
      )}

      {actionableTiers.length > 0 && (
        <div className="mt-3 space-y-2">
          {actionableTiers.map((t) => {
            const rec = TIER_RECOMMENDATIONS[t.tier]
            if (!rec) return null
            return (
              <div
                key={t.tier}
                className="flex items-start gap-2 rounded-lg bg-blue-50 px-3 py-2"
              >
                <Lightbulb className="mt-0.5 size-3 shrink-0 text-blue-600" />
                <p className="text-[11px] text-blue-800">
                  <strong>{TIER_LABELS[t.tier]}:</strong> {rec}
                </p>
              </div>
            )
          })}
        </div>
      )}
    </Card>
  )
}
