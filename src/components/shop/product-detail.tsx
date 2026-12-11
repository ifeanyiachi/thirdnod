import { useEffect, useState } from 'react'
import { ArrowLeft, Check, AlertTriangle, ShoppingBag, CreditCard } from 'lucide-react'
import { getShopProduct } from '@/lib/shop.functions'
import { ProductImageGallery } from './product-image-gallery'
import { CreditAmountInput } from './credit-amount-input'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

type ProductData = Awaited<ReturnType<typeof getShopProduct>>

export function ProductDetail({
  slug,
  onBack,
  onAddItem,
  country,
  addLabel,
  stacked,
}: {
  slug: string
  onBack: () => void
  onAddItem: (item: GiftItem) => void
  country?: string
  addLabel?: string
  /** One column (photo above details), for narrow containers like the gift drawer. */
  stacked?: boolean
}) {
  const [product, setProduct] = useState<ProductData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null)
  const [addedFeedback, setAddedFeedback] = useState(false)
  const [creditAmount, setCreditAmount] = useState<number | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    getShopProduct({ data: { slug, country } })
      .then((data) => {
        setProduct(data)
        if (data.variants.length > 0) {
          setSelectedVariant(data.variants[0].id)
        }
      })
      .catch(() => setError('Product not found'))
      .finally(() => setLoading(false))
  }, [slug])

  if (loading) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <Skeleton className="h-8 w-32" />
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="aspect-square rounded-xl" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-20 w-full" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-12">
        <p className="text-muted-foreground">{error ?? 'Product not found'}</p>
        <Button variant="outline" onClick={onBack}>
          Go back
        </Button>
      </div>
    )
  }

  const isStoreCredit = product.productType === 'store_credit'
  const activeVariant = product.variants.find((v) => v.id === selectedVariant)
  const displayPrice = activeVariant
    ? (Number(product.basePrice) + Number(activeVariant.priceAdjustment)).toString()
    : product.basePrice
  const hasDiscount = product.salePrice && Number(product.salePrice) < Number(product.basePrice)
  const finalPrice = isStoreCredit && product.isCustomAmount && creditAmount
    ? creditAmount.toString()
    : hasDiscount
      ? product.salePrice!
      : displayPrice

  const isLowStock = (product.stockQuantity ?? 0) <= (product.lowStockThreshold ?? 10)

  const canAdd = isStoreCredit
    ? product.isCustomAmount ? creditAmount !== null : true
    : (product.stockQuantity ?? 0) > 0 && !(activeVariant && (activeVariant.stockQuantity ?? 0) <= 0)

  return (
    <div className="flex flex-col overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background px-6 py-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to gifts"
          className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h2 className="truncate text-body font-medium">{product.name}</h2>
      </div>

      <div className={cn('grid gap-8 p-6', !stacked && 'md:grid-cols-2')}>
        <ProductImageGallery images={product.images.map(i => ({ ...i, isPrimary: i.isPrimary ?? false }))} />

        <div className="flex flex-col gap-5">
          <div>
            <h1 className="text-title-lg font-bold">{product.name}</h1>
            {product.categoryNames.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {product.categoryNames.map((name) => (
                  <Badge key={name} variant="secondary">
                    {name}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {isStoreCredit && product.isCustomAmount ? (
            <CreditAmountInput
              maxAmount={product.customAmountMax ? Number(product.customAmountMax) : undefined}
              currencyCode={product.currencyCode}
              value={creditAmount}
              onChange={setCreditAmount}
            />
          ) : (
            <div className="flex items-baseline gap-3">
              {hasDiscount ? (
                <>
                  <span
                    className="text-title-lg font-bold"
                    style={{ color: 'var(--brand)' }}
                  >
                    {formatPrice(product.salePrice!, product.currencyCode)}
                  </span>
                  <span className="text-body-lg text-muted-foreground line-through">
                    {formatPrice(product.basePrice, product.currencyCode)}
                  </span>
                </>
              ) : (
                <span className="text-title-lg font-bold">
                  {formatPrice(finalPrice, product.currencyCode)}
                </span>
              )}
            </div>
          )}

          {product.description && (
            <p className="text-body leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          )}

          {!isStoreCredit && product.variants.length > 0 && (
            <div className="flex flex-col gap-2">
              <Label variant="overline">
                Options
              </Label>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const variantPrice = Number(product.basePrice) + Number(v.priceAdjustment)
                  const isSelected = v.id === selectedVariant
                  const outOfStock = (v.stockQuantity ?? 0) <= 0
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={outOfStock}
                      onClick={() => setSelectedVariant(v.id)}
                      className={cn(
                        'flex flex-col rounded-lg border px-3 py-2 text-left text-body transition-colors',
                        isSelected
                          ? 'border-foreground bg-foreground/5 font-medium'
                          : 'border-border hover:border-foreground/30',
                        outOfStock && 'cursor-not-allowed opacity-40',
                      )}
                    >
                      <span>{v.name}</span>
                      {Number(v.priceAdjustment) !== 0 && (
                        <span className="text-caption text-muted-foreground">
                          {formatPrice(variantPrice.toString(), product.currencyCode)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {isStoreCredit ? (
            <div className="flex items-center gap-2 text-body">
              <CreditCard className="size-4 text-brand" />
              <span className="text-muted-foreground">
                Digital delivery — no shipping required
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-body">
              {isLowStock ? (
                <>
                  <AlertTriangle className="size-4 text-warning-strong" />
                  <span className="text-warning-strong">
                    Low stock — {product.stockQuantity} left
                  </span>
                </>
              ) : (
                <>
                  <Check className="size-4 text-success-strong" />
                  <span className="text-success-strong">In stock</span>
                </>
              )}
            </div>
          )}

          <Button
            variant="brand"
            size="lg"
            disabled={!canAdd || addedFeedback}
            className="mt-2 w-full"
            onClick={() => {
              const primaryImage = product.images.find((i) => i.isPrimary) ?? product.images[0]
              const item: GiftItem = {
                id: crypto.randomUUID(),
                productId: product.id,
                productName: product.name,
                productSlug: product.slug,
                imageUrl: primaryImage?.imageUrl ?? null,
                currencyCode: product.currencyCode,
                variantId: activeVariant?.id ?? null,
                variantName: activeVariant?.name ?? null,
                unitPrice: finalPrice,
                originalPrice: hasDiscount ? displayPrice : null,
                quantity: 1,
              }
              onAddItem(item)
              setAddedFeedback(true)
              setTimeout(() => setAddedFeedback(false), 1500)
            }}
          >
            {addedFeedback ? (
              <>
                <Check className="size-4" />
                Added!
              </>
            ) : isStoreCredit ? (
              <>
                <CreditCard className="size-4" />
                {product.isCustomAmount && creditAmount
                  ? `Add ${formatPrice(creditAmount.toString(), product.currencyCode)} credit`
                  : `Add ${formatPrice(product.basePrice, product.currencyCode)} credit`}
              </>
            ) : (
              <>
                <ShoppingBag className="size-4" />
                {addLabel ?? 'Add to gift'}
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
