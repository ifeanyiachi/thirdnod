import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
} from 'lucide-react'
import {
  getActiveCart,
  getCartItemCount,
  updateCartItemQuantity,
  removeCartItem,
} from '@/lib/cart.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { getProfileUrl } from '@/lib/constants'
import { formatPrice } from '@/lib/utils'

type CartData = Awaited<ReturnType<typeof getActiveCart>>
type CartItem = NonNullable<CartData>['items'][number]

export const Route = createFileRoute('/_protected/shop/cart')({
  loader: async () => {
    const [cart, cartCount] = await Promise.all([
      getActiveCart(),
      getCartItemCount(),
    ])
    return { cart, cartCount }
  },
  component: CartPage,
})

function CartPage() {
  const { cart: initialCart, cartCount: initialCartCount } =
    Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()

  const [items, setItems] = useState<CartItem[]>(initialCart?.items ?? [])
  const [cartItemCount, setCartItemCount] = useState(initialCartCount)
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(new Set())

  const profileUrl = getProfileUrl(user)

  const handleUpdateQuantity = async (
    cartItemId: string,
    newQuantity: number,
  ) => {
    if (newQuantity < 1) return
    setUpdatingIds((s) => new Set(s).add(cartItemId))

    const item = items.find((i) => i.id === cartItemId)
    if (!item) return

    const diff = newQuantity - item.quantity
    setItems((prev) =>
      prev.map((i) =>
        i.id === cartItemId ? { ...i, quantity: newQuantity } : i,
      ),
    )
    setCartItemCount((c) => c + diff)

    try {
      await updateCartItemQuantity({ data: { cartItemId, quantity: newQuantity } })
    } catch {
      setItems((prev) =>
        prev.map((i) =>
          i.id === cartItemId ? { ...i, quantity: item.quantity } : i,
        ),
      )
      setCartItemCount((c) => c - diff)
    } finally {
      setUpdatingIds((s) => {
        const next = new Set(s)
        next.delete(cartItemId)
        return next
      })
    }
  }

  const handleRemove = async (cartItemId: string) => {
    const item = items.find((i) => i.id === cartItemId)
    if (!item) return

    setUpdatingIds((s) => new Set(s).add(cartItemId))
    setItems((prev) => prev.filter((i) => i.id !== cartItemId))
    setCartItemCount((c) => c - item.quantity)

    try {
      await removeCartItem({ data: { cartItemId } })
    } catch {
      setItems((prev) => [...prev, item])
      setCartItemCount((c) => c + item.quantity)
    } finally {
      setUpdatingIds((s) => {
        const next = new Set(s)
        next.delete(cartItemId)
        return next
      })
    }
  }

  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice) * item.quantity,
    0,
  )
  const currencyCode = items[0]?.currencyCode ?? 'USD'

  return (
    <AppShell
      activePage="shop"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartItemCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Your Cart"
      pageDescription={items.length === 0 ? 'Your cart is empty' : `${cartItemCount} item${cartItemCount !== 1 ? 's' : ''} in your cart`}
    >
      <div className="relative flex flex-1 flex-col">
        <div className="flex-1 px-4 pb-8 pt-5 md:px-8 md:pt-7">
          {/* Header */}
          <div className="flex items-center gap-3">
            <Link
              to="/shop"
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <div>
              <h1 className="font-heading text-xl font-normal tracking-tight text-foreground md:hidden">
                Your Cart
              </h1>
              <p className="mt-0.5 text-sm text-muted-foreground md:hidden">
                {items.length === 0
                  ? 'Your cart is empty'
                  : `${cartItemCount} item${cartItemCount !== 1 ? 's' : ''} in your cart`}
              </p>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="mt-16 flex flex-col items-center justify-center text-center">
              <ShoppingCart className="size-12 text-muted-foreground/30" />
              <p className="mt-4 text-sm font-medium text-muted-foreground">
                Nothing in your cart yet
              </p>
              <p className="mt-1 text-xs text-muted-foreground/70">
                Browse the shop to find gifts to attach to your nods
              </p>
              <Link to="/shop" className="mt-6">
                <Button variant="brand" className="gap-2">
                  <ShoppingBag className="size-4" />
                  Browse Shop
                </Button>
              </Link>
            </div>
          ) : (
            <div className="mt-6 space-y-4">
              {items.map((item) => {
                const isUpdating = updatingIds.has(item.id)
                const lineTotal = Number(item.unitPrice) * item.quantity

                return (
                  <div
                    key={item.id}
                    className="flex gap-4 rounded-xl border border-border bg-card p-4 transition-opacity"
                    style={{ opacity: isUpdating ? 0.6 : 1 }}
                  >
                    {/* Product image */}
                    <div className="size-20 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          loading="lazy"
                          decoding="async"
                          className="size-full object-cover"
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center">
                          <ShoppingBag className="size-6 text-muted-foreground/30" />
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <Link
                          to="/shop/$slug"
                          params={{ slug: item.productSlug }}
                          className="text-sm font-medium text-foreground hover:underline"
                        >
                          {item.productName}
                        </Link>
                        {item.variantName && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {item.variantName}
                          </p>
                        )}
                      </div>
                      <div className="mt-2 flex items-center gap-3">
                        <div className="flex items-center rounded-lg border border-border">
                          <button
                            type="button"
                            disabled={isUpdating || item.quantity <= 1}
                            onClick={() =>
                              handleUpdateQuantity(item.id, item.quantity - 1)
                            }
                            className="flex size-7 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                          >
                            <Minus className="size-3" />
                          </button>
                          <span className="min-w-[28px] text-center text-xs font-medium text-foreground">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={isUpdating}
                            onClick={() =>
                              handleUpdateQuantity(item.id, item.quantity + 1)
                            }
                            className="flex size-7 items-center justify-center text-muted-foreground transition-colors hover:text-foreground disabled:opacity-40"
                          >
                            <Plus className="size-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={isUpdating}
                          onClick={() => handleRemove(item.id)}
                          className="flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-destructive disabled:opacity-40"
                        >
                          <Trash2 className="size-3" />
                          Remove
                        </button>
                      </div>
                    </div>

                    {/* Price */}
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-foreground">
                        {formatPrice(lineTotal, item.currencyCode)}
                      </p>
                      {item.quantity > 1 && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatPrice(item.unitPrice, item.currencyCode)} each
                        </p>
                      )}
                      {item.originalPrice && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground line-through">
                          {formatPrice(item.originalPrice, item.currencyCode)}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}

              {/* Subtotal */}
              <div className="flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
                <span className="text-sm font-medium text-muted-foreground">
                  Subtotal
                </span>
                <span className="text-base font-semibold text-foreground">
                  {formatPrice(subtotal, currencyCode)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Sticky footer */}
        {items.length > 0 && (
          <div className="sticky bottom-0 border-t border-border bg-card/95 px-4 py-3 backdrop-blur-sm md:px-8 md:py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div
                  className="flex size-9 items-center justify-center rounded-full"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <ShoppingBag className="size-4 text-white" />
                </div>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {formatPrice(subtotal, currencyCode)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {cartItemCount} item{cartItemCount !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <Link to="/shop/checkout">
                <Button variant="brand" className="gap-2">
                  Proceed to Checkout
                  <ArrowRight className="size-4" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  )
}
