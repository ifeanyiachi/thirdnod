import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { ShoppingBag, Package, Star } from 'lucide-react'
import { listStoreProducts, redeemStoreItem, getMyRedemptions } from '@/lib/workspace-store.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/store',
)({
  loader: async ({ params }) => {
    const [products, points, redemptions] = await Promise.all([
      listStoreProducts({ data: { slug: params.slug, activeOnly: true } }),
      getMyPoints({ data: { slug: params.slug } }),
      getMyRedemptions({ data: { slug: params.slug, limit: 20 } }),
    ])
    return { products, points, redemptions }
  },
  component: StorePage,
})

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  pending_approval: { label: 'Pending', className: 'bg-amber-100 text-amber-700' },
  approved: { label: 'Approved', className: 'bg-blue-100 text-blue-700' },
  fulfilled: { label: 'Fulfilled', className: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', className: 'bg-red-100 text-red-700' },
  cancelled: { label: 'Cancelled', className: 'bg-gray-100 text-gray-500' },
}

function StorePage() {
  const { products, points, redemptions } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const [tab, setTab] = useState<'store' | 'history'>('store')

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Company Store"
          subtitle="Redeem your points for rewards"
          action={
            <div className="rounded-lg border border-border bg-card px-4 py-2">
              <span className="text-sm text-muted-foreground">Balance: </span>
              <span className="text-lg font-bold text-foreground">{points.redeemableBalance}</span>
              <span className="text-sm text-muted-foreground"> pts</span>
            </div>
          }
          className="mb-8"
        />

        <div className="mb-6">
          <FilterBar
            options={[
              { value: 'store' as const, label: 'Store' },
              { value: 'history' as const, label: `My Redemptions${redemptions.items.length > 0 ? ` (${redemptions.items.length})` : ''}` },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'store' ? (
          <StoreGrid
            products={products}
            balance={points.redeemableBalance}
            slug={slug}
          />
        ) : (
          <RedemptionHistory items={redemptions.items} />
        )}
      </div>
    </div>
  )
}

type Product = Awaited<ReturnType<typeof listStoreProducts>>[number]

function StoreGrid({
  products,
  balance,
  slug,
}: {
  products: Product[]
  balance: number
  slug: string
}) {
  const [redeemingId, setRedeemingId] = useState<string | null>(null)

  if (products.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="No items yet"
        description="Your workspace admin hasn't added any store items yet. Check back soon!"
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
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {product.description}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Star className="size-4 text-brand" />
            <span className="text-lg font-bold text-foreground">
              {product.pointsPrice}
            </span>
            <span className="text-xs text-muted-foreground">pts</span>
          </div>

          <span
            className={cn(
              'text-xs font-medium',
              !inStock
                ? 'text-red-500'
                : product.stockQuantity !== null && product.stockQuantity <= 5
                  ? 'text-amber-600'
                  : 'text-emerald-600',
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
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-emerald-100">
              <Star className="size-6 text-emerald-600" />
            </div>
            <p className="mt-3 font-semibold text-foreground">Redeemed!</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {product.fulfillmentMode === 'auto'
                ? 'Your reward has been fulfilled.'
                : 'Your request is pending admin approval.'}
            </p>
          </div>
        ) : (
          <>
            <h3 className="text-lg font-bold text-foreground">Confirm Redemption</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Are you sure you want to redeem this item?
            </p>

            <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3">
              <p className="font-medium text-foreground">{product.name}</p>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Cost</span>
                <span className="font-semibold text-foreground">
                  {product.pointsPrice} pts
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Your balance</span>
                <span className="font-semibold text-foreground">{balance} pts</span>
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-border pt-1 text-sm">
                <span className="text-muted-foreground">After redemption</span>
                <span className="font-semibold text-foreground">
                  {balance - product.pointsPrice} pts
                </span>
              </div>
            </div>

            {error && (
              <p className="mt-3 text-sm text-red-600">{error}</p>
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
              <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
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
                'shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium',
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
