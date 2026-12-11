import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { StatCard } from '@/components/workspace/stat-card'
import { cn } from '@/lib/utils'

type Benchmarks = {
  turnoverRateDelta: number
  engagementDelta: number
  departureDelta: number
} | null

function DeltaBadge({ delta, inverted }: { delta: number; inverted?: boolean }) {
  if (delta === 0) {
    return (
      <span className="inline-flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-micro font-medium text-muted-foreground">
        <Minus className="size-2.5" />
        0
      </span>
    )
  }

  const isPositive = delta > 0
  const isGood = inverted ? !isPositive : isPositive
  const Icon = isPositive ? TrendingUp : TrendingDown

  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-micro font-medium',
        isGood ? 'bg-success-soft text-success-strong' : 'bg-destructive-soft text-destructive-strong',
      )}
    >
      <Icon className="size-2.5" />
      {isPositive ? '+' : ''}{delta}
    </span>
  )
}

export function TurnoverOverviewStats({
  data,
  benchmarks,
}: {
  data: {
    totalDepartures: number
    turnoverRate: number
    avgTenureMonths: number
    voluntaryRate: number
  }
  benchmarks?: Benchmarks
}) {
  const tenureDisplay =
    data.avgTenureMonths >= 12
      ? `${(data.avgTenureMonths / 12).toFixed(1)}y`
      : `${data.avgTenureMonths}mo`

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="relative">
        <StatCard
          value={data.totalDepartures}
          label="Departures"
          dotColor="red"
          subtitle={benchmarks ? 'vs last quarter' : undefined}
        />
        {benchmarks && (
          <div className="absolute right-3 top-3">
            <DeltaBadge delta={benchmarks.departureDelta} inverted />
          </div>
        )}
      </div>
      <div className="relative">
        <StatCard
          value={`${data.turnoverRate}%`}
          label="Turnover Rate"
          dotColor="amber"
          subtitle={benchmarks ? 'vs last quarter' : undefined}
        />
        {benchmarks && (
          <div className="absolute right-3 top-3">
            <DeltaBadge delta={benchmarks.turnoverRateDelta} inverted />
          </div>
        )}
      </div>
      <StatCard
        value={tenureDisplay}
        label="Avg Tenure"
        dotColor="blue"
      />
      <StatCard
        value={`${data.voluntaryRate}%`}
        label="Voluntary"
        dotColor="brand"
      />
    </div>
  )
}
