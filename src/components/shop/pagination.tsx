import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { pageNumbers } from './page-numbers'

const buttonClass =
  'flex size-9 items-center justify-center rounded-full text-body-sm font-medium tabular-nums transition-colors disabled:opacity-35'

/** Numbered pages, with a "per page" dropdown when there are sizes to choose from. */
export function Pagination({
  page,
  pageSize,
  pageSizes,
  total,
  onPageChange,
  onPageSizeChange,
}: {
  page: number
  pageSize: number
  pageSizes?: readonly number[]
  total: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (size: number) => void
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      {pageSizes ? (
        <label className="flex items-center gap-2 text-caption text-muted-foreground">
          Show
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange?.(Number(e.target.value))}
            className="h-9 rounded-lg border border-border bg-white px-2 text-body-sm text-foreground"
          >
            {pageSizes.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
          <span className="tabular-nums">of {total}</span>
        </label>
      ) : (
        <p className="text-caption tabular-nums text-muted-foreground">
          {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
        </p>
      )}
      <nav aria-label="Gift pages" className="flex items-center gap-0.5">
        <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)} className={cn(buttonClass, 'hover:bg-muted')}>
          <ChevronLeft className="size-4" />
        </button>
        {pageNumbers(page, pageCount).map((n, i) =>
          n === 'gap' ? (
            <span key={`gap-${i}`} aria-hidden="true" className="px-1 text-body-sm text-muted-foreground">…</span>
          ) : (
            <button
              key={n}
              type="button"
              aria-label={`Page ${n}`}
              aria-current={n === page ? 'page' : undefined}
              onClick={() => onPageChange(n)}
              className={cn(buttonClass, n === page ? 'bg-foreground text-background' : 'text-foreground hover:bg-muted')}
            >
              {n}
            </button>
          ),
        )}
        <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)} className={cn(buttonClass, 'hover:bg-muted')}>
          <ChevronRight className="size-4" />
        </button>
      </nav>
    </div>
  )
}
