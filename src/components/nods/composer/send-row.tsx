import { Package, Plus } from 'lucide-react'
import { formatPrice } from '@/lib/utils'
import type { getSendRowGifts } from '@/lib/shop.functions'

export type SendRowGift = Awaited<ReturnType<typeof getSendRowGifts>>['gifts'][number]

/**
 * A few gifts right before Send. One tap adds a gift; one that needs a choice
 * (a variant, a credit amount) opens its product page instead.
 */
export function SendRow({
  gifts,
  recipientFirstName,
  onAdd,
  onChoose,
  onSeeAll,
}: {
  gifts: SendRowGift[]
  recipientFirstName: string | null
  onAdd: (gift: SendRowGift) => void
  onChoose: (gift: SendRowGift) => void
  onSeeAll: () => void
}) {
  if (gifts.length === 0) return null

  return (
    <section aria-label="Suggested gifts" className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-caption font-medium text-foreground">
          Add a gift{recipientFirstName ? ` for ${recipientFirstName}` : ''}?
        </h3>
        <button type="button" onClick={onSeeAll} className="text-caption font-medium text-brand-strong hover:underline">
          See all
        </button>
      </div>
      <ul className="grid grid-cols-3 gap-2">
        {gifts.map((gift) => {
          const price = formatPrice(gift.unitPrice, gift.currencyCode)
          return (
            <li key={gift.id}>
              <button
                type="button"
                onClick={() => (gift.needsChoice ? onChoose(gift) : onAdd(gift))}
                aria-label={gift.needsChoice ? `Choose options for ${gift.name}, ${price}` : `Add ${gift.name}, ${price}`}
                className="group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-white text-left transition-colors hover:border-brand/40"
              >
                <span className="relative block aspect-square w-full bg-muted/50">
                  {gift.imageUrl ? (
                    <img src={gift.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <Package className="size-5 text-muted-foreground/40" />
                    </span>
                  )}
                  <span className="absolute bottom-1 right-1 flex size-6 items-center justify-center rounded-full bg-white text-foreground shadow group-hover:bg-brand group-hover:text-white">
                    <Plus className="size-3.5" />
                  </span>
                </span>
                <span className="block px-2 pb-2 pt-1.5">
                  <span className="line-clamp-1 block text-micro leading-tight text-foreground">{gift.name}</span>
                  <span className="mt-0.5 block text-micro font-semibold text-foreground">{price}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
