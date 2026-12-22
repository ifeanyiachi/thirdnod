import { Gift, Plus } from 'lucide-react'
import { formatPrice } from '@/lib/utils'
import { GiftLine } from '@/components/nods/composer/gift-line'
import type { GiftItem } from '@/lib/gift-cart.types'

/**
 * The gift's place under the card. Empty, it invites a gift; filled, it lists
 * every gift with its quantity and Remove, and a way to add another.
 */
export function GiftSpace({
  items,
  recipientFirstName,
  fromPrice,
  onOpenStore,
  onQuantityChange,
  onRemove,
}: {
  items: GiftItem[]
  recipientFirstName: string | null
  fromPrice: { amount: number; currencyCode: string } | null
  onOpenStore: () => void
  onQuantityChange: (id: string, quantity: number) => void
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

  return (
    <div className="flex w-full flex-col gap-2.5">
      <ul aria-label="Selected gifts" className="flex flex-col gap-2.5">
        {items.map((item) => (
          <GiftLine key={item.id} item={item} onQuantityChange={onQuantityChange} onRemove={onRemove} />
        ))}
      </ul>
      <button
        type="button"
        onClick={onOpenStore}
        className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-white px-5 text-body font-medium text-foreground transition-colors hover:border-brand/40"
      >
        <Plus className="size-4 text-brand" />
        Add another gift
      </button>
    </div>
  )
}
