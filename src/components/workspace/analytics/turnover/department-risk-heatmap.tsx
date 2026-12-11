import { Download } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type DeptRow = {
  departmentId: string
  departmentName: string
  headcount: number
  departures: number
  turnoverRate: number
  avgEngagementScore: number
  atRiskCount: number
}

function getRiskColor(turnoverRate: number, avgScore: number): string {
  if (turnoverRate > 15 || avgScore < 30) return 'bg-destructive-soft border-destructive/30'
  if (turnoverRate > 8 || avgScore < 50) return 'bg-warning-soft border-warning/30'
  return 'bg-success-soft border-success/30'
}

function getRiskDot(turnoverRate: number, avgScore: number): string {
  if (turnoverRate > 15 || avgScore < 30) return 'bg-destructive'
  if (turnoverRate > 8 || avgScore < 50) return 'bg-warning'
  return 'bg-success'
}

export function DepartmentRiskHeatmap({
  data,
  onExport,
}: {
  data: DeptRow[]
  onExport?: () => void
}) {
  if (data.length === 0) {
    return (
      <Card className="p-5">
        <h3 className="mb-4 text-body font-semibold text-foreground">
          Department Risk Map
        </h3>
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-caption text-muted-foreground">No department data</p>
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">
          Department Risk Map
        </h3>
        {onExport && (
          <button
            type="button"
            onClick={onExport}
            className="flex items-center gap-1 rounded-md px-2 py-1 text-micro font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            title="Download as CSV"
          >
            <Download className="size-3" />
            CSV
          </button>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {data.map((dept) => (
          <div
            key={dept.departmentId}
            className={cn(
              'rounded-lg border px-4 py-3 transition-colors',
              getRiskColor(dept.turnoverRate, dept.avgEngagementScore),
            )}
          >
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  getRiskDot(dept.turnoverRate, dept.avgEngagementScore),
                )}
              />
              <span className="truncate text-body font-medium text-foreground">
                {dept.departmentName}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-title-sm font-semibold tabular-nums text-foreground">
                  {dept.headcount}
                </p>
                <p className="text-micro text-muted-foreground">Members</p>
              </div>
              <div>
                <p className="text-title-sm font-semibold tabular-nums text-foreground">
                  {dept.turnoverRate}%
                </p>
                <p className="text-micro text-muted-foreground">Turnover</p>
              </div>
              <div>
                <p className="text-title-sm font-semibold tabular-nums text-foreground">
                  {dept.avgEngagementScore}
                </p>
                <p className="text-micro text-muted-foreground">Eng. Score</p>
              </div>
            </div>
            {dept.atRiskCount > 0 && (
              <p className="mt-1.5 text-micro font-medium text-warning-strong">
                {dept.atRiskCount} at risk
              </p>
            )}
          </div>
        ))}
      </div>
    </Card>
  )
}
