import { useState, useMemo } from 'react'
import { CHART_COLORS } from '@/components/ui/chart-config'

type Flow = {
  fromId: string
  from: string
  toId: string
  to: string
  count: number
}

interface DeptFlowChartProps {
  flows: Flow[]
  crossFlows: Flow[]
  intraFlows: Flow[]
  includeIntra: boolean
  onToggleIntra: () => void
}

const DEPT_COLORS = [
  CHART_COLORS.brand,
  CHART_COLORS.blue,
  CHART_COLORS.amber,
  CHART_COLORS.emerald,
  CHART_COLORS.purple,
  CHART_COLORS.pink,
  CHART_COLORS.teal,
  '#f97316',
  CHART_COLORS.indigo,
  '#06b6d4',
]

export function DeptFlowChart({
  flows,
  crossFlows,
  includeIntra,
  onToggleIntra,
}: DeptFlowChartProps) {
  const [hoveredFlow, setHoveredFlow] = useState<{ from: string; to: string; count: number } | null>(null)

  const activeFlows = includeIntra ? flows : crossFlows

  const departments = useMemo(() => {
    const deptSet = new Map<string, string>()
    for (const f of flows) {
      deptSet.set(f.fromId, f.from)
      deptSet.set(f.toId, f.to)
    }
    return [...deptSet.entries()].map(([id, name]) => ({ id, name }))
  }, [flows])

  if (departments.length < 3) {
    return (
      <div>
        <div className="mb-3 flex items-center justify-between">
          <IntraToggle includeIntra={includeIntra} onToggle={onToggleIntra} />
        </div>
        <table className="w-full text-left text-caption">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th className="pb-2 font-medium">From</th>
              <th className="pb-2 font-medium">To</th>
              <th className="pb-2 text-right font-medium">Nods</th>
            </tr>
          </thead>
          <tbody>
            {activeFlows.map((f, i) => (
              <tr key={i} className="border-b border-border/50">
                <td className="py-1.5">{f.from}</td>
                <td className="py-1.5">{f.to}</td>
                <td className="py-1.5 text-right font-medium">{f.count}</td>
              </tr>
            ))}
            {activeFlows.length === 0 && (
              <tr>
                <td colSpan={3} className="py-4 text-center text-muted-foreground">
                  No cross-department recognition found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <IntraToggle includeIntra={includeIntra} onToggle={onToggleIntra} />
      </div>
      <ChordDiagram
        departments={departments}
        flows={activeFlows}
        hoveredFlow={hoveredFlow}
        onHover={setHoveredFlow}
      />
    </div>
  )
}

function IntraToggle({ includeIntra, onToggle }: { includeIntra: boolean; onToggle: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-caption text-muted-foreground">
      <input
        type="checkbox"
        checked={includeIntra}
        onChange={onToggle}
        className="size-3.5 rounded border-border accent-brand"
      />
      Include intra-department
    </label>
  )
}

function ChordDiagram({
  departments,
  flows,
  hoveredFlow,
  onHover,
}: {
  departments: { id: string; name: string }[]
  flows: Flow[]
  hoveredFlow: { from: string; to: string; count: number } | null
  onHover: (flow: { from: string; to: string; count: number } | null) => void
}) {
  const size = 360
  const cx = size / 2
  const cy = size / 2
  const outerR = size / 2 - 40
  const innerR = outerR - 14

  const n = departments.length
  const arcGap = 0.04
  const arcSize = (2 * Math.PI - n * arcGap) / n

  const deptIndex = new Map(departments.map((d, i) => [d.id, i]))
  const deptColor = (i: number) => DEPT_COLORS[i % DEPT_COLORS.length]

  const maxCount = Math.max(...flows.map((f) => f.count), 1)

  const arcCenter = (i: number) => {
    const start = i * (arcSize + arcGap) - Math.PI / 2
    return start + arcSize / 2
  }

  const describeArc = (startAngle: number, endAngle: number, r: number) => {
    const x1 = cx + r * Math.cos(startAngle)
    const y1 = cy + r * Math.sin(startAngle)
    const x2 = cx + r * Math.cos(endAngle)
    const y2 = cy + r * Math.sin(endAngle)
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0
    return `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2}`
  }

  return (
    <div className="relative flex justify-center">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-[320px] w-[320px]">
        {departments.map((dept, i) => {
          const startAngle = i * (arcSize + arcGap) - Math.PI / 2
          const endAngle = startAngle + arcSize

          const labelAngle = arcCenter(i)
          const labelR = outerR + 18
          const lx = cx + labelR * Math.cos(labelAngle)
          const ly = cy + labelR * Math.sin(labelAngle)
          const isRight = Math.cos(labelAngle) >= 0

          return (
            <g key={dept.id}>
              <path
                d={describeArc(startAngle, endAngle, outerR)}
                fill="none"
                stroke={deptColor(i)}
                strokeWidth={14}
                strokeLinecap="round"
              />
              <text
                x={lx}
                y={ly}
                textAnchor={isRight ? 'start' : 'end'}
                dominantBaseline="central"
                className="fill-foreground text-micro font-medium"
              >
                {dept.name.length > 14 ? dept.name.slice(0, 12) + '…' : dept.name}
              </text>
            </g>
          )
        })}

        {flows.map((f, i) => {
          const fi = deptIndex.get(f.fromId)
          const ti = deptIndex.get(f.toId)
          if (fi === undefined || ti === undefined) return null

          const fromAngle = arcCenter(fi)
          const toAngle = arcCenter(ti)
          const x1 = cx + innerR * Math.cos(fromAngle)
          const y1 = cy + innerR * Math.sin(fromAngle)
          const x2 = cx + innerR * Math.cos(toAngle)
          const y2 = cy + innerR * Math.sin(toAngle)

          const isHovered = hoveredFlow?.from === f.from && hoveredFlow?.to === f.to
          const opacity = hoveredFlow ? (isHovered ? 0.8 : 0.1) : Math.max(0.15, (f.count / maxCount) * 0.6)
          const strokeWidth = Math.max(1.5, (f.count / maxCount) * 6)

          if (fi === ti) {
            const loopR = 20
            const loopAngle = fromAngle
            const lx = cx + (innerR - loopR) * Math.cos(loopAngle)
            const ly = cy + (innerR - loopR) * Math.sin(loopAngle)
            return (
              <circle
                key={`flow-${i}`}
                cx={lx}
                cy={ly}
                r={loopR * (f.count / maxCount) + 3}
                fill={deptColor(fi)}
                opacity={opacity * 0.5}
                className="cursor-pointer"
                onMouseEnter={() => onHover({ from: f.from, to: f.to, count: f.count })}
                onMouseLeave={() => onHover(null)}
              />
            )
          }

          return (
            <path
              key={`flow-${i}`}
              d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
              fill="none"
              stroke={deptColor(fi)}
              strokeWidth={strokeWidth}
              opacity={opacity}
              className="cursor-pointer"
              onMouseEnter={() => onHover({ from: f.from, to: f.to, count: f.count })}
              onMouseLeave={() => onHover(null)}
            />
          )
        })}
      </svg>

      {hoveredFlow && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background px-3 py-2 text-center shadow-lg">
          <p className="text-caption font-semibold text-foreground">
            {hoveredFlow.from} → {hoveredFlow.to}
          </p>
          <p className="text-caption text-muted-foreground">
            {hoveredFlow.count} {hoveredFlow.count === 1 ? 'nod' : 'nods'}
          </p>
        </div>
      )}
    </div>
  )
}
