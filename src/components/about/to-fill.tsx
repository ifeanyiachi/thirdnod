import { cn } from '@/lib/utils'

/** Marks copy only the team can supply. Replace every use before the page goes live. */
export function ToFill({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('rounded-md border border-dashed border-warning-strong bg-highlight px-2 py-1 text-foreground', className)}>
      {children}
    </span>
  )
}
