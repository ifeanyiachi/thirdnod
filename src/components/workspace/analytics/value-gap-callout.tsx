import { AlertTriangle } from 'lucide-react'

export function ValueGapCallout({
  gaps,
}: {
  gaps: { name: string; emoji: string | null; count: number }[]
}) {
  if (gaps.length === 0) return null

  return (
    <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-4 py-3">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
      <div className="text-xs text-amber-800">
        <p className="font-medium">
          {gaps.length === 1
            ? '1 value received little or no recognition'
            : `${gaps.length} values received little or no recognition`}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-2">
          {gaps.map((g) => (
            <span
              key={g.name}
              className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900"
            >
              {g.emoji && <span>{g.emoji}</span>}
              {g.name}
              <span className="tabular-nums text-amber-600">
                ({g.count})
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
