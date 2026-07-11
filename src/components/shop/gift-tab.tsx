import { Gift, Minus, Package, Plus, ShoppingBag, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

export function GiftTab({
  items,
  onBrowse,
  onRemoveItem,
  onUpdateQuantity,
}: {
  items: GiftItem[]
  onBrowse: () => void
  onRemoveItem: (id: string) => void
  onUpdateQuantity: (id: string, quantity: number) => void
}) {
  if (items.length === 0) {
    return (
      <div className="mt-5 flex min-h-[340px] flex-col items-center justify-center gap-4 rounded-2xl border border-border bg-white">
        <Gift className="size-10 text-muted-foreground/40" />
        <p className="text-sm text-muted-foreground">
          Add a special gift to your nod
        </p>
        <Button variant="brand" onClick={onBrowse}>
          Browse gifts
        </Button>
      </div>
    )
  }

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice) * item.quantity,
    0,
  )
  const currency = items[0].currencyCode

  return (
    <div className="mt-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingBag className="size-4" />
          <span className="text-sm font-semibold">
            Your gifts ({items.reduce((s, i) => s + i.quantity, 0)})
          </span>
        </div>
        <Button variant="brand" size="sm" onClick={onBrowse}>
          Browse more
        </Button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-white">
        {items.map((item, index) => {
          const lineTotal = Number(item.unitPrice) * item.quantity
          return (
            <div
              key={item.id}
              className={`flex items-start gap-3 p-4 ${index > 0 ? 'border-t border-border' : ''}`}
            >
              <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted/50">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.productName}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <Package className="size-5 text-muted-foreground/30" />
                  </div>
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.productName}</p>
                    {item.variantName && (
                      <p className="text-xs text-muted-foreground">{item.variantName}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveItem(item.id)}
                    className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={item.quantity <= 1}
                      onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                      className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted disabled:opacity-30"
                    >
                      <Minus className="size-3" />
                    </button>
                    <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                      className="flex size-7 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-muted"
                    >
                      <Plus className="size-3" />
                    </button>
                  </div>

                  <div className="text-right">
                    <p className="text-sm font-semibold">
                      {formatPrice(lineTotal.toString(), item.currencyCode)}
                    </p>
                    {item.quantity > 1 && (
                      <p className="text-xs text-muted-foreground">
                        {formatPrice(item.unitPrice, item.currencyCode)} each
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )
        })}

        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-4 py-3">
          <span className="text-sm font-medium text-muted-foreground">Subtotal</span>
          <span className="text-base font-bold">
            {formatPrice(subtotal.toString(), currency)}
          </span>
        </div>
      </div>
    </div>
  )
}
