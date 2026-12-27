import { useEffect, useState } from 'react'
import { Check, Gift, ImagePlus, ShoppingCart, X } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { GIFT_BOX_MAX, giftBoxTotal, type GiftBox, type GiftBoxItem, type GiftMode } from '@/lib/group-gift-payload'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadCustomGiftImage } from '@/lib/upload.functions'
import { cn, formatPrice } from '@/lib/utils'
import { textareaFieldClass } from '@/components/ui/input'
import { flow } from './group-flow'

export const GIFT_MODE_LABELS: Record<GiftMode, string> = {
  none: 'No gift',
  collective: 'Chip in together',
  individual: 'Everyone brings their own',
}
const MODE_HINTS: Record<GiftMode, string> = {
  none: 'Just the nod. You can add a gift later.',
  collective: 'Everyone pledges toward one gift.',
  individual: 'Each person can attach a gift when they sign.',
}
const MODES: GiftMode[] = ['none', 'collective', 'individual']

const naira = (amount: number) => formatPrice(String(amount), 'NGN')

/** The gift choice and gift box, in the create flow and in settings. Pledges only: amounts are tracked, never charged. */
export function GiftStep({
  mode,
  onMode,
  box,
  onBox,
}: {
  mode: GiftMode
  onMode: (mode: GiftMode) => void
  box: GiftBox
  onBox: (next: Partial<GiftBox>) => void
}) {
  const [adding, setAdding] = useState<'shop' | 'custom' | null>(null)
  const { items } = box
  const full = items.length >= GIFT_BOX_MAX
  const close = () => setAdding(null)

  const addButtons = (
    <div className="flex flex-wrap gap-2.5">
      <button type="button" onClick={() => setAdding('shop')} className={flow.primary}>
        Add from shop
      </button>
      <button type="button" disabled={full} onClick={() => setAdding('custom')} className={flow.outline}>
        Add custom
      </button>
    </div>
  )

  return (
    <>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Gift</legend>
        {MODES.map((m) => (
          <label
            key={m}
            className={cn(
              'flex min-h-15 cursor-pointer items-center gap-3.5 rounded-2xl border-[1.5px] px-4 py-2.5 has-focus-visible:ring-2 has-focus-visible:ring-ring',
              mode === m ? 'border-gather-accent bg-gather-surface' : 'border-paper-edge bg-card',
            )}
          >
            <input
              type="radio"
              name="gift-mode"
              checked={mode === m}
              onChange={() => onMode(m)}
              aria-label={GIFT_MODE_LABELS[m]}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={cn(
                'grid size-5 shrink-0 place-items-center rounded-full border-2',
                mode === m ? 'border-gather-accent' : 'border-paper-edge',
              )}
            >
              {mode === m && <span className="size-2.5 rounded-full bg-gather-accent" />}
            </span>
            <span className="flex flex-col">
              <span className="text-body-lg font-semibold">{GIFT_MODE_LABELS[m]}</span>
              <span className="text-body text-muted-foreground">{MODE_HINTS[m]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {mode === 'collective' && items.length === 0 && (
        <div className="flex flex-col items-center gap-4 rounded-3xl border-[1.5px] border-dashed border-muted-foreground/70 px-5 py-8 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-gather-surface-2 text-gather-ink">
            <ShoppingCart aria-hidden="true" className="size-6" />
          </span>
          <p className="text-body-lg">
            <span className="block font-semibold">Your gift box is empty</span>
            <span className="text-muted-foreground">Add what everyone will chip in for.</span>
          </p>
          {addButtons}
        </div>
      )}

      {mode === 'collective' && items.length > 0 && (
        <div className="flex flex-col gap-3.5">
          {addButtons}
          <div className="rounded-3xl border border-paper-edge px-4 py-1">
            <ul>
              {items.map((item) => (
                <li key={item.key} className="flex min-h-17 items-center gap-3 border-b border-border">
                  <Thumb imageUrl={item.imageUrl} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words text-body-lg font-semibold">{item.name}</span>
                    <span className="text-body text-muted-foreground">
                      {naira(item.price)} · {item.productId ? 'Shop' : 'Custom'}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => onBox({ items: items.filter((i) => i.key !== item.key) })}
                    className="min-h-11 cursor-pointer px-1 text-body-lg font-semibold text-brand-strong"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <p className="flex min-h-12 items-center justify-between gap-3 text-body-lg font-semibold">
              <span>Total</span>
              <span>{naira(giftBoxTotal(items))}</span>
            </p>
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-3">
            <label className={flow.label}>
              Pledge goal
              <NairaInput value={box.goal ?? String(giftBoxTotal(items))} onChange={(goal) => onBox({ goal })} />
            </label>
            <label className={flow.label}>
              <span>
                Where to send it <span className={flow.optional}>(optional)</span>
              </span>
              <input
                value={box.fundingAccountDetails}
                onChange={(e) => onBox({ fundingAccountDetails: e.target.value })}
                placeholder="Bank details or link"
                maxLength={1000}
                className={flow.input}
              />
            </label>
          </div>
          <p className="text-body text-muted-foreground">Pledges, not payments. Nothing is charged.</p>
        </div>
      )}

      <Dialog open={adding === 'custom'} onOpenChange={close}>
        <CustomGiftForm
          onClose={close}
          onAdd={(item) => {
            onBox({ items: [...items, item] })
            close()
          }}
        />
      </Dialog>
      <Dialog open={adding === 'shop'} onOpenChange={close}>
        <ShopPicker
          items={items}
          onClose={close}
          onSave={(next) => {
            onBox({ items: next })
            close()
          }}
        />
      </Dialog>
    </>
  )
}

function Thumb({ imageUrl }: { imageUrl: string | null }) {
  return imageUrl ? (
    <img src={imageUrl} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
  ) : (
    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-gather-surface-2 text-gather-ink">
      <Gift aria-hidden="true" className="size-5" />
    </span>
  )
}

function NairaInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <span className="relative block">
      <span aria-hidden="true" className="absolute inset-y-0 left-4 flex items-center text-body-lg text-muted-foreground">
        ₦
      </span>
      <input
        type="number"
        min="0"
        inputMode="numeric"
        placeholder="0"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(flow.input, 'pl-9')}
      />
    </span>
  )
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-secondary text-foreground"
    >
      <X aria-hidden="true" className="size-4.5" />
    </button>
  )
}

function CustomGiftForm({ onAdd, onClose }: { onAdd: (item: GiftBoxItem) => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [note, setNote] = useState('')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = !!name.trim() && price.trim() !== '' && Number(price) >= 0 && !uploading

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      setImageUrl((await uploadCustomGiftImage({ data: formData })).publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload the photo')
    } finally {
      setUploading(false)
    }
  }

  return (
    <DialogContent className="max-h-[calc(100dvh-2.5rem)] max-w-[480px] overflow-y-auto rounded-3xl p-7">
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!ready) return
          onAdd({ key: crypto.randomUUID(), name: name.trim(), note: note.trim(), price: Number(price), imageUrl })
        }}
      >
        <div className="flex items-center justify-between gap-4">
          <DialogTitle className="text-title-lg">Add a custom gift</DialogTitle>
          <CloseButton label="Close" onClick={onClose} />
        </div>
        <label className={flow.label}>
          What is it?
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. A spa day" maxLength={255} className={flow.input} />
        </label>
        <label className={flow.label}>
          Roughly how much?
          <NairaInput value={price} onChange={setPrice} />
        </label>
        <label className={flow.label}>
          <span>
            A note <span className={flow.optional}>(optional)</span>
          </span>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why this, or where it’s from"
            maxLength={1000}
            className={cn(textareaFieldClass, 'resize-none')}
          />
        </label>
        <label className="flex min-h-15 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] border-dashed border-muted-foreground/70 p-2 pr-4 text-body-lg font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring">
          {imageUrl ? (
            <Thumb imageUrl={imageUrl} />
          ) : (
            <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-gather-surface-2 text-gather-ink">
              {uploading ? <Spinner size="sm" /> : <ImagePlus aria-hidden="true" className="size-5" />}
            </span>
          )}
          {uploading ? 'Uploading…' : imageUrl ? 'Change photo' : 'Add a photo (optional)'}
          <input type="file" accept="image/*" onChange={handlePhoto} disabled={uploading} className="sr-only" />
        </label>
        {error && (
          <p role="alert" className={flow.error}>
            {error}
          </p>
        )}
        <button type="submit" disabled={!ready} className={flow.primary}>
          Add gift
        </button>
      </form>
    </DialogContent>
  )
}

type Product = Awaited<ReturnType<typeof getShopProducts>>[number]

/** Full-screen shop: pick any number of gifts, or untick ones already in the box. */
function ShopPicker({
  items,
  onSave,
  onClose,
}: {
  items: GiftBoxItem[]
  onSave: (items: GiftBoxItem[]) => void
  onClose: () => void
}) {
  const [picked, setPicked] = useState(items)
  const [search, setSearch] = useState('')
  const [products, setProducts] = useState<Product[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    const term = search.trim()
    const timer = setTimeout(
      async () => {
        try {
          const list = await getShopProducts({ data: term ? { search: term } : {} })
          if (cancelled) return
          setProducts(list)
          setFailed(false)
        } catch {
          if (!cancelled) setFailed(true)
        }
      },
      term ? 250 : 0,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [search])

  const shopItems = picked.filter((i) => i.productId)
  const full = picked.length >= GIFT_BOX_MAX
  const hadShopItems = items.some((i) => i.productId)

  const toggle = (p: Product) =>
    setPicked((prev) =>
      prev.some((i) => i.productId === p.id)
        ? prev.filter((i) => i.productId !== p.id)
        : [
            ...prev,
            { key: p.id, productId: p.id, name: p.name, note: '', price: Number(p.salePrice ?? p.basePrice), imageUrl: p.primaryImageUrl },
          ],
    )

  return (
    <DialogContent className="mx-0 flex h-dvh max-w-none flex-col rounded-none p-0">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-border px-5 py-5 md:px-10 xl:px-14">
        <DialogTitle className="flex-1 text-title-lg">Add from the shop</DialogTitle>
        <input
          type="search"
          aria-label="Search gifts"
          placeholder="Search gifts"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={cn(flow.input, 'order-last sm:order-none sm:w-80')}
        />
        <CloseButton label="Close shop" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-7 md:px-10 xl:px-14">
        {failed ? (
          <p role="alert" className="py-10 text-center text-body-lg text-muted-foreground">
            The shop didn’t load. Try again, or add a custom gift.
          </p>
        ) : products === null ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : products.length === 0 ? (
          <p className="py-10 text-center text-body-lg text-muted-foreground">
            No gifts match that. Try another word, or add a custom gift.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-5">
            {products.map((p) => {
              const on = picked.some((i) => i.productId === p.id)
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && full}
                  onClick={() => toggle(p)}
                  className={cn(
                    'relative flex cursor-pointer flex-col gap-1.5 rounded-3xl p-2.5 pb-4 text-left disabled:cursor-default disabled:opacity-45',
                    on ? 'ring-[2.5px] ring-gather-accent' : 'ring-1 ring-border',
                  )}
                >
                  {p.primaryImageUrl ? (
                    <img src={p.primaryImageUrl} alt="" loading="lazy" className="mb-1.5 h-42 w-full rounded-2xl object-cover" />
                  ) : (
                    <span className="mb-1.5 grid h-42 w-full place-items-center rounded-2xl bg-gather-surface-2 text-gather-ink">
                      <Gift aria-hidden="true" className="size-10" />
                    </span>
                  )}
                  <span className="px-1 text-body-lg font-semibold">{p.name}</span>
                  <span className="px-1 text-body-lg text-muted-foreground">
                    {formatPrice(p.salePrice ?? p.basePrice, p.currencyCode)}
                  </span>
                  {on && (
                    <span className="absolute right-4.5 top-4.5 grid size-7.5 place-items-center rounded-full bg-gather-accent text-white">
                      <Check aria-hidden="true" className="size-4" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 md:px-10 xl:px-14">
        <p aria-live="polite" className="text-body-lg font-semibold">
          {shopItems.length ? `${shopItems.length} selected, ${naira(giftBoxTotal(shopItems))}` : 'Nothing selected'}
          {full && ` (a gift box holds ${GIFT_BOX_MAX})`}
        </p>
        <button type="button" disabled={!shopItems.length && !hadShopItems} onClick={() => onSave(picked)} className={flow.primary}>
          {shopItems.length ? 'Add to gift box' : hadShopItems ? 'Update gift box' : 'Add to gift box'}
        </button>
      </div>
    </DialogContent>
  )
}
