import { useState, memo } from 'react'
import { Check, Package, CreditCard, Plus } from 'lucide-react'
import { cn, formatPrice } from '@/lib/utils'
import type { ProductCardItem } from './product-card'

type ProductRowProps = {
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
  /** Already among the sender's gifts: the image gets a ring. */
  inCart?: boolean
  onSelect: (slug: string) => void
  onAddToCart: (item: ProductCardItem) => void
}

/**
 * A product as a list row for the narrow gift drawer: text on the left, the
 * image on the right with a round add button on its corner.
 */
export const ProductRow = memo(function ProductRow({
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
  inCart,
  onSelect,
  onAddToCart,
}: ProductRowProps) {
  const [added, setAdded] = useState(false)

  const isStoreCredit = productType === 'store_credit'
  const needsChoice = isStoreCredit || variantCount > 0

  const displayPrice = salePrice && Number(salePrice) < Number(basePrice)
    ? salePrice
    : basePrice
  const price = isCustomAmount ? 'Custom amount' : formatPrice(displayPrice, currencyCode)

  const handleAdd = () => {
    if (needsChoice) {
      onSelect(slug)
      return
    }
    onAddToCart({ id, slug, name, imageUrl: primaryImageUrl, basePrice, salePrice, currencyCode })
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <div className="flex items-center gap-4 border-b border-border/60 py-3.5">
      <button
        type="button"
        onClick={() => onSelect(slug)}
        aria-label={`View ${name}`}
        className="min-w-0 flex-1 text-left"
      >
        <span className="block text-body-lg font-medium leading-snug text-foreground">{name}</span>
        {description && (
          <span className="mt-1 line-clamp-2 text-caption leading-relaxed text-muted-foreground">{description}</span>
        )}
        <span className="mt-1.5 block text-body font-semibold text-foreground">{price}</span>
      </button>

      <div className="relative size-[92px] shrink-0">
        <button
          type="button"
          onClick={() => onSelect(slug)}
          tabIndex={-1}
          aria-hidden="true"
          className={cn(
            'block size-full overflow-hidden rounded-[14px] bg-muted/50',
            inCart && 'ring-2 ring-brand',
          )}
        >
          {primaryImageUrl ? (
            <img src={primaryImageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center">
              {isStoreCredit ? (
                <CreditCard className="size-7 text-muted-foreground/30" />
              ) : (
                <Package className="size-7 text-muted-foreground/30" />
              )}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={handleAdd}
          disabled={added}
          aria-label={
            added
              ? `${name} added`
              : isStoreCredit
                ? `Select amount for ${name}`
                : needsChoice
                  ? `Choose options for ${name}`
                  : `Add ${name}, ${price}`
          }
          className={cn(
            'absolute -bottom-1.5 -right-1.5 flex size-11 items-center justify-center rounded-full shadow-md transition-colors',
            added
              ? 'bg-brand text-white'
              : 'border border-border bg-white text-foreground hover:border-brand/40',
          )}
        >
          {added ? <Check className="size-[18px]" /> : <Plus className="size-[18px]" />}
        </button>
      </div>
    </div>
  )
})
