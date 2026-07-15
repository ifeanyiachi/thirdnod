import { cn } from '@/lib/utils'

type ProgressLog = {
  id: string
  loggedAt: string | Date | null
  progressValue: number
  approvedAt?: string | Date | null
  rejectedAt?: string | Date | null
}

export function HabitHeatmap({
  logs,
  startDate,
}: {
  logs: ProgressLog[]
  startDate: string | Date
}) {
  const start = new Date(startDate)
  start.setUTCHours(0, 0, 0, 0)

  const today = new Date()
  today.setUTCHours(0, 0, 0, 0)

  const dayCount = Math.min(
    Math.floor((today.getTime() - start.getTime()) / 86_400_000) + 1,
    90,
  )

  const loggedDays = new Set<string>()
  const pendingDays = new Set<string>()
  const rejectedDays = new Set<string>()

  for (const log of logs) {
    if (!log.loggedAt) continue
    const d = new Date(log.loggedAt)
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`
    if (log.rejectedAt) {
      rejectedDays.add(key)
    } else if (!log.approvedAt && log.approvedAt !== undefined) {
      pendingDays.add(key)
    } else {
      loggedDays.add(key)
    }
  }

  const gridStart = new Date(today)
  gridStart.setUTCDate(gridStart.getUTCDate() - dayCount + 1)
  if (gridStart < start) gridStart.setTime(start.getTime())

  const days: Array<{ date: Date; key: string; status: 'logged' | 'pending' | 'rejected' | 'missed' | 'future' }> = []

  for (let i = 0; i < dayCount; i++) {
    const d = new Date(gridStart)
    d.setUTCDate(d.getUTCDate() + i)
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`

    let status: 'logged' | 'pending' | 'rejected' | 'missed' | 'future'
    if (d > today) {
      status = 'future'
    } else if (loggedDays.has(key)) {
      status = 'logged'
    } else if (pendingDays.has(key)) {
      status = 'pending'
    } else if (rejectedDays.has(key)) {
      status = 'rejected'
    } else {
      status = 'missed'
    }

    days.push({ date: d, key, status })
  }

  const totalLogged = loggedDays.size
  const totalDays = days.filter((d) => d.status !== 'future').length

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Activity</span>
        <span className="text-xs text-muted-foreground">
          {totalLogged}/{totalDays} days
        </span>
      </div>

      <div className="flex flex-wrap gap-1">
        {days.map((day) => (
          <div
            key={day.key}
            title={`${day.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} — ${day.status}`}
            className={cn(
              'size-4 rounded-sm',
              day.status === 'logged' && 'bg-emerald-500',
              day.status === 'pending' && 'bg-amber-400',
              day.status === 'rejected' && 'bg-red-300',
              day.status === 'missed' && 'bg-gray-200',
              day.status === 'future' && 'bg-gray-100',
            )}
          />
        ))}
      </div>

      <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
        <span className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-emerald-500" /> Logged
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-amber-400" /> Pending
        </span>
        <span className="flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-sm bg-gray-200" /> Missed
        </span>
      </div>
    </div>
  )
}
