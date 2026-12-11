import { useState } from 'react'
import { Package, Check } from 'lucide-react'
import { formatPrice } from '@/lib/utils'

type ProductResult = {
  id: string
  name: string
  slug: string
  basePrice: string
  salePrice: string | null
  currencyCode: string
  primaryImageUrl: string | null
  variants: Array<{ id: string; name: string; priceAdjustment: string }>
}

export function ChatToolResult({
  toolName,
  state,
  output,
  onAddGift,
}: {
  toolName: string
  state: string
  output: unknown
  onAddGift?: (product: ProductResult) => void
}) {
  if (state !== 'output-available') {
    return (
      <div className="flex items-center gap-2 text-caption text-muted-foreground py-1">
        <span className="animate-pulse">Searching...</span>
      </div>
    )
  }

  if (toolName === 'searchProducts') {
    const data = output as { products: ProductResult[] }
    if (!data?.products?.length) {
      return <p className="text-caption text-muted-foreground py-1">No products found.</p>
    }
    return (
      <div className="flex gap-2 overflow-x-auto py-2 -mx-1 px-1">
        {data.products.map((p) => (
          <ProductMiniCard key={p.id} product={p} onAdd={onAddGift} />
        ))}
      </div>
    )
  }

  if (toolName === 'addGiftToNod') {
    const data = output as { productName?: string }
    return (
      <div className="inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-caption font-medium text-success-strong">
        <Package className="size-3" />
        Added {data?.productName ?? 'gift'} to your nod
      </div>
    )
  }

  if (toolName === 'getProductCategories') {
    return null
  }

  return null
}

function ProductMiniCard({
  product,
  onAdd,
}: {
  product: ProductResult
  onAdd?: (product: ProductResult) => void
}) {
  const [added, setAdded] = useState(false)
  const displayPrice = product.salePrice ?? product.basePrice

  const handleAdd = () => {
    onAdd?.(product)
    setAdded(true)
    setTimeout(() => setAdded(false), 1500)
  }

  return (
    <div className="flex-none w-36 rounded-lg border border-border bg-card p-2">
      <div className="aspect-square w-full rounded-md bg-muted overflow-hidden mb-2">
        {product.primaryImageUrl ? (
          <img
            src={product.primaryImageUrl}
            alt={product.name}
            className="size-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground">
            <Package className="size-8" />
          </div>
        )}
      </div>
      <p className="text-caption font-semibold leading-tight text-foreground line-clamp-2 mb-1">
        {product.name}
      </p>
      <p className="text-caption font-medium text-brand-strong">
        {formatPrice(displayPrice, product.currencyCode)}
      </p>
      {onAdd && (
        <button
          type="button"
          onClick={handleAdd}
          disabled={added}
          className={`mt-1.5 flex w-full items-center justify-center gap-1 rounded-md px-2 py-1 text-caption font-medium transition-colors ${
            added
              ? 'bg-success-soft text-success-strong'
              : 'bg-brand/10 text-brand-strong hover:bg-brand/20'
          }`}
        >
          {added ? (
            <>
              <Check className="size-3" /> Added
            </>
          ) : (
            'Add to nod'
          )}
        </button>
      )}
    </div>
  )
}
