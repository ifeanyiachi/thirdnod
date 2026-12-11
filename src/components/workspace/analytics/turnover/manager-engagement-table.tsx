import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type ManagerRow = {
  managerId: string
  managerName: string | null
  managerImage?: string | null
  directReports: number
  avgScore: number
  atRiskCount: number
  decliningCount: number
}

export function ManagerEngagementTable({
  data,
}: {
  data: ManagerRow[]
}) {
  if (data.length === 0) {
    return (
      <Card className="p-5">
        <h3 className="mb-4 text-body font-semibold text-foreground">
          Manager Engagement View
        </h3>
        <div className="flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-caption text-muted-foreground">No manager data</p>
        </div>
      </Card>
    )
  }

  return (
    <Card className="p-5">
      <h3 className="mb-4 text-body font-semibold text-foreground">
        Manager Engagement View
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full text-caption">
          <thead>
            <tr className="border-b border-border">
              <th className="pb-2 pr-4 text-left font-medium text-muted-foreground">Manager</th>
              <th className="pb-2 px-2 text-right font-medium text-muted-foreground">Reports</th>
              <th className="pb-2 px-2 text-right font-medium text-muted-foreground">Avg Score</th>
              <th className="pb-2 px-2 text-right font-medium text-muted-foreground">At Risk</th>
              <th className="pb-2 pl-2 text-right font-medium text-muted-foreground">Declining</th>
            </tr>
          </thead>
          <tbody>
            {data.map((m) => (
              <tr key={m.managerId} className="border-b border-border/50 last:border-0">
                <td className="py-2 pr-4">
                  <span className="truncate font-medium text-foreground">
                    {m.managerName ?? 'Unknown'}
                  </span>
                </td>
                <td className="py-2 px-2 text-right tabular-nums text-muted-foreground">
                  {m.directReports}
                </td>
                <td className="py-2 px-2 text-right tabular-nums">
                  <span
                    className={cn(
                      'font-medium',
                      m.avgScore >= 60
                        ? 'text-success-strong'
                        : m.avgScore >= 40
                          ? 'text-warning-strong'
                          : 'text-destructive-strong',
                    )}
                  >
                    {m.avgScore}
                  </span>
                </td>
                <td className="py-2 px-2 text-right tabular-nums">
                  {m.atRiskCount > 0 ? (
                    <span className="font-medium text-warning-strong">{m.atRiskCount}</span>
                  ) : (
                    <span className="text-muted-foreground">0</span>
                  )}
                </td>
                <td className="py-2 pl-2 text-right tabular-nums">
                  {m.decliningCount > 0 ? (
                    <span className="font-medium text-destructive-strong">{m.decliningCount}</span>
                  ) : (
                    <span className="text-muted-foreground">0</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
