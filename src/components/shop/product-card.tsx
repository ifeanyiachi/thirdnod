import { Package, Star } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { formatPrice } from '@/lib/utils'
import { cn } from '@/lib/utils'

type ProductCardProps = {
  slug: string
  name: string
  primaryImageUrl: string | null
  basePrice: string
  salePrice: string | null
  currencyCode: string
  isFeatured: boolean
  variantCount: number
  onSelect: (slug: string) => void
  className?: string
}

export function ProductCard({
  slug,
  name,
  primaryImageUrl,
  basePrice,
  salePrice,
  currencyCode,
  isFeatured,
  variantCount,
  onSelect,
  className,
}: ProductCardProps) {
  const hasDiscount = salePrice && Number(salePrice) < Number(basePrice)

  return (
    <button
      type="button"
      onClick={() => onSelect(slug)}
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl bg-card text-left ring-1 ring-foreground/10 transition-shadow hover:shadow-md',
        className,
      )}
    >
      <div className="relative aspect-square bg-muted/50">
        {primaryImageUrl ? (
          <img
            src={primaryImageUrl}
            alt={name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="size-10 text-muted-foreground/30" />
          </div>
        )}
        {isFeatured && (
          <Badge
            className="absolute left-2 top-2 gap-1 rounded-full"
            style={{ backgroundColor: 'oklch(0.61 0.17 25)', borderColor: 'transparent', color: '#fff' }}
          >
            <Star className="size-3 fill-current" />
            Featured
          </Badge>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="line-clamp-2 text-sm font-medium leading-tight">{name}</p>

        <div className="mt-auto flex items-baseline gap-2">
          {hasDiscount ? (
            <>
              <span className="text-sm font-semibold" style={{ color: 'oklch(0.61 0.17 25)' }}>
                {formatPrice(salePrice, currencyCode)}
              </span>
              <span className="text-xs text-muted-foreground line-through">
                {formatPrice(basePrice, currencyCode)}
              </span>
            </>
          ) : (
            <span className="text-sm font-semibold">
              {formatPrice(basePrice, currencyCode)}
            </span>
          )}
        </div>

        {variantCount > 0 && (
          <p className="text-xs text-muted-foreground">
            {variantCount} variant{variantCount !== 1 ? 's' : ''}
          </p>
        )}
      </div>
    </button>
  )
}
