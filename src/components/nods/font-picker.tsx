import { useRef } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { useClickOutside } from '@/lib/hooks/use-click-outside'
import type { AppFont } from '@/components/nods/nod-editor.types'
import { cn } from '@/lib/utils'

export function FontPicker({
  fonts,
  selectedFont,
  open,
  onToggle,
  onSelect,
  onClose,
}: {
  fonts: AppFont[]
  selectedFont: AppFont | null
  open: boolean
  onToggle: () => void
  onSelect: (f: AppFont | null) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, onClose)

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          'flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-all',
          open ? 'bg-foreground/8' : 'hover:bg-foreground/5',
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-[11px] font-bold text-foreground/60">
          Aa
        </span>
        <span className="max-w-[80px] truncate text-[11px] font-medium text-foreground/70">
          {selectedFont?.name ?? 'Font'}
        </span>
        <ChevronDown className={cn('size-3 text-foreground/40 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-20 mt-2 w-[260px] overflow-hidden rounded-2xl border border-border/60 bg-white shadow-xl">
          <div className="p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
              Pick a font
            </p>
            <div className="flex max-h-[300px] flex-col gap-0.5 overflow-y-auto">
              <button
                type="button"
                onClick={() => onSelect(null)}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
                  selectedFont === null
                    ? 'bg-brand/8 text-brand'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-xs font-semibold">
                  Aa
                </span>
                <span className="text-sm">Default</span>
                {selectedFont === null && <Check className="ml-auto size-4" />}
              </button>
              {fonts.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelect(f)}
                  className={cn(
                    'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
                    selectedFont?.id === f.id
                      ? 'bg-brand/8 text-brand'
                      : 'text-foreground hover:bg-muted',
                  )}
                >
                  <span
                    className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-sm"
                    style={{ fontFamily: f.familyName }}
                  >
                    Aa
                  </span>
                  <span className="text-sm" style={{ fontFamily: f.familyName }}>
                    {f.name}
                  </span>
                  {selectedFont?.id === f.id && <Check className="ml-auto size-4" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
