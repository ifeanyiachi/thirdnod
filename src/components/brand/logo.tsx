import { cn } from '@/lib/utils'
import markUrl from '@/assets/brand/thirdnod-mark.png'
import wordmarkUrl from '@/assets/brand/thirdnod-wordmark.png'

/*
 * The logo PNGs are alpha masks, so the mark and wordmark take their colour
 * from a background utility (bg-brand, bg-foreground, bg-inverse, …).
 */

function maskStyle(url: string): React.CSSProperties {
  const mask = `url(${url}) center / contain no-repeat`
  return { WebkitMask: mask, mask }
}

/** The two-petal mark on its own. Size it with h-*; the width follows the artwork. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block aspect-[187/256] h-6 shrink-0 bg-brand', className)}
      style={maskStyle(markUrl)}
    />
  )
}

/** The "thirdnod" wordmark on its own. Size it with h-*. */
export function LogoWordmark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block aspect-[772/160] h-4 shrink-0 bg-foreground', className)}
      style={maskStyle(wordmarkUrl)}
    />
  )
}

/** Mark + wordmark, with an accessible name. */
export function Logo({
  className,
  markClassName,
  wordmarkClassName,
}: {
  className?: string
  markClassName?: string
  wordmarkClassName?: string
}) {
  return (
    <span role="img" aria-label="thirdnod" className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark className={markClassName} />
      <LogoWordmark className={wordmarkClassName} />
    </span>
  )
}
