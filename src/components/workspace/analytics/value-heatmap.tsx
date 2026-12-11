interface ValueHeatmapProps {
  matrix: Record<string, string | number>[]
  departmentNames: string[]
  valueNames: string[]
}

export function ValueHeatmap({ matrix, departmentNames, valueNames }: ValueHeatmapProps) {
  if (departmentNames.length === 0 || valueNames.length === 0) return null

  let maxCount = 0
  for (const row of matrix) {
    for (const v of valueNames) {
      const count = Number(row[v] ?? 0)
      if (count > maxCount) maxCount = count
    }
  }

  function getIntensity(count: number): string {
    if (maxCount === 0 || count === 0) return 'bg-muted/30'
    const ratio = count / maxCount
    if (ratio >= 0.75) return 'bg-brand/80 text-white'
    if (ratio >= 0.5) return 'bg-brand/55 text-white'
    if (ratio >= 0.25) return 'bg-brand/30'
    return 'bg-brand/15'
  }

  return (
    <div className="overflow-x-auto" role="img" aria-label={`Heatmap showing recognition counts across ${departmentNames.length} departments and ${valueNames.length} values`}>
      <table className="w-full border-collapse text-caption" aria-label="Department by value recognition heatmap">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-background px-2 py-1.5 text-left text-micro font-medium text-muted-foreground" />
            {valueNames.map((v) => (
              <th
                key={v}
                className="px-1 py-1.5 text-center text-micro font-medium text-muted-foreground"
                style={{ minWidth: 48 }}
              >
                <span className="inline-block max-w-[60px] truncate">{v}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {departmentNames.map((dept) => {
            const row = matrix.find((r) => r.department === dept) ?? {}
            return (
              <tr key={dept}>
                <td className="sticky left-0 z-10 bg-background px-2 py-1 text-micro font-medium text-foreground">
                  <span className="inline-block max-w-[120px] truncate">{dept}</span>
                </td>
                {valueNames.map((v) => {
                  const count = Number(row[v] ?? 0)
                  return (
                    <td key={v} className="px-1 py-1">
                      <div
                        title={`${dept} — ${v}: ${count}`}
                        className={`mx-auto flex size-8 items-center justify-center rounded ${getIntensity(count)} text-micro font-medium tabular-nums transition-colors ${count === 0 ? 'text-muted-foreground/40' : ''}`}
                      >
                        {count}
                      </div>
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
