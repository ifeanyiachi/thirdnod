import { Download } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type DepartedMember = {
  memberId: string
  departureType: string
  departureDate: string
  tenureMonths: number
  departmentName: string | null
  lastTier: string | null
  lastNodSent: string | null
  lastNodReceived: string | null
  nodsSentLifetime: number
  nodsReceivedLifetime: number
}

type DeptCorrelation = {
  departmentName: string
  headcount: number
  departures: number
  turnoverRate: number
  avgNodsSent: number
  avgNodsReceived: number
}

type RecognitionGap = {
  avgDaysBetweenLastActivityAndDeparture: number
  maxDays: number
  membersWithData: number
}

const TIER_LABELS: Record<string, string> = {
  thriving: 'Thriving',
  healthy: 'Healthy',
  cooling: 'Cooling',
  at_risk: 'At Risk',
  disengaged: 'Disengaged',
}

export function AttritionCorrelationReport({
  data,
}: {
  data: {
    departedMembers: DepartedMember[]
    departmentCorrelation: DeptCorrelation[]
    recognitionGap: RecognitionGap
  }
}) {
  function downloadCSV() {
    const rows = [
      ['Departure Date', 'Type', 'Department', 'Tenure (months)', 'Last Tier', 'Nods Sent', 'Nods Received', 'Last Nod Sent', 'Last Nod Received'],
    ]
    for (const m of data.departedMembers) {
      rows.push([
        m.departureDate,
        m.departureType,
        m.departmentName ?? 'N/A',
        String(m.tenureMonths),
        m.lastTier ?? 'N/A',
        String(m.nodsSentLifetime),
        String(m.nodsReceivedLifetime),
        m.lastNodSent ?? 'N/A',
        m.lastNodReceived ?? 'N/A',
      ])
    }
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'attrition-correlation-report.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (data.departedMembers.length === 0) {
    return (
      <Card className="p-5">
        <h3 className="text-body font-semibold text-foreground">
          Recognition-Attrition Correlation
        </h3>
        <div className="mt-4 flex items-center justify-center rounded-lg bg-muted/30 px-4 py-8">
          <p className="text-caption text-muted-foreground">No departure data available</p>
        </div>
      </Card>
    )
  }

  const avgSent = data.departedMembers.reduce((s, m) => s + m.nodsSentLifetime, 0) / data.departedMembers.length
  const avgReceived = data.departedMembers.reduce((s, m) => s + m.nodsReceivedLifetime, 0) / data.departedMembers.length
  const zeroReceivedCount = data.departedMembers.filter((m) => m.nodsReceivedLifetime === 0).length
  const zeroReceivedPct = Math.round((zeroReceivedCount / data.departedMembers.length) * 100)

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-body font-semibold text-foreground">
          Recognition-Attrition Correlation
        </h3>
        <button
          type="button"
          onClick={downloadCSV}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-micro font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          title="Download full report as CSV"
        >
          <Download className="size-3" />
          CSV
        </button>
      </div>

      {/* Key Metrics */}
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-micro font-medium text-muted-foreground">Avg Gap to Departure</p>
          <p className="mt-1 text-title-sm font-semibold tabular-nums text-foreground">
            {data.recognitionGap.avgDaysBetweenLastActivityAndDeparture}
            <span className="ml-0.5 text-caption font-normal text-muted-foreground">days</span>
          </p>
          <p className="mt-0.5 text-micro text-muted-foreground">
            from last recognition activity
          </p>
        </div>
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-micro font-medium text-muted-foreground">Avg Nods (Departed)</p>
          <p className="mt-1 text-title-sm font-semibold tabular-nums text-foreground">
            {avgSent.toFixed(1)}
            <span className="mx-1 text-caption font-normal text-muted-foreground">sent</span>
            {avgReceived.toFixed(1)}
            <span className="ml-0.5 text-caption font-normal text-muted-foreground">recv</span>
          </p>
        </div>
        <div className="rounded-lg bg-muted/40 px-4 py-3">
          <p className="text-micro font-medium text-muted-foreground">Zero Recognition</p>
          <p className="mt-1 text-title-sm font-semibold tabular-nums text-foreground">
            {zeroReceivedPct}%
          </p>
          <p className="mt-0.5 text-micro text-muted-foreground">
            of departed never received a nod
          </p>
        </div>
      </div>

      {/* Department Correlation */}
      {data.departmentCorrelation.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-caption font-medium text-muted-foreground">
            Department Recognition vs Turnover
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-caption">
              <thead>
                <tr className="border-b border-border">
                  <th className="pb-2 pr-4 text-left font-medium text-muted-foreground">Department</th>
                  <th className="pb-2 px-2 text-right font-medium text-muted-foreground">Turnover</th>
                  <th className="pb-2 px-2 text-right font-medium text-muted-foreground">Avg Sent</th>
                  <th className="pb-2 pl-2 text-right font-medium text-muted-foreground">Avg Recv</th>
                </tr>
              </thead>
              <tbody>
                {data.departmentCorrelation
                  .filter((d) => d.headcount > 0)
                  .map((d) => (
                    <tr key={d.departmentName} className="border-b border-border/50 last:border-0">
                      <td className="py-2 pr-4 font-medium text-foreground">{d.departmentName}</td>
                      <td className="py-2 px-2 text-right tabular-nums">
                        <span
                          className={cn(
                            'font-medium',
                            d.turnoverRate > 15
                              ? 'text-destructive-strong'
                              : d.turnoverRate > 5
                                ? 'text-warning-strong'
                                : 'text-success-strong',
                          )}
                        >
                          {d.turnoverRate}%
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right tabular-nums text-muted-foreground">
                        {d.avgNodsSent}
                      </td>
                      <td className="py-2 pl-2 text-right tabular-nums text-muted-foreground">
                        {d.avgNodsReceived}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Recent Departures */}
      <div className="mt-5">
        <p className="mb-2 text-caption font-medium text-muted-foreground">
          Recent Departures ({data.departedMembers.length})
        </p>
        <div className="max-h-48 overflow-y-auto">
          <table className="w-full text-caption">
            <thead className="sticky top-0 bg-white">
              <tr className="border-b border-border">
                <th className="pb-2 pr-3 text-left font-medium text-muted-foreground">Date</th>
                <th className="pb-2 px-2 text-left font-medium text-muted-foreground">Type</th>
                <th className="pb-2 px-2 text-left font-medium text-muted-foreground">Dept</th>
                <th className="pb-2 px-2 text-right font-medium text-muted-foreground">Tier</th>
                <th className="pb-2 pl-2 text-right font-medium text-muted-foreground">Nods</th>
              </tr>
            </thead>
            <tbody>
              {data.departedMembers.slice(0, 20).map((m) => (
                <tr key={m.memberId} className="border-b border-border/50 last:border-0">
                  <td className="py-1.5 pr-3 tabular-nums text-muted-foreground">
                    {new Date(m.departureDate + 'T00:00:00Z').toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>
                  <td className="py-1.5 px-2 text-foreground capitalize">
                    {m.departureType.replace('_', ' ')}
                  </td>
                  <td className="py-1.5 px-2 text-muted-foreground">
                    {m.departmentName ?? '—'}
                  </td>
                  <td className="py-1.5 px-2 text-right">
                    <span
                      className={cn(
                        'font-medium',
                        m.lastTier === 'thriving' || m.lastTier === 'healthy'
                          ? 'text-success-strong'
                          : m.lastTier === 'cooling'
                            ? 'text-warning-strong'
                            : 'text-destructive-strong',
                      )}
                    >
                      {TIER_LABELS[m.lastTier ?? ''] ?? '—'}
                    </span>
                  </td>
                  <td className="py-1.5 pl-2 text-right tabular-nums text-muted-foreground">
                    {m.nodsSentLifetime}↑ {m.nodsReceivedLifetime}↓
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Card>
  )
}
