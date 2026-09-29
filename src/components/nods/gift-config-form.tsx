import { useState } from 'react'
import { Gift, Plus, X, ImagePlus, HandCoins } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadCustomGiftImage } from '@/lib/upload.functions'
import { updateGroupNod } from '@/lib/group-nods.functions'

/**
 * The single editor for a gathering's gift. Reached from the create flow's
 * optional gift step and from the organizer dashboard — one record, one form,
 * no drift. Pledges only: amounts are tracked, never charged.
 *
 * Gift models map onto the existing `gift_mode` enum:
 *   - none        → card-only
 *   - collective  → one shared gift (shop pick or custom items) + optional goal
 *   - individual  → everyone brings their own (attached per-card, Phase 6)
 */

export type GiftMode = 'none' | 'individual' | 'collective'

type SelectedGift = { id: string; name: string; imageUrl: string | null; price: string }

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

export function GiftConfigForm({
  groupId,
  initial,
  existingPledgeTotal,
  onSaved,
  saveLabel = 'Save gift',
}: {
  groupId: string
  initial: GiftConfigInitial
  existingPledgeTotal: number
  onSaved: () => void
  saveLabel?: string
}) {
  const [giftMode, setGiftMode] = useState<GiftMode>(initial.giftMode)
  const [collectiveType, setCollectiveType] = useState<'shop' | 'custom' | null>(
    initial.customGiftItems && initial.customGiftItems.length > 0
      ? 'custom'
      : initial.collectiveGift
        ? 'shop'
        : null,
  )
  const [collectiveGift, setCollectiveGift] = useState<SelectedGift | null>(initial.collectiveGift)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [products, setProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loadingProducts, setLoadingProducts] = useState(false)
  const [customItems, setCustomItems] = useState<CustomItem[]>(
    (initial.customGiftItems ?? []).map((item) => ({
      id: crypto.randomUUID(),
      name: item.name,
      description: item.description ?? '',
      price: String(item.price),
      imageUrl: item.imageUrl ?? null,
      uploading: false,
    })),
  )
  const [target, setTarget] = useState(
    initial.collectiveGiftTarget != null ? String(initial.collectiveGiftTarget) : '',
  )
  const [fundingAccountDetails, setFundingAccountDetails] = useState(initial.fundingAccountDetails ?? '')

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  const openPicker = async () => {
    setPickerOpen(true)
    if (!products) {
      setLoadingProducts(true)
      try {
        setProducts(await getShopProducts({ data: {} }))
      } catch {
        // picker shows empty state
      } finally {
        setLoadingProducts(false)
      }
    }
  }

  const addCustomItem = () => {
    setCustomItems((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: '', description: '', price: '', imageUrl: null, uploading: false },
    ])
  }
  const updateCustomItem = (id: string, updates: Partial<CustomItem>) => {
    setCustomItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)))
  }
  const removeCustomItem = (id: string) => {
    setCustomItems((prev) => prev.filter((item) => item.id !== id))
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

  // Warn before dropping a shared pool that already has pledges against it.
  const wouldClearPledges =
    giftMode !== 'collective' && initial.giftMode === 'collective' && existingPledgeTotal > 0

  const handleSave = async () => {
    if (saving) return
    if (wouldClearPledges && !confirmClear) {
      setConfirmClear(true)
      return
    }
    setError(null)
    setSaving(true)
    try {
      const validCustomItems = customItems
        .filter((item) => item.name.trim() && item.price)
        .map((item) => ({
          name: item.name.trim(),
          description: item.description.trim() || undefined,
          price: Number(item.price),
          imageUrl: item.imageUrl || undefined,
        }))

      await updateGroupNod({
        data: {
          groupId,
          giftMode,
          collectiveGiftId:
            giftMode === 'collective' && collectiveType === 'shop' ? (collectiveGift?.id ?? null) : null,
          collectiveGiftTarget:
            giftMode === 'collective' && target ? Number(target) : null,
          customGiftItems:
            giftMode === 'collective' && collectiveType === 'custom' && validCustomItems.length > 0
              ? validCustomItems
              : null,
          fundingAccountDetails:
            giftMode === 'collective' && fundingAccountDetails.trim()
              ? fundingAccountDetails.trim()
              : null,
        },
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save gift')
      setSaving(false)
    }
  }

  const modes: { key: GiftMode; label: string; hint: string; icon: typeof Gift }[] = [
    { key: 'none', label: 'No gift', hint: 'A card-only gathering.', icon: X },
    { key: 'collective', label: 'One shared gift', hint: 'Everyone chips in on one gift.', icon: Gift },
    { key: 'individual', label: 'Everyone brings their own', hint: 'Each person attaches their own.', icon: HandCoins },
  ]

  return (
    <div className="space-y-5">
      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      {/* Model selector */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {modes.map((mode) => {
          const Icon = mode.icon
          const active = giftMode === mode.key
          return (
            <button
              key={mode.key}
              type="button"
              onClick={() => {
                setGiftMode(mode.key)
                setConfirmClear(false)
                if (mode.key !== 'collective') setCollectiveType(null)
              }}
              className={cn(
                'flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-all',
                active
                  ? 'border-brand bg-brand/5 ring-1 ring-brand/30'
                  : 'border-border hover:border-foreground/30',
              )}
            >
              <Icon className={cn('size-5', active ? 'text-brand' : 'text-muted-foreground')} />
              <span className="text-sm font-medium text-foreground">{mode.label}</span>
              <span className="text-xs text-muted-foreground">{mode.hint}</span>
            </button>
          )
        })}
      </div>

      {giftMode === 'individual' && (
        <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          Each contributor can attach their own gift when they write their card.
        </p>
      )}

      {giftMode === 'collective' && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <HandCoins className="size-3.5" />
            Pledges, not payments — amounts are tracked here, never charged.
          </p>

          {/* Shop vs custom */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setCollectiveType('shop')
                openPicker()
              }}
              className={cn(
                'flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 text-xs font-medium transition-all',
                collectiveType === 'shop'
                  ? 'border-brand bg-brand/5 text-brand'
                  : 'border-border text-foreground hover:border-foreground/30',
              )}
            >
              <Gift className="size-5" />
              Select from shop
            </button>
            <button
              type="button"
              onClick={() => setCollectiveType('custom')}
              className={cn(
                'flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 text-xs font-medium transition-all',
                collectiveType === 'custom'
                  ? 'border-brand bg-brand/5 text-brand'
                  : 'border-border text-foreground hover:border-foreground/30',
              )}
            >
              <Plus className="size-5" />
              Add custom items
            </button>
          </div>

          {/* Shop picker */}
          {collectiveType === 'shop' && (
            <div className="space-y-3">
              {collectiveGift ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                  {collectiveGift.imageUrl && (
                    <img src={collectiveGift.imageUrl} alt={collectiveGift.name} className="size-10 rounded-md object-cover" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{collectiveGift.name}</p>
                    <p className="text-xs text-muted-foreground">{formatPrice(collectiveGift.price, 'NGN')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCollectiveGift(null)}
                    aria-label="Remove gift"
                    className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : pickerOpen ? (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-2">
                  {loadingProducts ? (
                    <div className="flex items-center justify-center py-4">
                      <Spinner className="size-5" />
                    </div>
                  ) : products && products.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {products.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() =>
                            setCollectiveGift({
                              id: product.id,
                              name: product.name,
                              imageUrl: product.primaryImageUrl,
                              price: product.salePrice ?? product.basePrice,
                            })
                          }
                          className="flex flex-col items-center gap-1 rounded-lg border border-border p-2 transition-colors hover:border-brand hover:bg-muted/40"
                        >
                          {product.primaryImageUrl ? (
                            <img src={product.primaryImageUrl} alt={product.name} className="aspect-square w-full rounded-md object-cover" />
                          ) : (
                            <div className="flex aspect-square w-full items-center justify-center rounded-md bg-muted">
                              <Gift className="size-5 text-muted-foreground" />
                            </div>
                          )}
                          <p className="w-full truncate text-[11px] font-medium text-foreground">{product.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatPrice(product.salePrice ?? product.basePrice, product.currencyCode)}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-3 text-center text-xs text-muted-foreground">No products available</p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={openPicker}
                  className="w-full rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:border-brand hover:text-brand"
                >
                  Select a gift from the shop
                </button>
              )}
            </div>
          )}

          {/* Custom items */}
          {collectiveType === 'custom' && (
            <div className="space-y-3">
              {customItems.map((item) => (
                <div key={item.id} className="space-y-2 rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateCustomItem(item.id, { name: e.target.value })}
                      placeholder="Item name"
                      className="flex-1 rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                    />
                    <button
                      type="button"
                      onClick={() => removeCustomItem(item.id)}
                      aria-label="Remove item"
                      className="mt-1 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <Textarea
                    value={item.description}
                    onChange={(e) => updateCustomItem(item.id, { description: e.target.value })}
                    placeholder="Description (optional)"
                    rows={2}
                    className="resize-none"
                  />
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground">
                        NGN
                      </span>
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) => updateCustomItem(item.id, { price: e.target.value })}
                        placeholder="0"
                        min="0"
                        className="w-full rounded-lg border border-border bg-transparent py-2 pl-12 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                      />
                    </div>
                    {item.imageUrl ? (
                      <div className="group relative">
                        <img src={item.imageUrl} alt="" className="size-10 rounded-md object-cover" />
                        <button
                          type="button"
                          onClick={() => updateCustomItem(item.id, { imageUrl: null })}
                          aria-label="Remove image"
                          className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-foreground text-background opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          <X className="size-2.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex size-10 cursor-pointer items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground transition-colors hover:border-brand hover:text-brand">
                        {item.uploading ? <Spinner size="sm" /> : <ImagePlus className="size-4" />}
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
              <button
                type="button"
                onClick={addCustomItem}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:border-brand hover:text-brand"
              >
                <Plus className="size-4" />
                Add item
              </button>
            </div>
          )}

          {/* Goal + account details */}
          {(collectiveType === 'shop' || collectiveType === 'custom') && (
            <div className="space-y-3 border-t border-border pt-4">
              <div>
                <label className="text-sm font-medium text-foreground">Pledge goal (optional)</label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground">
                    NGN
                  </span>
                  <input
                    type="number"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="0"
                    min="0"
                    step="1"
                    className="w-full rounded-lg border border-border bg-transparent py-2.5 pl-12 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                  />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">A pledge target — not a payment. Nothing is charged.</p>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">Account details (optional)</label>
                <Textarea
                  value={fundingAccountDetails}
                  onChange={(e) => setFundingAccountDetails(e.target.value)}
                  placeholder="Bank name, account number, account name, or a payment link contributors can use to send their pledge."
                  rows={3}
                  className="mt-2 resize-none py-2.5"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {wouldClearPledges && confirmClear && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Changing the gift will clear the {formatPrice(String(existingPledgeTotal), 'NGN')} already pledged.
          Save again to confirm.
        </p>
      )}

      <Button
        onClick={handleSave}
        disabled={saving}
        className="h-11 w-full rounded-full bg-brand text-sm font-medium text-white hover:bg-brand/90"
      >
        {saving ? (
          <>
            <Spinner size="sm" className="mr-1.5" />
            Saving&hellip;
          </>
        ) : wouldClearPledges && confirmClear ? (
          'Yes, change the gift'
        ) : (
          saveLabel
        )}
      </Button>
    </div>
  )
}
