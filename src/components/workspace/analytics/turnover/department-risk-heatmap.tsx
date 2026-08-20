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
  if (turnoverRate > 15 || avgScore < 30) return 'bg-red-100 border-red-200'
  if (turnoverRate > 8 || avgScore < 50) return 'bg-amber-50 border-amber-200'
  return 'bg-emerald-50 border-emerald-200'
}

function getRiskDot(turnoverRate: number, avgScore: number): string {
  if (turnoverRate > 15 || avgScore < 30) return 'bg-red-500'
  if (turnoverRate > 8 || avgScore < 50) return 'bg-amber-500'
  return 'bg-emerald-500'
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
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Department Risk Map
        </h3>
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-xs text-muted-foreground">No department data</p>
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">
          Department Risk Map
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
              <span className="truncate text-sm font-medium text-foreground">
                {dept.departmentName}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-center">
              <div>
                <p className="text-lg font-semibold tabular-nums text-foreground">
                  {dept.headcount}
                </p>
                <p className="text-[10px] text-muted-foreground">Members</p>
              </div>
              <div>
                <p className="text-lg font-semibold tabular-nums text-foreground">
                  {dept.turnoverRate}%
                </p>
                <p className="text-[10px] text-muted-foreground">Turnover</p>
              </div>
              <div>
                <p className="text-lg font-semibold tabular-nums text-foreground">
                  {dept.avgEngagementScore}
                </p>
                <p className="text-[10px] text-muted-foreground">Eng. Score</p>
              </div>
            </div>
            {dept.atRiskCount > 0 && (
              <p className="mt-1.5 text-[10px] font-medium text-amber-700">
                {dept.atRiskCount} at risk
              </p>
            )}
          </div>
        ))}
      </div>
    </Card>
  )
}
