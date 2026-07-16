import { Cake, Trophy, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'

const TYPE_CONFIG: Record<string, { icon: typeof Cake; color: string; bgColor: string; label: string }> = {
  birthday: { icon: Cake, color: 'text-pink-500', bgColor: 'bg-pink-50', label: 'Birthday' },
  work_anniversary: { icon: Trophy, color: 'text-blue-500', bgColor: 'bg-blue-50', label: 'Work Anniversary' },
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function relativeDays(dateStr: string): { label: string; className: string } {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000)

  if (diff === 0) return { label: 'Today', className: 'bg-brand/10 text-brand' }
  if (diff === 1) return { label: 'Tomorrow', className: 'bg-emerald-100 text-emerald-700' }
  if (diff > 1) return { label: `in ${diff} days`, className: 'bg-muted text-muted-foreground' }
  if (diff === -1) return { label: 'Yesterday', className: 'bg-muted text-muted-foreground' }
  return { label: `${Math.abs(diff)} days ago`, className: 'bg-muted text-muted-foreground' }
}

export function CelebrationCard({
  type,
  eventDate,
  memberName,
  memberDisplayName,
  yearsOfService,
  projected,
  departmentName,
}: {
  type: string
  eventDate: string
  memberName: string | null
  memberDisplayName: string | null
  yearsOfService: number | null
  projected: boolean
  departmentName?: string | null
}) {
  const config = TYPE_CONFIG[type] ?? { icon: Sparkles, color: 'text-purple-500', bgColor: 'bg-purple-50', label: 'Milestone' }
  const Icon = config.icon
  const name = memberDisplayName ?? memberName ?? 'Team member'
  const rel = relativeDays(eventDate)

  const anniversaryLabel =
    type === 'work_anniversary' && yearsOfService
      ? `${yearsOfService} Year Anniversary`
      : config.label

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-3 shadow-sm">
      <div className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', config.bgColor)}>
        <Icon className={cn('size-4', config.color)} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        <p className="text-xs text-muted-foreground">
          {anniversaryLabel} &middot; {formatDate(eventDate)}
          {departmentName && (
            <> &middot; {departmentName}</>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {projected && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-600">
            Upcoming
          </span>
        )}
        <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', rel.className)}>
          {rel.label}
        </span>
      </div>
    </div>
  )
}
