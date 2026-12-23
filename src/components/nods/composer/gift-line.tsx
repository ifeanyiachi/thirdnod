import { Minus, Package, Plus } from 'lucide-react'
import { formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

/** The server's limit per gift (MAX_ITEM_QUANTITY in cart.functions.ts). */
const MAX_QUANTITY = 99

const stepClass =
  'flex size-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted disabled:opacity-35 md:size-8'

/** One chosen gift: photo, price, how many, and Remove. */
export function GiftLine({
  item,
  onQuantityChange,
  onRemove,
}: {
  item: GiftItem
  onQuantityChange: (id: string, quantity: number) => void
  onRemove: (id: string) => void
}) {
  return (
    <li className="flex gap-3 rounded-2xl border border-border bg-white p-3">
      <span className="size-16 shrink-0 overflow-hidden rounded-xl bg-muted/50">
        {item.imageUrl ? (
          <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center">
            <Package className="size-5 text-muted-foreground/40" />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-body font-medium text-foreground">{item.productName}</p>
        {item.variantName && <p className="text-caption text-muted-foreground">{item.variantName}</p>}
        <p className="mt-0.5 text-body-sm font-semibold tabular-nums text-foreground">
          {formatPrice((Number(item.unitPrice) * item.quantity).toString(), item.currencyCode)}
        </p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div role="group" aria-label={`Quantity of ${item.productName}`} className="flex items-center rounded-full border border-border">
            <button
              type="button"
              aria-label={`One less ${item.productName}`}
              disabled={item.quantity <= 1}
              onClick={() => onQuantityChange(item.id, item.quantity - 1)}
              className={stepClass}
            >
              <Minus className="size-3.5" />
            </button>
            <span aria-live="polite" className="min-w-5 text-center text-body-sm font-medium tabular-nums">{item.quantity}</span>
            <button
              type="button"
              aria-label={`One more ${item.productName}`}
              disabled={item.quantity >= MAX_QUANTITY}
              onClick={() => onQuantityChange(item.id, item.quantity + 1)}
              className={stepClass}
            >
              <Plus className="size-3.5" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={`Remove ${item.productName}`}
            className="h-11 px-2 text-caption font-medium text-muted-foreground hover:text-brand-strong md:h-8"
          >
            Remove
          </button>
        </div>
      </div>
    </li>
  )
}
