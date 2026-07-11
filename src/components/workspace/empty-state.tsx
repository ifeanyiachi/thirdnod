import type { LucideIcon } from 'lucide-react'

export function EmptyState({
  icon: Icon,
  illustration,
  title,
  description,
  action,
}: {
  icon?: LucideIcon
  illustration?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-muted/30 px-6 py-12 text-center">
      {illustration ?? (
        Icon && <Icon className="mx-auto size-10 text-muted-foreground/20" />
      )}
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      {description && (
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
