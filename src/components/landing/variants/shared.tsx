import { cn } from '@/lib/utils'

export const FOCUS = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-brand'

/** Page gutters and vertical rhythm shared by every section variation. */
export function Section({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  return (
    <section id={id} className={cn('overflow-hidden px-4 py-16 sm:px-10 sm:py-24 lg:py-28', className)}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  )
}
