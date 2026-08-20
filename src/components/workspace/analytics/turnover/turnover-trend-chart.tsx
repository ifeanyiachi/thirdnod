import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { Download } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { CHART_COLORS, CHART_DEFAULTS } from '@/components/ui/chart-config'

type MonthlyData = {
  month: string
  departures: number
  headcount: number
  rate: number
}

export function TurnoverTrendChart({
  data,
  onExport,
}: {
  data: MonthlyData[]
  onExport?: () => void
}) {
  const chartData = data.map((d) => ({
    month: d.month,
    Departures: d.departures,
    'Rate %': d.rate,
  }))

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">
          Turnover Trend (12 Months)
        </h3>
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
      {data.length === 0 ? (
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-xs text-muted-foreground">No departure data yet</p>
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={chartData} margin={{ top: 8, right: 4, bottom: 0, left: -20 }}>
            <XAxis
              dataKey="month"
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="left"
              allowDecimals={false}
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              unit="%"
              tick={{ fontSize: 10, fill: 'var(--color-muted-foreground)' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip contentStyle={CHART_DEFAULTS.tooltipStyle} />
            <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
            <Area
              yAxisId="left"
              type="monotone"
              dataKey="Departures"
              fill={CHART_COLORS.brandLight}
              stroke={CHART_COLORS.brand}
              fillOpacity={0.4}
              animationDuration={CHART_DEFAULTS.animationDuration}
            />
            <Area
              yAxisId="right"
              type="monotone"
              dataKey="Rate %"
              fill="rgba(59, 130, 246, 0.15)"
              stroke={CHART_COLORS.blue}
              fillOpacity={0.3}
              strokeDasharray="4 4"
              animationDuration={CHART_DEFAULTS.animationDuration}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}
    </Card>
  )
}
