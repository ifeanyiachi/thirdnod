import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export function PageHeader({
  title,
  subtitle,
  count,
  action,
  className,
}: {
  title: string
  subtitle?: string
  count?: number
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex items-start justify-between', className)}>
      <div>
        <h1 className="flex items-center gap-2.5 text-title font-semibold text-foreground">
          {title}
          {count !== undefined && (
            <Badge variant="count" shape="pill" className="tabular-nums">
              {count}
            </Badge>
          )}
        </h1>
        {subtitle && (
          <p className="mt-1 text-body text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
