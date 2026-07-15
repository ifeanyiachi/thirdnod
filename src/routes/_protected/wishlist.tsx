import { createFileRoute } from '@tanstack/react-router'
import { useState, useRef } from 'react'
import {
  Check,
  GripVertical,
  Heart,
  ImagePlus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react'

import {
  getMyWishlist,
  createWishlist,
  updateWishlist,
  addCustomWishlistItem,
  addStoreWishlistItem,
  removeWishlistItem,
  reorderWishlistItems,
  markWishlistItemFulfilled,
  isWishlistFeatureEnabled,
} from '@/lib/wishlist.functions'
import { getMyBankDetails, upsertBankDetails } from '@/lib/bank-details.functions'
import { getSettingsData, updateProfile } from '@/lib/settings.functions'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadWishlistItemImage } from '@/lib/upload.functions'
import { getCartItemCount } from '@/lib/cart.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { cn, formatPrice } from '@/lib/utils'
import { getProfileUrl } from '@/lib/constants'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export const Route = createFileRoute('/_protected/wishlist')({
  loader: async () => {
    const [featureEnabled, wishlist, bankDetails, settingsData, cartItemCount] =
      await Promise.all([
        isWishlistFeatureEnabled(),
        getMyWishlist().catch(() => null),
        getMyBankDetails().catch(() => null),
        getSettingsData(),
        getCartItemCount(),
      ])
    return { featureEnabled, wishlist, bankDetails, settingsData, cartItemCount }
  },
  component: WishlistPage,
})

function WishlistPage() {
  const { featureEnabled, wishlist: initialWishlist, bankDetails: initialBankDetails, settingsData, cartItemCount } =
    Route.useLoaderData()
  const { user, workspaces, walletBalance } = Route.useRouteContext()
  const profileUrl = getProfileUrl(user)

  const [wishlist, setWishlist] = useState(initialWishlist)
  const [bankDetails, setBankDetails] = useState(initialBankDetails)

  if (!featureEnabled) {
    return (
      <AppShell
        activePage="wishlist"
        profileUrl={profileUrl}
        userName={user.name}
        userImage={user.image}
        cartItemCount={cartItemCount}
        walletBalance={walletBalance}
        workspaces={workspaces}
        pageTitle="Wishlist"
      >
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-20 text-center">
          <Heart className="mb-4 size-12 text-muted-foreground/30" />
          <h2 className="text-lg font-semibold text-foreground">Wishlist is currently unavailable</h2>
          <p className="mt-1 text-sm text-muted-foreground">This feature is not enabled at the moment. Check back later.</p>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell
      activePage="wishlist"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartItemCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled
      pageTitle="Wishlist"
    >
      <div className="px-4 pb-8 pt-5 md:px-8 md:pt-7">
        {!wishlist ? (
          <EmptyState
            onCreated={(w) => setWishlist({ ...w, items: [] })}
          />
        ) : (
          <WishlistManager
            wishlist={wishlist}
            setWishlist={setWishlist}
            bankDetails={bankDetails}
            setBankDetails={setBankDetails}
            shippingAddress={settingsData.profile.shippingAddress}
          />
        )}
      </div>
    </AppShell>
  )
}

/* ─── Empty State ──────────────────────────────────────────────── */

function EmptyState({ onCreated }: { onCreated: (w: NonNullable<Awaited<ReturnType<typeof getMyWishlist>>>) => void }) {
  const [creating, setCreating] = useState(false)
  const [title, setTitle] = useState('')

  async function handleCreate() {
    setCreating(true)
    try {
      const w = await createWishlist({ data: { title: title.trim() || undefined } })
      onCreated(w as NonNullable<Awaited<ReturnType<typeof getMyWishlist>>>)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create wishlist')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-20 text-center">
      <Heart className="mb-4 size-12 text-muted-foreground/30" />
      <h2 className="text-lg font-semibold text-foreground">Create your wishlist</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Add items you&apos;d love to receive. Share your profile so others can fulfill them.
      </p>
      <div className="mt-6 w-full space-y-3">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Wishlist title (optional)"
          maxLength={255}
          className={inputClass}
        />
        <Button variant="brand" className="w-full" disabled={creating} onClick={handleCreate}>
          {creating ? <Spinner size="sm" /> : <Plus className="size-4" />}
          Create wishlist
        </Button>
      </div>
    </div>
  )
}

/* ─── Wishlist Manager ─────────────────────────────────────────── */

type WishlistData = NonNullable<Awaited<ReturnType<typeof getMyWishlist>>>
type WishlistItem = WishlistData['items'][number]

function WishlistManager({
  wishlist,
  setWishlist,
  bankDetails,
  setBankDetails,
  shippingAddress,
}: {
  wishlist: WishlistData
  setWishlist: React.Dispatch<React.SetStateAction<WishlistData | null>>
  bankDetails: Awaited<ReturnType<typeof getMyBankDetails>> | null
  setBankDetails: React.Dispatch<React.SetStateAction<Awaited<ReturnType<typeof getMyBankDetails>> | null>>
  shippingAddress: unknown
}) {
  const [showAddCustom, setShowAddCustom] = useState(false)
  const [showAddStore, setShowAddStore] = useState(false)
  const [showBankForm, setShowBankForm] = useState(false)
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [pendingAction, setPendingAction] = useState<'custom' | 'activate' | null>(null)
  const [toggling, setToggling] = useState(false)

  async function handleToggleActive() {
    setToggling(true)
    try {
      await updateWishlist({ data: { isActive: !wishlist.isActive } })
      setWishlist((prev) => prev ? { ...prev, isActive: !prev.isActive } : prev)
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      if (msg.includes('shipping address')) {
        setPendingAction('activate')
        setShowAddressForm(true)
      } else {
        alert(msg || 'Failed to update wishlist')
      }
    } finally {
      setToggling(false)
    }
  }

  function handleAddCustomClick() {
    if (!bankDetails) {
      setPendingAction('custom')
      setShowBankForm(true)
      return
    }
    if (!shippingAddress) {
      setPendingAction('custom')
      setShowAddressForm(true)
      return
    }
    setShowAddCustom(true)
  }

  function handleAddStoreClick() {
    if (!shippingAddress) {
      setPendingAction('activate')
      setShowAddressForm(true)
      return
    }
    setShowAddStore(true)
  }

  function handleItemAdded(item: WishlistItem) {
    setWishlist((prev) => prev ? { ...prev, items: [...prev.items, item] } : prev)
  }

  async function handleRemoveItem(itemId: string) {
    try {
      await removeWishlistItem({ data: { itemId } })
      setWishlist((prev) =>
        prev ? { ...prev, items: prev.items.filter((i) => i.id !== itemId) } : prev,
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove item')
    }
  }

  async function handleMarkFulfilled(itemId: string) {
    try {
      await markWishlistItemFulfilled({ data: { itemId } })
      setWishlist((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((i) =>
                i.id === itemId ? { ...i, isFulfilled: true, fulfilledAt: new Date() } : i,
              ),
            }
          : prev,
      )
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to mark item as fulfilled')
    }
  }

  async function handleReorder(fromIndex: number, toIndex: number) {
    const items = [...wishlist.items]
    const [moved] = items.splice(fromIndex, 1)
    items.splice(toIndex, 0, moved)

    setWishlist((prev) => prev ? { ...prev, items } : prev)

    try {
      await reorderWishlistItems({ data: { itemIds: items.map((i) => i.id) } })
    } catch {
      setWishlist((prev) => prev ? { ...prev, items: wishlist.items } : prev)
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {wishlist.title || 'My Wishlist'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {wishlist.items.length} item{wishlist.items.length !== 1 ? 's' : ''}
            {wishlist.isActive ? ' — visible on your profile' : ' — hidden from profile'}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant={wishlist.isActive ? 'outline' : 'brand'}
            size="sm"
            disabled={toggling}
            onClick={handleToggleActive}
          >
            {toggling && <Spinner size="sm" />}
            {wishlist.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={handleAddCustomClick}>
          <Plus className="size-3.5" />
          Custom item
        </Button>
        <Button variant="outline" size="sm" onClick={handleAddStoreClick}>
          <ShoppingBag className="size-3.5" />
          From store
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setShowBankForm(true)}
          className="text-muted-foreground"
        >
          {bankDetails ? 'Edit bank details' : 'Add bank details'}
        </Button>
      </div>

      {wishlist.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border py-16 text-center">
          <Heart className="mx-auto mb-3 size-8 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">
            No items yet. Add custom items or browse the store.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {wishlist.items.map((item, index) => (
            <WishlistItemCard
              key={item.id}
              item={item}
              index={index}
              totalItems={wishlist.items.length}
              onRemove={() => handleRemoveItem(item.id)}
              onMarkFulfilled={() => handleMarkFulfilled(item.id)}
              onMoveUp={() => index > 0 && handleReorder(index, index - 1)}
              onMoveDown={() => index < wishlist.items.length - 1 && handleReorder(index, index + 1)}
            />
          ))}
        </div>
      )}

      <AddCustomItemDialog
        open={showAddCustom}
        onOpenChange={setShowAddCustom}
        onAdded={handleItemAdded}
      />

      <AddStoreItemDialog
        open={showAddStore}
        onOpenChange={setShowAddStore}
        onAdded={handleItemAdded}
        existingProductIds={wishlist.items.filter((i) => i.productId).map((i) => i.productId!)}
      />

      <BankDetailsDialog
        open={showBankForm}
        onOpenChange={(open) => {
          setShowBankForm(open)
          if (!open) setPendingAction(null)
        }}
        bankDetails={bankDetails}
        onSaved={(details) => {
          setBankDetails(details)
          setShowBankForm(false)
          if (pendingAction === 'custom') {
            if (!shippingAddress) {
              setShowAddressForm(true)
            } else {
              setShowAddCustom(true)
              setPendingAction(null)
            }
          }
        }}
      />

      <ShippingAddressDialog
        open={showAddressForm}
        onOpenChange={(open) => {
          setShowAddressForm(open)
          if (!open) setPendingAction(null)
        }}
        onSaved={() => {
          setShowAddressForm(false)
          if (pendingAction === 'custom') {
            if (!bankDetails) {
              setShowBankForm(true)
            } else {
              setShowAddCustom(true)
              setPendingAction(null)
            }
          } else if (pendingAction === 'activate') {
            setPendingAction(null)
            handleToggleActive()
          } else {
            setPendingAction(null)
          }
        }}
      />
    </>
  )
}

/* ─── Wishlist Item Card ───────────────────────────────────────── */

function WishlistItemCard({
  item,
  index,
  totalItems,
  onRemove,
  onMarkFulfilled,
  onMoveUp,
  onMoveDown,
}: {
  item: WishlistItem
  index: number
  totalItems: number
  onRemove: () => void
  onMarkFulfilled: () => void
  onMoveUp: () => void
  onMoveDown: () => void
}) {
  const [removing, setRemoving] = useState(false)
  const [fulfilling, setFulfilling] = useState(false)

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border p-3 transition-opacity',
        item.isFulfilled && 'opacity-60',
      )}
    >
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          disabled={index === 0}
          onClick={onMoveUp}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
        >
          <GripVertical className="size-3.5 rotate-180" />
        </button>
        <button
          type="button"
          disabled={index === totalItems - 1}
          onClick={onMoveDown}
          className="rounded p-0.5 text-muted-foreground hover:text-foreground disabled:opacity-30"
        >
          <GripVertical className="size-3.5" />
        </button>
      </div>

      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.name ?? ''}
          className="size-14 shrink-0 rounded-lg object-cover"
        />
      ) : (
        <div className="flex size-14 shrink-0 items-center justify-center rounded-lg bg-muted">
          {item.itemType === 'store' ? (
            <ShoppingBag className="size-5 text-muted-foreground/40" />
          ) : (
            <Heart className="size-5 text-muted-foreground/40" />
          )}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <p className="truncate text-sm font-semibold text-foreground">
            {item.name}
          </p>
          <span className={cn(
            'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium',
            item.itemType === 'store'
              ? 'bg-blue-50 text-blue-600'
              : 'bg-amber-50 text-amber-600',
          )}>
            {item.itemType === 'store' ? 'Store' : 'Custom'}
          </span>
        </div>
        {item.description && (
          <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
            {item.description}
          </p>
        )}
        <div className="mt-1 flex items-center gap-3">
          {item.price && (
            <span className="text-sm font-bold text-brand">
              {formatPrice(item.price, item.currencyCode ?? 'NGN')}
            </span>
          )}
          {item.isFulfilled && (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
              <Check className="size-3" />
              Fulfilled
            </span>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {!item.isFulfilled && item.itemType === 'custom' && (
          <button
            type="button"
            disabled={fulfilling}
            onClick={() => {
              setFulfilling(true)
              onMarkFulfilled()
              setFulfilling(false)
            }}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-emerald-50 hover:text-emerald-600"
            title="Mark as fulfilled"
          >
            {fulfilling ? <Spinner size="sm" /> : <Check className="size-4" />}
          </button>
        )}
        {!item.isFulfilled && (
          <button
            type="button"
            disabled={removing}
            onClick={() => {
              setRemoving(true)
              onRemove()
              setRemoving(false)
            }}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
            title="Remove item"
          >
            {removing ? <Spinner size="sm" /> : <Trash2 className="size-4" />}
          </button>
        )}
      </div>
    </div>
  )
}

/* ─── Add Custom Item Dialog ───────────────────────────────────── */

function AddCustomItemDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: (item: WishlistItem) => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  function reset() {
    setName('')
    setDescription('')
    setPrice('')
    setImageUrl(null)
    setError('')
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadWishlistItemImage({ data: formData })
      setImageUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSave() {
    if (!name.trim() || !price.trim()) return
    setSaving(true)
    setError('')
    try {
      const item = await addCustomWishlistItem({
        data: {
          name: name.trim(),
          description: description.trim() || undefined,
          imageUrl: imageUrl ?? undefined,
          price: price.trim(),
        },
      })
      onAdded(item as WishlistItem)
      reset()
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v)
        if (!v) reset()
      }}
    >
      <DialogContent className="max-w-md rounded-xl bg-background" onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle className="text-base">Add custom item</DialogTitle>
          <DialogDescription>
            Add an item with your own details. Senders will see your bank details to transfer directly.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="item-name" className="text-sm font-medium text-foreground">Name *</label>
            <input
              id="item-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={255}
              placeholder="e.g. Air Jordan 1 Retro"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-desc" className="text-sm font-medium text-foreground">Description</label>
            <textarea
              id="item-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder="Size, color, or any notes"
              className={cn(inputClass, 'resize-none')}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="item-price" className="text-sm font-medium text-foreground">Price (NGN) *</label>
            <input
              id="item-price"
              type="text"
              inputMode="decimal"
              value={price}
              onChange={(e) => {
                const val = e.target.value.replace(/[^0-9.]/g, '')
                setPrice(val)
              }}
              placeholder="0.00"
              className={inputClass}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Image</label>
            {imageUrl ? (
              <div className="relative inline-block">
                <img src={imageUrl} alt="" className="size-20 rounded-lg object-cover" />
                <button
                  type="button"
                  onClick={() => setImageUrl(null)}
                  className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background"
                >
                  <X className="size-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="flex size-20 items-center justify-center rounded-lg border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
              >
                {uploading ? <Spinner size="sm" /> : <ImagePlus className="size-5" />}
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleImageUpload}
            />
          </div>
        </div>

        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

        <DialogFooter className="mt-4">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="brand"
            size="sm"
            disabled={!name.trim() || !price.trim() || saving}
            onClick={handleSave}
          >
            {saving ? <Spinner size="sm" /> : <Plus className="size-3.5" />}
            Add item
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Add Store Item Dialog ────────────────────────────────────── */

function AddStoreItemDialog({
  open,
  onOpenChange,
  onAdded,
  existingProductIds,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: (item: WishlistItem) => void
  existingProductIds: string[]
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [products, setProducts] = useState<Awaited<ReturnType<typeof getShopProducts>>>([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [adding, setAdding] = useState<string | null>(null)
  const [error, setError] = useState('')

  async function loadProducts(search?: string) {
    setLoading(true)
    try {
      const results = await getShopProducts({ data: { search } })
      setProducts(results)
      setLoaded(true)
    } catch {
      setError('Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  function handleOpen(isOpen: boolean) {
    onOpenChange(isOpen)
    if (isOpen && !loaded) {
      loadProducts()
    }
    if (!isOpen) {
      setSearchQuery('')
      setError('')
    }
  }

  async function handleAddProduct(productId: string) {
    setAdding(productId)
    setError('')
    try {
      const item = await addStoreWishlistItem({ data: { productId } })
      onAdded(item as WishlistItem)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add item')
    } finally {
      setAdding(null)
    }
  }

  const searchTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  function handleSearch(value: string) {
    setSearchQuery(value)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    searchTimer.current = setTimeout(() => {
      loadProducts(value || undefined)
    }, 400)
  }

  const availableProducts = products.filter(
    (p) => !existingProductIds.includes(p.id) && p.productType !== 'store_credit',
  )

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="max-w-lg rounded-xl bg-background" onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle className="text-base">Add from store</DialogTitle>
          <DialogDescription>
            Pick a product from the store. It will be fulfilled via purchase and shipped to you.
          </DialogDescription>
        </DialogHeader>

        <div className="relative mt-4">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Search products..."
            className={cn(inputClass, 'pl-9')}
          />
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto">
          {loading && !loaded ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : availableProducts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {loaded ? 'No products available' : 'Loading...'}
            </p>
          ) : (
            <div className="space-y-2">
              {availableProducts.map((product) => {
                const displayPrice =
                  product.salePrice && Number(product.salePrice) < Number(product.basePrice)
                    ? product.salePrice
                    : product.basePrice
                const isAdding = adding === product.id

                return (
                  <div
                    key={product.id}
                    className="flex items-center gap-3 rounded-lg border border-border p-2.5 transition-colors hover:bg-muted/50"
                  >
                    {product.primaryImageUrl ? (
                      <img
                        src={product.primaryImageUrl}
                        alt={product.name}
                        className="size-12 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <div className="flex size-12 shrink-0 items-center justify-center rounded-md bg-muted">
                        <ShoppingBag className="size-4 text-muted-foreground/40" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
                      <p className="text-sm font-bold text-brand">
                        {formatPrice(displayPrice, product.currencyCode)}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!!adding}
                      onClick={() => handleAddProduct(product.id)}
                    >
                      {isAdding ? <Spinner size="sm" /> : <Plus className="size-3.5" />}
                      Add
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  )
}

/* ─── Bank Details Dialog ──────────────────────────────────────── */

function BankDetailsDialog({
  open,
  onOpenChange,
  bankDetails,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  bankDetails: Awaited<ReturnType<typeof getMyBankDetails>> | null
  onSaved: (details: NonNullable<Awaited<ReturnType<typeof getMyBankDetails>>>) => void
}) {
  const [bankName, setBankName] = useState(bankDetails?.bankName ?? '')
  const [accountNumber, setAccountNumber] = useState(bankDetails?.accountNumber ?? '')
  const [accountName, setAccountName] = useState(bankDetails?.accountName ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!bankName.trim() || !accountNumber.trim() || !accountName.trim()) return
    setSaving(true)
    setError('')
    try {
      await upsertBankDetails({
        data: {
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
        },
      })
      onSaved({ bankName: bankName.trim(), accountNumber: accountNumber.trim(), accountName: accountName.trim() })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bank details')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-xl bg-background" onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle className="text-base">Bank details</DialogTitle>
          <DialogDescription>
            Required for custom wishlist items. Senders will see these details to transfer directly.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="bank-name" className="text-sm font-medium text-foreground">Bank name</label>
            <input
              id="bank-name"
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              maxLength={255}
              placeholder="e.g. GTBank"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="acct-number" className="text-sm font-medium text-foreground">Account number</label>
            <input
              id="acct-number"
              type="text"
              inputMode="numeric"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
              maxLength={20}
              placeholder="0123456789"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="acct-name" className="text-sm font-medium text-foreground">Account name</label>
            <input
              id="acct-name"
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              maxLength={255}
              placeholder="John Doe"
              className={inputClass}
            />
          </div>
        </div>

        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

        <DialogFooter className="mt-4">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="brand"
            size="sm"
            disabled={!bankName.trim() || !accountNumber.trim() || !accountName.trim() || saving}
            onClick={handleSave}
          >
            {saving && <Spinner size="sm" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Shipping Address Dialog ──────────────────────────────────── */

function ShippingAddressDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [street, setStreet] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [zip, setZip] = useState('')
  const [country, setCountry] = useState('Nigeria')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleSave() {
    if (!street.trim() || !city.trim() || !state.trim() || !country.trim()) return
    setSaving(true)
    setError('')
    try {
      await updateProfile({
        data: {
          shippingAddress: {
            street: street.trim(),
            city: city.trim(),
            state: state.trim(),
            zip: zip.trim(),
            country: country.trim(),
          },
        },
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save address')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-xl bg-background" onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle className="text-base">Shipping address</DialogTitle>
          <DialogDescription>
            Required so store items can be shipped to you.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-3">
          <div className="space-y-1.5">
            <label htmlFor="addr-street" className="text-sm font-medium text-foreground">Street address</label>
            <input id="addr-street" type="text" value={street} onChange={(e) => setStreet(e.target.value)} maxLength={500} className={inputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="addr-city" className="text-sm font-medium text-foreground">City</label>
              <input id="addr-city" type="text" value={city} onChange={(e) => setCity(e.target.value)} maxLength={100} className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="addr-state" className="text-sm font-medium text-foreground">State</label>
              <input id="addr-state" type="text" value={state} onChange={(e) => setState(e.target.value)} maxLength={100} className={inputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="addr-zip" className="text-sm font-medium text-foreground">ZIP code</label>
              <input id="addr-zip" type="text" value={zip} onChange={(e) => setZip(e.target.value)} maxLength={20} className={inputClass} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="addr-country" className="text-sm font-medium text-foreground">Country</label>
              <input id="addr-country" type="text" value={country} onChange={(e) => setCountry(e.target.value)} maxLength={100} className={inputClass} />
            </div>
          </div>
        </div>

        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

        <DialogFooter className="mt-4">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="brand"
            size="sm"
            disabled={!street.trim() || !city.trim() || !state.trim() || !country.trim() || saving}
            onClick={handleSave}
          >
            {saving && <Spinner size="sm" />}
            Save address
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
