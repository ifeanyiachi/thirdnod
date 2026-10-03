import { Gift, Package } from 'lucide-react'
import { cn, formatPrice } from '@/lib/utils'
import type { SendRowGift } from '@/components/nods/composer/send-row'

/**
 * The wide-screen gifts pane: a few picks that follow the message, and the
 * full shop one click away. Picks stay after they're added so the sender can
 * take them back out or add another.
 */
export function GiftPicksPane({
  gifts,
  hasMessage,
  recipientFirstName,
  addedProductIds,
  onAdd,
  onRemove,
  onChoose,
  onBrowse,
}: {
  gifts: SendRowGift[]
  hasMessage: boolean
  recipientFirstName: string | null
  addedProductIds: Set<string>
  onAdd: (gift: SendRowGift) => void
  onRemove: (gift: SendRowGift) => void
  onChoose: (gift: SendRowGift) => void
  onBrowse: () => void
}) {
  const picks = hasMessage ? gifts : []

  return (
    <div className="flex flex-1 flex-col justify-center gap-6 overflow-y-auto px-7 py-7">
      <div className="flex flex-col items-center gap-2.5 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-brand/10">
          <Gift className="size-6 text-brand" />
        </span>
        <h2 className="font-heading text-[22px] font-normal text-foreground">
          A gift{recipientFirstName ? ` for ${recipientFirstName}` : ''}?
        </h2>
        <p className="max-w-[280px] text-[13px] leading-relaxed text-muted-foreground">
          {hasMessage
            ? 'Suggestions change as your message does.'
            : 'Write your note and a few gifts to suit it will show here.'}
        </p>
      </div>

      {picks.length > 0 && (
        <ul aria-label="Suggested gifts" className="flex flex-col gap-2.5">
          {picks.map((gift) => {
            const added = addedProductIds.has(gift.id)
            const price = formatPrice(gift.unitPrice, gift.currencyCode)
            return (
              <li
                key={gift.id}
                className={cn(
                  'flex items-center gap-3.5 rounded-2xl bg-white p-2.5',
                  added ? 'border-2 border-brand' : 'border border-border',
                )}
              >
                <span className="block size-16 shrink-0 overflow-hidden rounded-xl bg-muted/50">
                  {gift.imageUrl ? (
                    <img src={gift.imageUrl} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <Package className="size-5 text-muted-foreground/40" />
                    </span>
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-sm leading-snug text-foreground">{gift.name}</span>
                  <span className="mt-0.5 block text-[13px] font-semibold text-foreground">{price}</span>
                </span>
                <button
                  type="button"
                  onClick={() => (added ? onRemove(gift) : gift.needsChoice ? onChoose(gift) : onAdd(gift))}
                  aria-label={
                    added
                      ? `Remove ${gift.name}`
                      : gift.needsChoice
                        ? `Choose options for ${gift.name}, ${price}`
                        : `Add ${gift.name}, ${price}`
                  }
                  className={cn(
                    'h-11 min-w-[72px] shrink-0 rounded-full px-3.5 text-[13px] font-semibold transition-colors',
                    added
                      ? 'bg-brand text-white hover:bg-brand/90'
                      : 'border border-border bg-white text-foreground hover:border-brand/40',
                  )}
                >
                  {added ? 'Added' : gift.needsChoice ? 'Choose' : 'Add'}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={onBrowse}
          className="h-11 rounded-full border border-border bg-white px-5 text-sm font-medium text-foreground transition-colors hover:border-brand/40"
        >
          Browse all gifts
        </button>
        <span className="text-xs text-muted-foreground">Or send it without one.</span>
      </div>
    </div>
  )
}
