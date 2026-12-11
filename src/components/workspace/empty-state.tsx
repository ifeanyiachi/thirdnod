import type { LucideIcon } from 'lucide-react'

import { cn } from '@/lib/utils'

export function EmptyState({
  icon: Icon,
  illustration,
  title,
  description,
  action,
  size = 'default',
  className,
}: {
  icon?: LucideIcon
  illustration?: React.ReactNode
  title: React.ReactNode
  description?: React.ReactNode
  action?: React.ReactNode
  size?: 'default' | 'compact'
  className?: string
}) {
  const compact = size === 'compact'
  return (
    <div
      className={cn(
        'rounded-xl border border-dashed border-border bg-muted/30 text-center',
        compact ? 'px-4 py-6' : 'px-6 py-12',
        className,
      )}
    >
      {illustration ??
        (Icon && (
          <Icon
            className={cn(
              'mx-auto text-muted-foreground/20',
              compact ? 'size-8' : 'size-10',
            )}
          />
        ))}
      <p className={cn('font-medium text-foreground', compact ? 'mt-2 text-caption' : 'mt-3 text-body')}>
        {title}
      </p>
      {description && (
        <p className={cn('text-muted-foreground', compact ? 'mt-1 text-caption' : 'mt-1 text-body')}>
          {description}
        </p>
      )}
      {action && <div className={compact ? 'mt-3' : 'mt-4'}>{action}</div>}
    </div>
  )
}
