import { useEffect, useState } from 'react'
import { ArrowLeft, Check, AlertTriangle, ShoppingBag } from 'lucide-react'
import { getShopProduct } from '@/lib/shop.functions'
import { ProductImageGallery } from './product-image-gallery'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

type ProductData = Awaited<ReturnType<typeof getShopProduct>>

export function ProductDetail({
  slug,
  onBack,
  onAddItem,
  country,
}: {
  slug: string
  onBack: () => void
  onAddItem: (item: GiftItem) => void
  country?: string
}) {
  const [product, setProduct] = useState<ProductData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedVariant, setSelectedVariant] = useState<string | null>(null)
  const [addedFeedback, setAddedFeedback] = useState(false)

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

  const activeVariant = product.variants.find((v) => v.id === selectedVariant)
  const displayPrice = activeVariant
    ? (Number(product.basePrice) + Number(activeVariant.priceAdjustment)).toString()
    : product.basePrice
  const hasDiscount = product.salePrice && Number(product.salePrice) < Number(product.basePrice)
  const finalPrice = hasDiscount ? product.salePrice! : displayPrice

  const isLowStock = product.stockQuantity <= (product.lowStockThreshold ?? 10)

  return (
    <div className="flex flex-col overflow-y-auto">
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b bg-background px-6 py-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-5" />
        </button>
        <h2 className="truncate text-sm font-medium">{product.name}</h2>
      </div>

      <div className="grid gap-8 p-6 md:grid-cols-2">
        <ProductImageGallery images={product.images} />

        <div className="flex flex-col gap-5">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{product.name}</h1>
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

          <div className="flex items-baseline gap-3">
            {hasDiscount ? (
              <>
                <span
                  className="text-2xl font-bold"
                  style={{ color: 'oklch(0.61 0.17 25)' }}
                >
                  {formatPrice(product.salePrice!, product.currencyCode)}
                </span>
                <span className="text-base text-muted-foreground line-through">
                  {formatPrice(product.basePrice, product.currencyCode)}
                </span>
              </>
            ) : (
              <span className="text-2xl font-bold">
                {formatPrice(finalPrice, product.currencyCode)}
              </span>
            )}
          </div>

          {product.description && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {product.description}
            </p>
          )}

          {product.variants.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Options
              </p>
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
                        'flex flex-col rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                        isSelected
                          ? 'border-foreground bg-foreground/5 font-medium'
                          : 'border-border hover:border-foreground/30',
                        outOfStock && 'cursor-not-allowed opacity-40',
                      )}
                    >
                      <span>{v.name}</span>
                      {Number(v.priceAdjustment) !== 0 && (
                        <span className="text-xs text-muted-foreground">
                          {formatPrice(variantPrice.toString(), product.currencyCode)}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-sm">
            {isLowStock ? (
              <>
                <AlertTriangle className="size-4 text-amber-500" />
                <span className="text-amber-600">
                  Low stock — {product.stockQuantity} left
                </span>
              </>
            ) : (
              <>
                <Check className="size-4 text-emerald-500" />
                <span className="text-emerald-600">In stock</span>
              </>
            )}
          </div>

          <Button
            variant="brand"
            size="lg"
            disabled={product.stockQuantity <= 0 || (activeVariant && (activeVariant.stockQuantity ?? 0) <= 0) || addedFeedback}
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
            ) : (
              <>
                <ShoppingBag className="size-4" />
                Add to gift
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
