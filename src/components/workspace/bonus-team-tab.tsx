import { useEffect, useState } from 'react'
import {
  getBonusAnalytics,
  getManagerSpendReport,
} from '@/lib/workspace-bonus.functions'
import { Card } from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'

type Analytics = Awaited<ReturnType<typeof getBonusAnalytics>>
type Spend = Awaited<ReturnType<typeof getManagerSpendReport>>

export function BonusTeamTab({ slug }: { slug: string }) {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [spend, setSpend] = useState<Spend | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([
      getBonusAnalytics({ data: { slug, dateRange: 'month' } }),
      getManagerSpendReport({ data: { slug } }),
    ])
      .then(([a, s]) => {
        if (active) {
          setAnalytics(a)
          setSpend(s)
        }
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [slug])

  if (error) {
    return (
      <div className="rounded-xl border border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
        Couldn’t load team analytics. Please refresh to try again.
      </div>
    )
  }

  if (!analytics || !spend) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <div className="h-48 animate-pulse rounded-xl bg-muted" />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Bonuses given" value={analytics.totalBonuses} />
        <Kpi
          label="Points distributed"
          value={analytics.totalPoints.toLocaleString()}
        />
        <Kpi label="Avg bonus" value={analytics.avgBonus} suffix="pts" />
        <Kpi label="People reached" value={analytics.uniqueRecipients} />
      </div>

      {/* Manager spend */}
      <Card className="overflow-hidden">
        <p className="px-5 pb-2 pt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Manager budgets · this {spend.period === 'monthly' ? 'month' : spend.period === 'quarterly' ? 'quarter' : 'year'}
        </p>
        {spend.managers.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-muted-foreground">
            No manager budgets allocated yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem]">
            <thead>
              <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                <th className="px-5 pb-2.5 font-medium">Manager</th>
                <th className="px-3 pb-2.5 font-medium">Allocated</th>
                <th className="px-3 pb-2.5 font-medium">Used</th>
                <th className="px-3 pb-2.5 font-medium">Utilization</th>
                <th className="px-3 pb-2.5 pr-5 font-medium">Remaining</th>
              </tr>
            </thead>
            <tbody>
              {spend.managers.map((m) => {
                const pct = m.allocated
                  ? Math.min(100, Math.round((m.used / m.allocated) * 100))
                  : 0
                return (
                  <tr key={m.memberId} className="border-t border-border/60">
                    <td className="px-5 py-3 text-sm font-medium text-foreground">
                      {m.name}
                    </td>
                    <td className="px-3 py-3 text-sm tabular-nums text-muted-foreground">
                      {m.allocated}
                    </td>
                    <td className="px-3 py-3 text-sm tabular-nums text-muted-foreground">
                      {m.used}
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-amber-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {pct}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3 pr-5 text-sm tabular-nums text-foreground">
                      {m.remaining}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        )}
      </Card>

      {/* Top givers / recipients */}
      <div className="grid gap-4 md:grid-cols-2">
        <TopList title="Top givers" people={analytics.topGivers} />
        <TopList title="Top recipients" people={analytics.topRecipients} />
      </div>
    </div>
  )
}

function Kpi({
  label,
  value,
  suffix,
}: {
  label: string
  value: number | string
  suffix?: string
}) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-1 font-heading text-2xl tabular-nums text-foreground">
        {value}
        {suffix && (
          <span className="ml-1 text-sm font-normal text-muted-foreground">
            {suffix}
          </span>
        )}
      </p>
    </Card>
  )
}

type Person = { memberId: string; name: string; image: string | null; count: number }

function TopList({ title, people }: { title: string; people: Person[] }) {
  return (
    <Card className="p-5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      {people.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground">No data yet.</p>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {people.map((p) => (
            <div key={p.memberId} className="flex items-center gap-2.5">
              <Avatar src={p.image} name={p.name} size="sm" />
              <span className="flex-1 truncate text-sm text-foreground">
                {p.name}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {p.count}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
