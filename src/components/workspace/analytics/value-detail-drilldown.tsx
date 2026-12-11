import { useState, useEffect } from 'react'
import { X, Users, Award } from 'lucide-react'
import { getValuePeopleBreakdown } from '@/lib/workspace-analytics.functions'
import { EmptyState } from '@/components/workspace/empty-state'

type DateRange = 'month' | 'quarter' | 'year' | 'all'

interface ValueDetailDrilldownProps {
  slug: string
  value: {
    id: string
    name: string
    emoji: string | null
    color: string | null
    count: number
  }
  dateRange: DateRange
  onClose: () => void
}

export function ValueDetailDrilldown({
  slug,
  value,
  dateRange,
  onClose,
}: ValueDetailDrilldownProps) {
  const [data, setData] = useState<{
    topGivers: { userId: string; name: string | null; image: string | null; count: number }[]
    topReceivers: { userId: string; name: string | null; image: string | null; count: number }[]
  } | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    getValuePeopleBreakdown({
      data: { slug, valueId: value.id, dateRange },
    })
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false))
  }, [slug, value.id, dateRange])

  return (
    <div className="rounded-lg border border-border bg-background p-4">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-body font-semibold text-foreground">
          {value.emoji && <span>{value.emoji}</span>}
          {value.name}
          <span className="text-caption font-normal tabular-nums text-muted-foreground">
            ({value.count} recognitions)
          </span>
        </h3>
        <button
          onClick={onClose}
          aria-label="Close value detail"
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      {loading ? (
        <div className="flex h-24 items-center justify-center">
          <div className="size-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
        </div>
      ) : !data ? (
        <p className="text-caption text-muted-foreground">Failed to load breakdown</p>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2">
          <PersonList
            title="Top Givers"
            icon={<Users className="size-3.5 text-info-strong" />}
            people={data.topGivers}
          />
          <PersonList
            title="Top Receivers"
            icon={<Award className="size-3.5 text-success-strong" />}
            people={data.topReceivers}
          />
        </div>
      )}
    </div>
  )
}

function PersonList({
  title,
  icon,
  people,
}: {
  title: string
  icon: React.ReactNode
  people: { userId: string; name: string | null; image: string | null; count: number }[]
}) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-1.5 text-caption font-medium text-muted-foreground">
        {icon}
        {title}
      </p>
      {people.length === 0 ? (
        <EmptyState size="compact" title="No data yet" />
      ) : (
        <div className="space-y-2">
          {people.map((p, i) => (
            <div key={p.userId} className="flex items-center gap-2">
              <span className="w-4 text-right text-micro font-medium tabular-nums text-muted-foreground">
                {i + 1}
              </span>
              {p.image ? (
                <img
                  src={p.image}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="size-5 rounded-full object-cover"
                />
              ) : (
                <span className="flex size-5 items-center justify-center rounded-full bg-muted text-micro font-bold text-muted-foreground">
                  {(p.name ?? '?').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="flex-1 truncate text-body text-foreground">
                {p.name ?? 'Unknown'}
              </span>
              <span className="text-caption font-medium tabular-nums text-muted-foreground">
                {p.count}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
