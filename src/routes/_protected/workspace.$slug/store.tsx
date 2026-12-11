import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, useRef } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import {
  ShoppingBag,
  Package,
  Star,
  Plus,
  Pencil,
  Trash2,
  ToggleLeft,
  ToggleRight,
  Upload,
  X as XIcon,
  Loader2,
} from 'lucide-react'
import {
  listStoreProducts,
  redeemStoreItem,
  getMyRedemptions,
  createStoreProduct,
  updateStoreProduct,
  deleteStoreProduct,
  uploadStoreProductImage,
} from '@/lib/workspace-store.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/store',
)({
  loader: async ({ params }) => {
    const [products, points, redemptions] = await Promise.all([
      listStoreProducts({ data: { slug: params.slug, activeOnly: false } }),
      getMyPoints({ data: { slug: params.slug } }),
      getMyRedemptions({ data: { slug: params.slug, limit: 20 } }),
    ])
    return { products, points, redemptions }
  },
  component: StorePage,
})

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  pending_approval: { label: 'Pending', className: 'bg-warning-soft text-warning-strong' },
  approved: { label: 'Approved', className: 'bg-info-soft text-info-strong' },
  fulfilled: { label: 'Fulfilled', className: 'bg-success-soft text-success-strong' },
  rejected: { label: 'Rejected', className: 'bg-destructive-soft text-destructive-strong' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
}

type TabValue = 'store' | 'history' | 'manage'

function StorePage() {
  const { products, points, redemptions } = Route.useLoaderData()
  const { member, isOwner } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const [tab, setTab] = useState<TabValue>('store')
  const [showAddDialog, setShowAddDialog] = useState(false)

  const { isAdmin } = usePermissions(member.role, isOwner)

  const activeProducts = products.filter((p) => p.isActive)

  const tabOptions: { value: TabValue; label: string }[] = [
    { value: 'store', label: 'Store' },
    { value: 'history', label: `My Redemptions${redemptions.items.length > 0 ? ` (${redemptions.items.length})` : ''}` },
    ...(isAdmin
      ? [{ value: 'manage' as const, label: `Manage (${products.length})` }]
      : []),
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Company Store"
          subtitle="Redeem your points for rewards"
          action={
            <div className="flex items-center gap-3">
              {isAdmin && tab === 'manage' && (
                <Button variant="brand" size="sm" onClick={() => setShowAddDialog(true)}>
                  <Plus className="size-4" />
                  Add Item
                </Button>
              )}
              <div className="rounded-lg border border-border bg-card px-4 py-2">
                <span className="text-body text-muted-foreground">Balance: </span>
                <span className="text-title-sm font-bold text-foreground">{points.redeemableBalance}</span>
                <span className="text-body text-muted-foreground"> pts</span>
              </div>
            </div>
          }
          className="mb-8"
        />

        <div className="mb-6">
          <FilterBar
            options={tabOptions}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'store' ? (
          <StoreGrid
            products={activeProducts}
            balance={points.redeemableBalance}
            slug={slug}
            isAdmin={isAdmin}
          />
        ) : tab === 'history' ? (
          <RedemptionHistory items={redemptions.items} />
        ) : (
          <ManageProducts products={products} slug={slug} />
        )}

        {showAddDialog && (
          <ProductFormDialog
            slug={slug}
            onClose={() => setShowAddDialog(false)}
          />
        )}
      </div>
    </div>
  )
}

// ── Types ────────────────────────────────────────────────────────────────

type Product = Awaited<ReturnType<typeof listStoreProducts>>[number]

// ── Store Grid (member view) ─────────────────────────────────────────────

function StoreGrid({
  products,
  balance,
  slug,
  isAdmin,
}: {
  products: Product[]
  balance: number
  slug: string
  isAdmin: boolean
}) {
  const [redeemingId, setRedeemingId] = useState<string | null>(null)

  if (products.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="No items yet"
        description={
          isAdmin
            ? "You haven't added any store items yet. Switch to the Manage tab to add your first item."
            : "Your workspace admin hasn't added any store items yet. Check back soon!"
        }
      />
    )
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            balance={balance}
            slug={slug}
            showRedeem={() => setRedeemingId(product.id)}
          />
        ))}
      </div>

      {redeemingId && (
        <RedeemDialog
          product={products.find((p) => p.id === redeemingId)!}
          balance={balance}
          slug={slug}
          onClose={() => setRedeemingId(null)}
        />
      )}
    </>
  )
}

function ProductCard({
  product,
  balance,
  slug: _slug,
  showRedeem,
}: {
  product: Product
  balance: number
  slug: string
  showRedeem: () => void
}) {
  const canAfford = balance >= product.pointsPrice
  const inStock = product.stockQuantity === null || product.stockQuantity > 0

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md">
      {product.imageUrl ? (
        <div className="relative h-36 bg-muted">
          <img
            src={product.imageUrl}
            alt={product.name}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
          />
        </div>
      ) : (
        <div className="flex h-36 items-center justify-center bg-muted/50">
          <Package className="size-10 text-muted-foreground/30" />
        </div>
      )}

      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-foreground">{product.name}</h3>
          {product.category && (
            <Badge variant="secondary" shape="pill" className="shrink-0">
              {product.category}
            </Badge>
          )}
        </div>

        {product.description && (
          <p className="mt-1 line-clamp-2 text-body text-muted-foreground">
            {product.description}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Star className="size-4 text-brand" />
            <span className="text-title-sm font-bold text-foreground">
              {product.pointsPrice}
            </span>
            <span className="text-caption text-muted-foreground">pts</span>
          </div>

          <span
            className={cn(
              'text-caption font-medium',
              !inStock
                ? 'text-destructive-strong'
                : product.stockQuantity !== null && product.stockQuantity <= 5
                  ? 'text-warning-strong'
                  : 'text-success-strong',
            )}
          >
            {!inStock
              ? 'Out of stock'
              : product.stockQuantity === null
                ? 'In stock'
                : `${product.stockQuantity} left`}
          </span>
        </div>

        <Button
          variant={canAfford && inStock ? 'brand' : 'secondary'}
          onClick={showRedeem}
          disabled={!canAfford || !inStock}
          className="mt-3 w-full"
        >
          {!inStock ? 'Out of stock' : !canAfford ? 'Not enough points' : 'Redeem'}
        </Button>
      </div>
    </div>
  )
}

// ── Redeem Dialog ────────────────────────────────────────────────────────

function RedeemDialog({
  product,
  balance,
  slug,
  onClose,
}: {
  product: Product
  balance: number
  slug: string
  onClose: () => void
}) {
  const router = useRouter()
  const [redeeming, setRedeeming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function handleRedeem() {
    setRedeeming(true)
    setError(null)
    try {
      await redeemStoreItem({ data: { slug, productId: product.id } })
      setSuccess(true)
      setTimeout(() => {
        onClose()
        router.invalidate()
      }, 1500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to redeem')
    } finally {
      setRedeeming(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-sm">
        {success ? (
          <div className="py-4 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft">
              <Star className="size-6 text-success-strong" />
            </div>
            <p className="mt-3 font-semibold text-foreground">Redeemed!</p>
            <p className="mt-1 text-body text-muted-foreground">
              {product.fulfillmentMode === 'auto'
                ? 'Your reward has been fulfilled.'
                : 'Your request is pending admin approval.'}
            </p>
          </div>
        ) : (
          <>
            <h3 className="text-title-sm font-bold text-foreground">Confirm Redemption</h3>
            <p className="mt-1 text-body text-muted-foreground">
              Are you sure you want to redeem this item?
            </p>

            <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3">
              <p className="font-medium text-foreground">{product.name}</p>
              <div className="mt-2 flex items-center justify-between text-body">
                <span className="text-muted-foreground">Cost</span>
                <span className="font-semibold text-foreground">
                  {product.pointsPrice} pts
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-body">
                <span className="text-muted-foreground">Your balance</span>
                <span className="font-semibold text-foreground">{balance} pts</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-border pt-1 text-body">
                <span className="text-muted-foreground">After redemption</span>
                <span className="font-semibold text-foreground">
                  {balance - product.pointsPrice} pts
                </span>
              </div>
            </div>

            {error && (
              <p className="mt-3 text-body text-destructive-strong">{error}</p>
            )}

            <div className="mt-4 flex gap-2">
              <Button
                variant="outline"
                onClick={onClose}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="brand"
                onClick={handleRedeem}
                disabled={redeeming}
                className="flex-1"
              >
                {redeeming ? 'Redeeming...' : 'Confirm'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ── Redemption History ───────────────────────────────────────────────────

type RedemptionItem = Awaited<ReturnType<typeof getMyRedemptions>>['items'][number]

function RedemptionHistory({ items }: { items: RedemptionItem[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Package}
        title="No redemptions yet"
        description="Redeem your points from the store to see your history here."
      />
    )
  }

  return (
    <div className="space-y-2">
      {items.map((item) => {
        const statusStyle = STATUS_STYLES[item.status ?? 'cancelled'] ?? STATUS_STYLES.cancelled
        return (
          <div
            key={item.id}
            className="flex items-center gap-4 rounded-xl border border-border bg-card p-4"
          >
            {item.productImageUrl ? (
              <img
                src={item.productImageUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-12 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Package className="size-5 text-muted-foreground/40" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-foreground">
                {item.productName}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-caption text-muted-foreground">
                <span>{item.pointsSpent} pts</span>
                <span>&middot;</span>
                <span>
                  {item.createdAt
                    ? new Date(item.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                      })
                    : ''}
                </span>
              </div>
            </div>

            <span
              className={cn(
                'shrink-0 rounded-full px-2.5 py-0.5 text-micro font-medium',
                statusStyle.className,
              )}
            >
              {statusStyle.label}
            </span>
          </div>
        )
      })}
    </div>
  )
}

// ── Manage Products (admin) ──────────────────────────────────────────────

function ManageProducts({
  products,
  slug,
}: {
  products: Product[]
  slug: string
}) {
  const router = useRouter()
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)

  async function handleToggleActive(product: Product) {
    setTogglingId(product.id)
    try {
      await updateStoreProduct({
        data: { slug, productId: product.id, isActive: !product.isActive },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update product')
    } finally {
      setTogglingId(null)
    }
  }

  if (products.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="No store items"
        description="Add your first store item for members to redeem with their points."
      />
    )
  }

  return (
    <>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <table className="w-full text-left text-body">
          <thead>
            <tr className="border-b border-border bg-muted/50 text-caption font-medium text-muted-foreground">
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Points</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3">Mode</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product) => (
              <tr
                key={product.id}
                className="border-b border-border last:border-0 hover:bg-muted/30"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-8 shrink-0 rounded object-cover"
                      />
                    ) : (
                      <div className="flex size-8 shrink-0 items-center justify-center rounded bg-muted">
                        <Package className="size-3.5 text-muted-foreground/40" />
                      </div>
                    )}
                    <span className="font-medium text-foreground">{product.name}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {product.category ?? '—'}
                </td>
                <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                  {product.pointsPrice}
                </td>
                <td className="px-4 py-3 text-right tabular-nums text-muted-foreground">
                  {product.stockQuantity === null ? 'Unlimited' : product.stockQuantity}
                </td>
                <td className="px-4 py-3">
                  <span className="text-caption text-muted-foreground capitalize">
                    {product.fulfillmentMode === 'auto' ? 'Auto' : 'Approval'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-micro font-medium',
                      product.isActive
                        ? 'bg-success-soft text-success-strong'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {product.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => handleToggleActive(product)}
                      disabled={togglingId === product.id}
                      title={product.isActive ? 'Deactivate' : 'Activate'}
                    >
                      {product.isActive ? (
                        <ToggleRight className="size-3.5 text-success-strong" />
                      ) : (
                        <ToggleLeft className="size-3.5 text-muted-foreground" />
                      )}
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setEditingProduct(product)}
                    >
                      <Pencil className="size-3" />
                    </Button>
                    <Button
                      size="xs"
                      variant="destructive"
                      onClick={() => setDeletingProduct(product)}
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editingProduct && (
        <ProductFormDialog
          slug={slug}
          product={editingProduct}
          onClose={() => setEditingProduct(null)}
        />
      )}

      {deletingProduct && (
        <DeleteProductDialog
          slug={slug}
          product={deletingProduct}
          onClose={() => setDeletingProduct(null)}
        />
      )}
    </>
  )
}

// ── Product Form Dialog (create & edit) ──────────────────────────────────

function ProductFormDialog({
  slug,
  product,
  onClose,
}: {
  slug: string
  product?: Product
  onClose: () => void
}) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isEdit = !!product

  const [name, setName] = useState(product?.name ?? '')
  const [description, setDescription] = useState(product?.description ?? '')
  const [category, setCategory] = useState(product?.category ?? '')
  const [pointsPrice, setPointsPrice] = useState(product?.pointsPrice?.toString() ?? '')
  const [unlimitedStock, setUnlimitedStock] = useState(product ? product.stockQuantity === null : true)
  const [stockQuantity, setStockQuantity] = useState(product?.stockQuantity?.toString() ?? '')
  const [fulfillmentMode, setFulfillmentMode] = useState<'auto' | 'approval'>(
    (product?.fulfillmentMode as 'auto' | 'approval') ?? 'approval',
  )
  const [imageUrl, setImageUrl] = useState(product?.imageUrl ?? '')
  const [imagePreview, setImagePreview] = useState(product?.imageUrl ?? '')
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    setImagePreview(URL.createObjectURL(file))
    setUploading(true)
    setError(null)

    try {
      const formData = new FormData()
      formData.append('slug', slug)
      formData.append('file', file)
      const result = await uploadStoreProductImage({ data: formData })
      setImageUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image')
      setImagePreview(product?.imageUrl ?? '')
      setImageUrl(product?.imageUrl ?? '')
    } finally {
      setUploading(false)
    }
  }

  function removeImage() {
    setImageUrl('')
    setImagePreview('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    const price = parseInt(pointsPrice, 10)
    if (!name.trim()) { setError('Name is required'); return }
    if (!price || price < 1) { setError('Points price must be at least 1'); return }

    const stock = unlimitedStock ? null : parseInt(stockQuantity, 10)
    if (!unlimitedStock && (isNaN(stock!) || stock! < 0)) {
      setError('Stock quantity must be 0 or more')
      return
    }

    setSaving(true)
    try {
      if (isEdit) {
        await updateStoreProduct({
          data: {
            slug,
            productId: product.id,
            name: name.trim(),
            description: description.trim() || null,
            imageUrl: imageUrl || null,
            category: category.trim() || null,
            pointsPrice: price,
            stockQuantity: stock,
            fulfillmentMode,
          },
        })
      } else {
        await createStoreProduct({
          data: {
            slug,
            name: name.trim(),
            description: description.trim() || undefined,
            imageUrl: imageUrl || undefined,
            category: category.trim() || undefined,
            pointsPrice: price,
            stockQuantity: stock,
            fulfillmentMode,
          },
        })
      }
      onClose()
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit Item' : 'Add Store Item'}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Image upload */}
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Image
            </label>
            {imagePreview ? (
              <div className="relative inline-block">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="h-24 w-32 rounded-lg border border-border object-cover"
                />
                {uploading && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40">
                    <Loader2 className="size-5 animate-spin text-white" />
                  </div>
                )}
                <button
                  type="button"
                  onClick={removeImage}
                  className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-foreground text-background shadow"
                >
                  <XIcon className="size-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex h-24 w-32 items-center justify-center rounded-lg border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-brand/40 hover:text-brand"
              >
                <Upload className="size-5" />
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
              className="hidden"
            />
          </div>

          {/* Name */}
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Name <span className="text-destructive-strong">*</span>
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Company T-Shirt"
              maxLength={255}
              required
            />
          </div>

          {/* Description */}
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Description
            </label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="A short description of this item"
              maxLength={1000}
              rows={2}
            />
          </div>

          {/* Category */}
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Category
            </label>
            <Input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. Apparel, Gift Cards"
              maxLength={100}
            />
          </div>

          {/* Points price */}
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Points Price <span className="text-destructive-strong">*</span>
            </label>
            <Input
              type="number"
              value={pointsPrice}
              onChange={(e) => setPointsPrice(e.target.value)}
              placeholder="100"
              min={1}
              max={1000000}
              required
            />
          </div>

          {/* Stock */}
          <div>
            <div className="mb-1.5 flex items-center gap-2">
              <label className="text-caption font-medium text-muted-foreground">Stock</label>
              <label className="flex cursor-pointer items-center gap-1.5 text-caption text-muted-foreground">
                <input
                  type="checkbox"
                  checked={unlimitedStock}
                  onChange={(e) => setUnlimitedStock(e.target.checked)}
                  className="rounded"
                />
                Unlimited
              </label>
            </div>
            {!unlimitedStock && (
              <Input
                type="number"
                value={stockQuantity}
                onChange={(e) => setStockQuantity(e.target.value)}
                placeholder="0"
                min={0}
              />
            )}
          </div>

          {/* Fulfillment mode */}
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Fulfillment
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFulfillmentMode('approval')}
                className={cn(
                  'flex-1 rounded-lg border px-3 py-2 text-caption font-medium transition-colors',
                  fulfillmentMode === 'approval'
                    ? 'border-brand bg-brand/5 text-brand-strong'
                    : 'border-border text-muted-foreground hover:border-foreground/30',
                )}
              >
                Requires Approval
              </button>
              <button
                type="button"
                onClick={() => setFulfillmentMode('auto')}
                className={cn(
                  'flex-1 rounded-lg border px-3 py-2 text-caption font-medium transition-colors',
                  fulfillmentMode === 'auto'
                    ? 'border-brand bg-brand/5 text-brand-strong'
                    : 'border-border text-muted-foreground hover:border-foreground/30',
                )}
              >
                Auto-fulfill
              </button>
            </div>
          </div>

          {error && (
            <p className="text-body text-destructive-strong">{error}</p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="brand" disabled={saving || uploading}>
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Item'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

// ── Delete Product Dialog ────────────────────────────────────────────────

function DeleteProductDialog({
  slug,
  product,
  onClose,
}: {
  slug: string
  product: Product
  onClose: () => void
}) {
  const router = useRouter()
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      await deleteStoreProduct({ data: { slug, productId: product.id } })
      onClose()
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete Item</DialogTitle>
        </DialogHeader>

        <p className="mt-2 text-body text-muted-foreground">
          Are you sure you want to delete <strong className="text-foreground">{product.name}</strong>? This cannot be undone.
        </p>

        {error && (
          <p className="mt-3 text-body text-destructive-strong">{error}</p>
        )}

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
