import { Check } from 'lucide-react'
import { ASSET_CATEGORIES, type AssetCategory } from '@/components/nods/nod-editor.types'
import { cn } from '@/lib/utils'

export function AssetCategoryGrid({
  category,
  onCategoryChange,
  items,
  selectedId,
  onSelect,
  renderItem,
  isCircle,
}: {
  category: AssetCategory
  onCategoryChange: (c: AssetCategory) => void
  items: { id: string }[]
  selectedId: string | null
  onSelect: (item: { id: string }) => void
  renderItem: (item: { id: string }) => React.ReactNode
  isCircle: (item: { id: string }) => boolean
}) {
  const circle = items.length > 0 && isCircle(items[0]!)

  return (
    <div className="p-4">
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">
        Choose a vibe
      </p>
      <div className="mb-3.5 flex items-center gap-1">
        {ASSET_CATEGORIES.map((cat) => (
          <button
            key={cat.value}
            type="button"
            onClick={() => onCategoryChange(cat.value)}
            className={cn(
              'whitespace-nowrap rounded-full px-3 py-1.5 text-[11px] font-medium transition-all',
              category === cat.value
                ? 'bg-brand/10 text-brand ring-1 ring-brand/20'
                : 'text-foreground/60 hover:bg-muted hover:text-foreground',
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div
        className={cn(
          'grid max-h-[280px] gap-2 overflow-y-auto rounded-xl',
          circle ? 'grid-cols-6 gap-2.5' : 'grid-cols-3 gap-2',
        )}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className={cn(
              'group relative overflow-hidden transition-all duration-200',
              circle
                ? cn(
                    'aspect-square rounded-full ring-2 ring-offset-2',
                    selectedId === item.id
                      ? 'ring-brand scale-110'
                      : 'ring-transparent hover:ring-foreground/30 hover:scale-105',
                  )
                : cn(
                    'aspect-[4/3] rounded-xl ring-2 ring-offset-1',
                    selectedId === item.id
                      ? 'ring-brand shadow-md'
                      : 'ring-transparent hover:ring-foreground/20 hover:shadow-sm',
                  ),
            )}
          >
            {renderItem(item)}
            {selectedId === item.id && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-brand/20">
                <Check className="size-3.5 text-brand drop-shadow-sm" />
              </span>
            )}
          </button>
        ))}
      </div>

      {items.length === 0 && (
        <p className="py-8 text-center text-xs text-muted-foreground/50">
          Nothing here yet
        </p>
      )}
    </div>
  )
}
