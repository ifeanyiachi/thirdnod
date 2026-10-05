import { useEffect, useId, useState } from 'react'
import { Gift, Plus, X, ImagePlus, HandCoins, Check } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadCustomGiftImage } from '@/lib/upload.functions'
import {
  buildGiftPayload,
  isGiftDraftReady,
  suggestedGoal,
  type GiftDraft,
  type GiftMode,
  type GiftPayload,
  type GiftSource,
} from '@/lib/group-gift-payload'

/**
 * The single editor for a group card's gift, used by the create flow's gift
 * step and the dashboard's gift edit. The caller owns the mode (picked with
 * `GiftModeToggle`) and what happens on submit. Pledges only: amounts are
 * tracked, never charged.
 *
 * Gift models map onto the existing `gift_mode` enum:
 *   - none        → card only
 *   - collective  → one shared gift (shop pick or your own idea) + pledge goal
 *   - individual  → everyone brings their own (attached when they sign)
 */

export type { GiftMode }

type SelectedGift = { id: string; name: string; imageUrl: string | null; price: string }

type Product = Awaited<ReturnType<typeof getShopProducts>>[number]

export type GiftConfigInitial = {
  giftMode: GiftMode
  collectiveGift: SelectedGift | null
  collectiveGiftTarget: number | null
  customGiftItems: { name: string; description?: string; price: number; imageUrl?: string }[] | null
  fundingAccountDetails: string | null
}

type CustomItem = {
  id: string
  name: string
  description: string
  price: string
  imageUrl: string | null
  uploading: boolean
}

const SHOP_PREVIEW_COUNT = 6

const inputClass =
  'w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-2.5 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40'

export const GIFT_MODE_LABELS: Record<GiftMode, string> = {
  none: 'No gift',
  collective: 'Chip in together',
  individual: 'Everyone brings their own',
}

/** "Add a gift?" — the three gift models as one segmented control. */
export function GiftModeToggle({
  value,
  onChange,
  labelledBy,
}: {
  value: GiftMode
  onChange: (mode: GiftMode) => void
  labelledBy?: string
}) {
  const modes: GiftMode[] = ['none', 'collective', 'individual']
  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      className="grid grid-cols-3 gap-1 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 p-1"
    >
      {modes.map((mode) => {
        const active = value === mode
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(mode)}
            className={cn(
              'rounded-xl px-2 py-2.5 text-xs font-medium leading-tight transition-all sm:text-sm',
              active
                ? 'bg-[var(--gather-card)] text-[var(--gather-ink)] shadow-[0_2px_10px_rgba(30,26,23,0.08)] ring-1 ring-[var(--gather-accent)]/40'
                : 'text-[var(--gather-ink-soft)] hover:text-[var(--gather-ink)]',
            )}
          >
            {GIFT_MODE_LABELS[mode]}
          </button>
        )
      })}
    </div>
  )
}

export function GiftConfigForm({
  mode,
  initial,
  occasion,
  existingPledgeTotal = 0,
  onSubmit,
  submitLabel,
}: {
  mode: GiftMode
  initial: GiftConfigInitial
  /** Narrows the shop tab to gifts for this occasion. */
  occasion?: string | null
  existingPledgeTotal?: number
  /** Persist the gift. Throw to show an error and stay on the form. */
  onSubmit: (payload: GiftPayload) => Promise<void>
  submitLabel: string
}) {
  const ids = useId()
  const [source, setSource] = useState<GiftSource>(
    initial.customGiftItems && initial.customGiftItems.length > 0 ? 'custom' : 'shop',
  )
  const [shopGift, setShopGift] = useState<SelectedGift | null>(initial.collectiveGift)
  // The occasion's picks, tagged with the occasion they were loaded for.
  const [shopList, setShopList] = useState<{ occasion: string | null; list: Product[] } | null>(null)
  const [allProducts, setAllProducts] = useState<Product[] | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [customItems, setCustomItems] = useState<CustomItem[]>(() => {
    const items = (initial.customGiftItems ?? []).map((item) => ({
      id: crypto.randomUUID(),
      name: item.name,
      description: item.description ?? '',
      price: String(item.price),
      imageUrl: item.imageUrl ?? null,
      uploading: false,
    }))
    return items.length > 0
      ? items
      : [{ id: crypto.randomUUID(), name: '', description: '', price: '', imageUrl: null, uploading: false }]
  })
  // The goal follows the gift's price until the organizer types their own.
  const [goal, setGoal] = useState(
    initial.collectiveGiftTarget != null ? String(initial.collectiveGiftTarget) : '',
  )
  const [goalTouched, setGoalTouched] = useState(initial.collectiveGiftTarget != null)
  const [fundingAccountDetails, setFundingAccountDetails] = useState(initial.fundingAccountDetails ?? '')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const forOccasion = occasion ?? null
  const products = shopList?.occasion === forOccasion ? shopList.list : null
  const needsProducts = mode === 'collective' && source === 'shop' && products === null
  useEffect(() => {
    if (!needsProducts) return
    let cancelled = false
    setLoadingProducts(true)
    setShowAll(false)
    ;(async () => {
      try {
        let list = await getShopProducts({ data: forOccasion ? { occasion: forOccasion } : {} })
        // Every occasion pick out of stock: fall back to the whole shop.
        if (list.length === 0 && forOccasion) list = await getShopProducts({ data: {} })
        if (!cancelled) setShopList({ occasion: forOccasion, list })
      } catch {
        if (!cancelled) setShopList({ occasion: forOccasion, list: [] })
      } finally {
        if (!cancelled) setLoadingProducts(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [needsProducts, forOccasion])

  const seeAll = async () => {
    setShowAll(true)
    if (allProducts) return
    if (!forOccasion) {
      setAllProducts(products)
      return
    }
    setLoadingProducts(true)
    try {
      setAllProducts(await getShopProducts({ data: {} }))
    } catch {
      setAllProducts(products)
    } finally {
      setLoadingProducts(false)
    }
  }

  const updateCustomItem = (id: string, updates: Partial<CustomItem>) => {
    setCustomItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)))
  }
  const removeCustomItem = (id: string) => {
    setCustomItems((prev) => prev.filter((item) => item.id !== id))
  }
  const addCustomItem = () => {
    setCustomItems((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: '', description: '', price: '', imageUrl: null, uploading: false },
    ])
  }

  const handleImageUpload = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    updateCustomItem(itemId, { uploading: true })
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadCustomGiftImage({ data: formData })
      updateCustomItem(itemId, { imageUrl: result.publicUrl, uploading: false })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image')
      updateCustomItem(itemId, { uploading: false })
    }
  }

  const baseDraft: GiftDraft = {
    giftMode: mode,
    source,
    shopGiftId: shopGift?.id ?? null,
    customItems,
    goal: '',
    fundingAccountDetails,
  }
  const suggestion = suggestedGoal(baseDraft, shopGift?.price ?? null)
  const effectiveGoal = goalTouched ? goal : suggestion != null ? String(suggestion) : ''
  const draft: GiftDraft = { ...baseDraft, goal: effectiveGoal }
  const ready = isGiftDraftReady(draft)
  const uploading = customItems.some((item) => item.uploading)

  // Warn before dropping a shared pool that already has pledges against it.
  const wouldClearPledges =
    mode !== 'collective' && initial.giftMode === 'collective' && existingPledgeTotal > 0

  const handleSubmit = async () => {
    if (saving || !ready || uploading) return
    if (wouldClearPledges && !confirmClear) {
      setConfirmClear(true)
      return
    }
    setError(null)
    setSaving(true)
    try {
      await onSubmit(buildGiftPayload(draft))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save gift')
      setSaving(false)
    }
  }

  const visibleProducts = showAll
    ? (allProducts ?? products ?? [])
    : (products ?? []).slice(0, SHOP_PREVIEW_COUNT)
  // Keep the current pick visible even when it isn't in the loaded list.
  const pickedMissing = shopGift && !visibleProducts.some((p) => p.id === shopGift.id)
  const canSeeAll = !showAll && products !== null && (products.length > SHOP_PREVIEW_COUNT || !!forOccasion)

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {mode === 'individual' && (
        <div className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/60 p-5">
          <HandCoins className="size-5 text-[var(--gather-accent)]" />
          <p className="mt-2 text-sm font-medium text-[var(--gather-ink)]">Each person brings their own</p>
          <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
            When people sign the card, they can attach a gift of their own. There&rsquo;s nothing to set up
            and no budget to agree on.
          </p>
        </div>
      )}

      {mode === 'collective' && (
        <div className="space-y-5">
          <div role="tablist" aria-label="Gift source" className="flex gap-1 border-b border-[var(--gather-seat-dim)]">
            {(
              [
                ['shop', 'From the shop'],
                ['custom', 'Your own idea'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`${ids}-tab-${key}`}
                aria-selected={source === key}
                aria-controls={`${ids}-panel-${key}`}
                onClick={() => setSource(key)}
                className={cn(
                  '-mb-px border-b-2 px-3 pb-2.5 pt-1 text-sm font-medium transition-colors',
                  source === key
                    ? 'border-[var(--gather-accent)] text-[var(--gather-ink)]'
                    : 'border-transparent text-[var(--gather-ink-soft)] hover:text-[var(--gather-ink)]',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {source === 'shop' && (
            <div role="tabpanel" id={`${ids}-panel-shop`} aria-labelledby={`${ids}-tab-shop`} className="space-y-3">
              {products === null || (loadingProducts && showAll && !allProducts) ? (
                <div className="flex items-center justify-center py-10">
                  <Spinner className="size-5" />
                </div>
              ) : visibleProducts.length === 0 && !pickedMissing ? (
                <p className="rounded-xl border border-dashed border-[var(--gather-seat-dim)] py-6 text-center text-sm text-[var(--gather-ink-soft)]">
                  No gifts in the shop right now. Try your own idea instead.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {pickedMissing && shopGift && (
                    <ProductTile
                      name={shopGift.name}
                      imageUrl={shopGift.imageUrl}
                      price={formatPrice(shopGift.price, 'NGN')}
                      selected
                      onSelect={() => setShopGift(null)}
                    />
                  )}
                  {visibleProducts.map((product) => {
                    const price = product.salePrice ?? product.basePrice
                    const selected = shopGift?.id === product.id
                    return (
                      <ProductTile
                        key={product.id}
                        name={product.name}
                        imageUrl={product.primaryImageUrl}
                        price={formatPrice(price, product.currencyCode)}
                        selected={selected}
                        onSelect={() =>
                          setShopGift(
                            selected
                              ? null
                              : { id: product.id, name: product.name, imageUrl: product.primaryImageUrl, price },
                          )
                        }
                      />
                    )
                  })}
                </div>
              )}
              {canSeeAll && (
                <button
                  type="button"
                  onClick={seeAll}
                  className="w-full rounded-full border border-[var(--gather-seat-dim)] py-2 text-sm font-medium text-[var(--gather-ink)] transition-colors hover:border-[var(--gather-accent)]/60"
                >
                  See all gifts
                </button>
              )}
            </div>
          )}

          {source === 'custom' && (
            <div role="tabpanel" id={`${ids}-panel-custom`} aria-labelledby={`${ids}-tab-custom`} className="space-y-3">
              {customItems.map((item, index) => (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/60 p-4"
                >
                  <div className="flex items-start gap-2">
                    <div className="flex-1">
                      <label htmlFor={`${ids}-name-${index}`} className="text-sm font-medium text-[var(--gather-ink)]">
                        What is it?
                      </label>
                      <input
                        id={`${ids}-name-${index}`}
                        type="text"
                        value={item.name}
                        onChange={(e) => updateCustomItem(item.id, { name: e.target.value })}
                        placeholder="e.g. A spa day"
                        maxLength={255}
                        className={cn(inputClass, 'mt-2')}
                      />
                    </div>
                    {customItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeCustomItem(item.id)}
                        aria-label={`Remove ${item.name || 'item'}`}
                        className="mt-7 rounded-full p-1.5 text-[var(--gather-ink-soft)] hover:bg-[var(--gather-ink)]/8 hover:text-destructive"
                      >
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                  <div>
                    <label htmlFor={`${ids}-note-${index}`} className="text-sm font-medium text-[var(--gather-ink)]">
                      A note <span className="font-normal text-[var(--gather-ink-soft)]">(optional)</span>
                    </label>
                    <Textarea
                      id={`${ids}-note-${index}`}
                      value={item.description}
                      onChange={(e) => updateCustomItem(item.id, { description: e.target.value })}
                      placeholder="Why this, or where it's from"
                      maxLength={1000}
                      rows={2}
                      className="mt-2 resize-none rounded-xl border-[var(--gather-seat-dim)] bg-[var(--gather-card)] text-sm text-[var(--gather-ink)]"
                    />
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label htmlFor={`${ids}-price-${index}`} className="text-sm font-medium text-[var(--gather-ink)]">
                        Roughly how much?
                      </label>
                      <div className="relative mt-2">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-xs text-[var(--gather-ink-soft)]">
                          NGN
                        </span>
                        <input
                          id={`${ids}-price-${index}`}
                          type="number"
                          inputMode="numeric"
                          value={item.price}
                          onChange={(e) => updateCustomItem(item.id, { price: e.target.value })}
                          placeholder="0"
                          min="0"
                          className={cn(inputClass, 'pl-12')}
                        />
                      </div>
                    </div>
                    {item.imageUrl ? (
                      <div className="group relative">
                        <img src={item.imageUrl} alt="" className="size-11 rounded-xl object-cover" />
                        <button
                          type="button"
                          onClick={() => updateCustomItem(item.id, { imageUrl: null })}
                          aria-label="Remove photo"
                          className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-[var(--gather-ink)] text-[var(--gather-surface)]"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex size-11 cursor-pointer items-center justify-center rounded-xl border border-dashed border-[var(--gather-seat-dim)] text-[var(--gather-ink-soft)] transition-colors hover:border-[var(--gather-accent)] hover:text-[var(--gather-accent)]">
                        {item.uploading ? <Spinner size="sm" /> : <ImagePlus className="size-4" />}
                        <span className="sr-only">Add a photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload(item.id, e)}
                          disabled={item.uploading}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>
              ))}
              {/* Older groups may hold several items; let them keep growing that list. */}
              {customItems.length > 1 && customItems.length < 10 && (
                <button
                  type="button"
                  onClick={addCustomItem}
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-dashed border-[var(--gather-seat-dim)] py-2 text-sm text-[var(--gather-ink-soft)] transition-colors hover:border-[var(--gather-accent)] hover:text-[var(--gather-accent)]"
                >
                  <Plus className="size-4" />
                  Add item
                </button>
              )}
            </div>
          )}

          <div className="space-y-4 border-t border-[var(--gather-seat-dim)] pt-5">
            <div>
              <label htmlFor={`${ids}-goal`} className="text-sm font-medium text-[var(--gather-ink)]">
                Pledge goal
              </label>
              <div className="relative mt-2">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-xs text-[var(--gather-ink-soft)]">
                  NGN
                </span>
                <input
                  id={`${ids}-goal`}
                  type="number"
                  inputMode="numeric"
                  value={effectiveGoal}
                  onChange={(e) => {
                    setGoalTouched(true)
                    setGoal(e.target.value)
                  }}
                  placeholder="0"
                  min="0"
                  step="1"
                  className={cn(inputClass, 'pl-12')}
                />
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--gather-ink-soft)]">
                <HandCoins className="size-3.5 shrink-0" />
                {!goalTouched && suggestion != null
                  ? 'Filled in from the price. Pledges, not payments.'
                  : 'Pledges, not payments. Nothing is charged.'}
              </p>
            </div>

            <div>
              <label htmlFor={`${ids}-account`} className="text-sm font-medium text-[var(--gather-ink)]">
                Where people send their pledge{' '}
                <span className="font-normal text-[var(--gather-ink-soft)]">(optional)</span>
              </label>
              <Textarea
                id={`${ids}-account`}
                value={fundingAccountDetails}
                onChange={(e) => setFundingAccountDetails(e.target.value)}
                placeholder="Bank name, account number and account name, or a payment link."
                maxLength={1000}
                rows={3}
                className="mt-2 resize-none rounded-xl border-[var(--gather-seat-dim)] bg-[var(--gather-card)] py-2.5 text-sm text-[var(--gather-ink)]"
              />
            </div>
          </div>
        </div>
      )}

      {wouldClearPledges && confirmClear && (
        <p className="rounded-xl border border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] px-3 py-2 text-xs text-[var(--gather-ink)]">
          Changing the gift will clear the {formatPrice(String(existingPledgeTotal), 'NGN')} already pledged.
          Save again to confirm.
        </p>
      )}

      <div className="space-y-2">
        <Button
          onClick={handleSubmit}
          disabled={saving || !ready || uploading}
          className="h-12 w-full rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white hover:bg-[var(--gather-accent)]/90"
        >
          {saving ? (
            <>
              <Spinner size="sm" className="mr-1.5" />
              Saving&hellip;
            </>
          ) : wouldClearPledges && confirmClear ? (
            'Yes, change the gift'
          ) : (
            submitLabel
          )}
        </Button>
        {!ready && (
          <p className="text-center text-xs text-[var(--gather-ink-soft)]">
            {source === 'shop' ? 'Pick a gift to chip in on.' : 'Say what it is and roughly how much.'}
          </p>
        )}
      </div>
    </div>
  )
}

function ProductTile({
  name,
  imageUrl,
  price,
  selected,
  onSelect,
}: {
  name: string
  imageUrl: string | null
  price: string
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        'relative flex flex-col gap-1.5 rounded-2xl border p-2 text-left transition-all',
        selected
          ? 'border-[var(--gather-accent)] bg-[var(--gather-card)] ring-1 ring-[var(--gather-accent)]/40'
          : 'border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/60 hover:border-[var(--gather-accent)]/50',
      )}
    >
      {imageUrl ? (
        <img src={imageUrl} alt="" className="aspect-square w-full rounded-xl object-cover" />
      ) : (
        <div className="flex aspect-square w-full items-center justify-center rounded-xl bg-[var(--gather-ink)]/5">
          <Gift className="size-5 text-[var(--gather-ink-soft)]" />
        </div>
      )}
      <span className="line-clamp-2 px-0.5 text-xs font-medium text-[var(--gather-ink)]">{name}</span>
      <span className="px-0.5 text-xs text-[var(--gather-ink-soft)]">{price}</span>
      {selected && (
        <span className="absolute right-3 top-3 flex size-6 items-center justify-center rounded-full bg-[var(--gather-accent)] text-white shadow">
          <Check className="size-3.5" />
        </span>
      )}
    </button>
  )
}
