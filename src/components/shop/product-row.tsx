import { memo } from 'react'
import { Check, ChevronRight, CreditCard, Package } from 'lucide-react'
import { cn, formatPrice } from '@/lib/utils'
import { descriptionText } from '@/lib/product-description'
import { Badge } from '@/components/ui/badge'

type ProductRowProps = {
  slug: string
  name: string
  description: string | null
  primaryImageUrl: string | null
  basePrice: string
  salePrice: string | null
  currencyCode: string
  productType?: string | null
  isCustomAmount?: boolean | null
  /** Already among the sender's gifts. */
  inCart?: boolean
  onSelect: (slug: string) => void
}

/**
 * A product in the narrow gift drawer: image on the left, details beside it.
 * The whole row opens the product, where it's added.
 */
export const ProductRow = memo(function ProductRow({
  slug,
  name,
  description,
  primaryImageUrl,
  basePrice,
  salePrice,
  currencyCode,
  productType,
  isCustomAmount,
  inCart,
  onSelect,
}: ProductRowProps) {
  const summary = descriptionText(description)
  const onSale = !!salePrice && Number(salePrice) < Number(basePrice)
  const Placeholder = productType === 'store_credit' ? CreditCard : Package

  return (
    <button
      type="button"
      onClick={() => onSelect(slug)}
      aria-label={`View ${name}${inCart ? ', added' : ''}`}
      className="group flex w-full items-center gap-4 rounded-2xl p-2.5 text-left transition-colors hover:bg-white"
    >
      <span
        className={cn(
          'flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted/60',
          inCart && 'ring-2 ring-brand',
        )}
      >
        {primaryImageUrl ? (
          <img src={primaryImageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <Placeholder className="size-7 text-muted-foreground/40" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-1 text-body-lg font-medium text-foreground">{name}</span>
        {summary && <span className="mt-0.5 line-clamp-2 text-caption text-muted-foreground">{summary}</span>}
        <span className="mt-1.5 flex items-center gap-2 text-body font-semibold text-foreground">
          {isCustomAmount ? 'Custom amount' : formatPrice(onSale ? salePrice : basePrice, currencyCode)}
          {onSale && !isCustomAmount && (
            <s className="text-caption font-normal text-muted-foreground">{formatPrice(basePrice, currencyCode)}</s>
          )}
          {inCart && (
            <Badge variant="count" shape="pill" className="bg-brand-soft text-brand-strong">
              <Check className="size-3" />
              Added
            </Badge>
          )}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
    </button>
  )
})
