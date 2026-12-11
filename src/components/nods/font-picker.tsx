import { Check, ChevronDown } from 'lucide-react'
import { fontStack } from '@/lib/hooks/use-load-fonts'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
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
  return (
    <Popover open={open} onOpenChange={(next) => (next ? onToggle() : onClose())}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              'flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-all',
              open ? 'bg-foreground/8' : 'hover:bg-foreground/5',
            )}
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground/5 text-micro font-bold text-foreground/80">
              Aa
            </span>
            <span className="max-w-[80px] truncate text-micro font-medium text-foreground/70">
              {selectedFont?.name ?? 'Font'}
            </span>
            <ChevronDown className={cn('size-3 text-foreground/40 transition-transform', open && 'rotate-180')} />
          </button>
        }
      />
      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[260px] overflow-hidden rounded-2xl border border-border/60 bg-white p-3 shadow-xl ring-0"
      >
        <p className="mb-2 text-eyebrow uppercase text-muted-foreground">
          Pick a font
        </p>
        <FontList fonts={fonts} selectedFont={selectedFont} onSelect={onSelect} />
      </PopoverContent>
    </Popover>
  )
}

/** The font options on their own, for use inside a popover or a panel. */
export function FontList({
  fonts,
  selectedFont,
  onSelect,
  className,
}: {
  fonts: AppFont[]
  selectedFont: AppFont | null
  onSelect: (f: AppFont | null) => void
  className?: string
}) {
  return (
    <div className={cn('flex max-h-[300px] flex-col gap-0.5 overflow-y-auto', className)}>
      <button
        type="button"
        onClick={() => onSelect(null)}
        className={cn(
          'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
          selectedFont === null ? 'bg-brand/8 text-brand-strong' : 'text-muted-foreground hover:bg-muted',
        )}
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-caption font-semibold">
          Aa
        </span>
        <span className="text-body">Default</span>
        {selectedFont === null && <Check className="ml-auto size-4" />}
      </button>
      {fonts.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onSelect(f)}
          className={cn(
            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-all',
            selectedFont?.id === f.id ? 'bg-brand/8 text-brand-strong' : 'text-foreground hover:bg-muted',
          )}
        >
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-body"
            style={{ fontFamily: fontStack(f) }}
          >
            Aa
          </span>
          <span className="text-body" style={{ fontFamily: fontStack(f) }}>
            {f.name}
          </span>
          {selectedFont?.id === f.id && <Check className="ml-auto size-4" />}
        </button>
      ))}
    </div>
  )
}
