import { Check } from 'lucide-react'
import type { Swatch } from '@/components/nods/nod-editor.types'
import { cn } from '@/lib/utils'

export function SwatchGrid({
  swatches,
  selectedId,
  onSelect,
}: {
  swatches: Swatch[]
  selectedId: string | null
  onSelect: (sw: Swatch) => void
}) {
  return (
    <div className="p-4">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
        Paper design
      </p>
      <div className="grid grid-cols-3 gap-2.5">
        {swatches.map((sw) => (
          <button
            key={sw.id}
            type="button"
            onClick={() => onSelect(sw)}
            className={cn(
              'group relative aspect-square overflow-hidden rounded-xl transition-all duration-200',
              selectedId === sw.id
                ? 'ring-2 ring-brand ring-offset-2 shadow-md'
                : 'ring-1 ring-border/40 hover:ring-foreground/30 hover:shadow-sm hover:scale-[1.02]',
            )}
          >
            {sw.previewUrl ? (
              <img src={sw.previewUrl} alt={sw.name} className="h-full w-full object-cover" />
            ) : (
              <span className="block h-full w-full bg-gradient-to-br from-muted to-secondary" />
            )}
            {selectedId === sw.id && (
              <span className="absolute bottom-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-brand shadow-sm">
                <Check className="size-3 text-white" />
              </span>
            )}
          </button>
        ))}
      </div>
      {swatches.length === 0 && (
        <p className="py-8 text-center text-xs text-muted-foreground/50">
          No paper designs available
        </p>
      )}
    </div>
  )
}
