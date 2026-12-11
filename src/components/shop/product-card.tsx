import { useState, memo } from 'react'
import { Check, Package, CreditCard } from 'lucide-react'
import { formatPrice } from '@/lib/utils'
import { cn } from '@/lib/utils'

export type ProductCardItem = {
  id: string
  slug: string
  name: string
  imageUrl: string | null
  basePrice: string
  salePrice: string | null
  currencyCode: string
}

type ProductCardProps = {
  id: string
  slug: string
  name: string
  description: string | null
  primaryImageUrl: string | null
  basePrice: string
  salePrice: string | null
  currencyCode: string
  variantCount: number
  productType?: string | null
  isCustomAmount?: boolean | null
  onSelect: (slug: string) => void
  onAddToCart?: (item: ProductCardItem) => void
  addLabel?: string
  className?: string
}

export const ProductCard = memo(function ProductCard({
  id,
  slug,
  name,
  description,
  primaryImageUrl,
  basePrice,
  salePrice,
  currencyCode,
  variantCount,
  productType,
  isCustomAmount,
  onSelect,
  onAddToCart,
  addLabel,
  className,
}: ProductCardProps) {
  const [added, setAdded] = useState(false)

  const isStoreCredit = productType === 'store_credit'

  const displayPrice = salePrice && Number(salePrice) < Number(basePrice)
    ? salePrice
    : basePrice

  const handleAddToCart = () => {
    if (isStoreCredit || variantCount > 0) {
      onSelect(slug)
      return
    }
    onAddToCart?.({
      id,
      slug,
      name,
      imageUrl: primaryImageUrl,
      basePrice,
      salePrice,
      currencyCode,
    })
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <div className={cn('flex flex-col', className)}>
      <button
        type="button"
        onClick={() => onSelect(slug)}
        aria-label={`View ${name}`}
        className="group aspect-square overflow-hidden rounded-xl border border-border/60 bg-muted/30 transition-shadow hover:shadow-md"
      >
        {primaryImageUrl ? (
          <img
            src={primaryImageUrl}
            alt={name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            {isStoreCredit ? (
              <CreditCard className="size-10 text-muted-foreground/30" />
            ) : (
              <Package className="size-10 text-muted-foreground/30" />
            )}
          </div>
        )}
      </button>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <p className="text-body font-semibold leading-tight text-foreground">{name}</p>
        <span className="shrink-0 text-body font-bold text-brand-strong">
          {isCustomAmount
            ? 'Custom amount'
            : formatPrice(displayPrice, currencyCode)}
        </span>
      </div>

      {description && (
        <p className="mt-1 line-clamp-2 text-caption leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}

      <button
        type="button"
        onClick={handleAddToCart}
        disabled={added}
        className={cn(
          'mt-3 flex items-center gap-1.5 self-start rounded-md px-4 py-1.5 text-caption font-medium transition-colors',
          added
            ? 'bg-success-soft text-success-strong'
            : 'bg-foreground/10 text-foreground hover:bg-foreground/20',
        )}
      >
        {added ? (
          <>
            <Check className="size-3" />
            Item added
          </>
        ) : isStoreCredit ? (
          'Select amount'
        ) : (
          addLabel ?? 'Add to cart'
        )}
      </button>
    </div>
  )
})
