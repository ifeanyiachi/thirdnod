import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { Card } from '@/components/ui/card'
import { CHART_COLORS, CHART_DEFAULTS, CHART_TEXT } from '@/components/ui/chart-config'

type TenureBucket = {
  bucket: string
  headcount: number
  departures: number
  turnoverRate: number
  avgEngagementScore: number
}

export function TenureRiskChart({ data }: { data: TenureBucket[] }) {
  if (data.length === 0) {
    return (
      <Card className="p-5">
        <h3 className="mb-4 text-body font-semibold text-foreground">
          Tenure Risk Analysis
        </h3>
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-caption text-muted-foreground">No tenure data</p>
        </div>
      </Card>
    )
  }

  const chartData = data.map((d) => ({
    name: d.bucket,
    'Turnover %': d.turnoverRate,
    'Eng. Score': d.avgEngagementScore,
    headcount: d.headcount,
    departures: d.departures,
  }))

  return (
    <Card className="p-5">
      <h3 className="mb-4 text-body font-semibold text-foreground">
        Tenure Risk Analysis
      </h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
          <XAxis
            dataKey="name"
            tick={CHART_TEXT.axisTick}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={CHART_TEXT.axisTick}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={CHART_DEFAULTS.tooltipStyle}
            cursor={{ fill: 'rgba(0,0,0,0.04)' }}
          />
          <Legend wrapperStyle={{ ...CHART_TEXT.legend, paddingTop: '8px' }} />
          <Bar
            dataKey="Turnover %"
            fill={CHART_COLORS.brand}
            radius={CHART_DEFAULTS.barRadius}
            animationDuration={CHART_DEFAULTS.animationDuration}
          />
          <Bar
            dataKey="Eng. Score"
            fill={CHART_COLORS.blue}
            radius={CHART_DEFAULTS.barRadius}
            animationDuration={CHART_DEFAULTS.animationDuration}
          />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  )
}
