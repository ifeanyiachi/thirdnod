import { Gift, Package } from 'lucide-react'
import { formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

/**
 * The gift's place under the card. Empty, it invites a gift; filled, it shows
 * the first one (and how many more) with Change and Remove.
 */
export function GiftSpace({
  items,
  recipientFirstName,
  fromPrice,
  onOpenStore,
  onRemove,
}: {
  items: GiftItem[]
  recipientFirstName: string | null
  fromPrice: { amount: number; currencyCode: string } | null
  onOpenStore: () => void
  onRemove: (id: string) => void
}) {
  if (items.length === 0) {
    return (
      <button
        type="button"
        onClick={onOpenStore}
        className="flex w-full flex-col items-center gap-1 rounded-2xl border border-dashed border-border bg-white/60 px-4 py-4 transition-colors hover:border-brand/40 hover:bg-white"
      >
        <span className="flex items-center gap-2 text-body font-medium text-foreground">
          <Gift className="size-4 text-brand" />
          Add a gift{recipientFirstName ? ` for ${recipientFirstName}` : ''}
        </span>
        <span className="text-caption text-muted-foreground">
          Delivered with your nod{fromPrice ? ` · from ${formatPrice(fromPrice.amount.toString(), fromPrice.currencyCode)}` : ''}
        </span>
      </button>
    )
  }

  const [first, ...rest] = items
  return (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-border bg-white p-3">
      <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-muted/50">
        {first.imageUrl ? (
          <img src={first.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Package className="size-5 text-muted-foreground/40" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-medium text-foreground">{first.productName}</p>
        <p className="text-caption text-muted-foreground">
          {formatPrice(first.unitPrice, first.currencyCode)}
          {first.quantity > 1 && ` × ${first.quantity}`}
          {first.variantName && ` · ${first.variantName}`}
          {rest.length > 0 && <span className="font-medium text-foreground"> · +{rest.length} more</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onOpenStore}
          className="rounded-full px-2.5 py-1.5 text-caption font-medium text-foreground hover:bg-muted"
        >
          Change
        </button>
        <button
          type="button"
          onClick={() => onRemove(first.id)}
          aria-label={`Remove ${first.productName}`}
          className="rounded-full px-2.5 py-1.5 text-caption font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          Remove
        </button>
      </div>
    </div>
  )
}
