import { AlertTriangle } from 'lucide-react'

export function ValueGapCallout({
  gaps,
}: {
  gaps: { name: string; emoji: string | null; count: number }[]
}) {
  if (gaps.length === 0) return null

  return (
    <div className="flex items-start gap-2 rounded-lg bg-warning-soft px-4 py-3">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warning-strong" />
      <div className="text-caption text-warning-strong">
        <p className="font-medium">
          {gaps.length === 1
            ? '1 value received little or no recognition'
            : `${gaps.length} values received little or no recognition`}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {gaps.map((g) => (
            <span
              key={g.name}
              className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-micro font-medium text-warning-strong"
            >
              {g.emoji && <span>{g.emoji}</span>}
              {g.name}
              <span className="tabular-nums text-warning-strong">
                ({g.count})
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
