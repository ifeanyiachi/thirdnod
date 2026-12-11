import { useState, useRef, useLayoutEffect, useEffect, useCallback } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export function FilterBar<T extends string>({
  options,
  value,
  onChange,
  variant = 'default',
  maxVisible,
  className,
  'aria-label': ariaLabel = 'Filter options',
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  variant?: 'default' | 'pill'
  maxVisible?: number
  className?: string
  'aria-label'?: string
}) {
  const [showMore, setShowMore] = useState(false)
  const [autoMax, setAutoMax] = useState<number | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLDivElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const effectiveMax = maxVisible ?? autoMax
  const visibleOptions = effectiveMax != null ? options.slice(0, effectiveMax) : options
  const overflowOptions = effectiveMax != null ? options.slice(effectiveMax) : []

  const isPill = variant === 'pill'

  const measure = useCallback(() => {
    if (maxVisible != null || !containerRef.current || !measureRef.current) return
    const containerWidth = containerRef.current.getBoundingClientRect().width
    const chips = Array.from(measureRef.current.children) as HTMLElement[]
    let used = 0
    let fit = 0
    const gap = 4
    const moreWidth = 72

    for (let i = 0; i < chips.length; i++) {
      const w = chips[i].getBoundingClientRect().width
      const next = used + (i > 0 ? gap : 0) + w
      const needsMore = i < chips.length - 1
      if (next + (needsMore ? gap + moreWidth : 0) > containerWidth) break
      used = next
      fit++
    }

    setAutoMax(fit >= options.length ? null : Math.max(1, fit))
  }, [maxVisible, options.length])

  useLayoutEffect(() => { measure() }, [measure])

  useEffect(() => {
    if (maxVisible != null || !containerRef.current) return
    const observer = new ResizeObserver(() => measure())
    observer.observe(containerRef.current)
    return () => observer.disconnect()
  }, [maxVisible, measure])

  useEffect(() => {
    if (!showMore) return
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowMore(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [showMore])

  return (
    <div
      ref={containerRef}
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-1',
        isPill
          ? 'rounded-full bg-transparent'
          : 'rounded-lg border border-border bg-background p-0.5',
        className,
      )}
    >
      {/* Hidden measurer for auto overflow */}
      {maxVisible == null && (
        <div
          ref={measureRef}
          className="pointer-events-none invisible fixed -top-[9999px] left-0 flex gap-1 whitespace-nowrap"
          aria-hidden="true"
        >
          {options.map((opt) => (
            <span
              key={opt.value}
              className={cn(
                'px-3 py-1.5 text-caption font-medium',
                isPill ? 'rounded-full border px-4' : 'rounded-md',
              )}
            >
              {opt.label}
            </span>
          ))}
        </div>
      )}

      {visibleOptions.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            'text-caption font-medium transition-colors',
            isPill
              ? cn(
                  'shrink-0 rounded-full border px-4 py-1',
                  value === opt.value
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                )
              : cn(
                  'rounded-md px-3 py-1.5',
                  value === opt.value
                    ? 'bg-foreground text-background'
                    : 'text-muted-foreground hover:text-foreground',
                ),
          )}
        >
          {opt.label}
        </button>
      ))}

      {overflowOptions.length > 0 && (
        <div ref={dropdownRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className={cn(
              'flex items-center gap-1 text-caption font-medium transition-colors',
              isPill
                ? cn(
                    'rounded-full border px-4 py-1',
                    overflowOptions.some((o) => o.value === value)
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                  )
                : cn(
                    'rounded-md px-3 py-1.5',
                    overflowOptions.some((o) => o.value === value)
                      ? 'bg-foreground text-background'
                      : 'text-muted-foreground hover:text-foreground',
                  ),
            )}
          >
            More
            <ChevronDown className="size-3" />
          </button>
          {showMore && (
            <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[160px] rounded-lg border border-border bg-background py-1 shadow-lg">
              {overflowOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onChange(opt.value)
                    setShowMore(false)
                  }}
                  className={cn(
                    'w-full px-3 py-1.5 text-left text-caption transition-colors',
                    value === opt.value
                      ? 'bg-muted font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
