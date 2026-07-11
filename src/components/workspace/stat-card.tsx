import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

const DOT_COLORS = {
  blue: 'bg-blue-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  brand: 'bg-brand',
} as const

export function StatCard({
  value,
  label,
  dotColor = 'blue',
  subtitle,
  className,
}: {
  value: string | number
  label: string
  dotColor?: keyof typeof DOT_COLORS
  subtitle?: string
  className?: string
}) {
  return (
    <Card className={cn('px-5 py-4', className)}>
      <p className="text-2xl font-bold tabular-nums text-foreground">{value}</p>
      <div className="mt-1 flex items-center gap-1.5">
        <span className={cn('size-1.5 shrink-0 rounded-full', DOT_COLORS[dotColor])} />
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      {subtitle && (
        <p className="mt-0.5 text-xs text-muted-foreground/70">{subtitle}</p>
      )}
    </Card>
  )
}
