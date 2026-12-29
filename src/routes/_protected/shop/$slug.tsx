import { createFileRoute, Link, useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ShoppingBag, ShoppingCart, ArrowRight, Minus, Plus, Package, X } from 'lucide-react'
import { getUserCountry } from '@/lib/country.functions'
import { getCartItemCount, getActiveCart, addToCart, updateCartItemQuantity, removeCartItem } from '@/lib/cart.functions'
import { ProductDetail } from '@/components/shop/product-detail'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/app-button'
import { Spinner } from '@/components/ui/spinner'
import { getProfileUrl } from '@/lib/constants'
import { formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

export const Route = createFileRoute('/_protected/shop/$slug')({
  loader: async () => {
    const [countryData, cartCount] = await Promise.all([
      getUserCountry(),
      getCartItemCount(),
    ])
    return {
      countryCode: countryData.countryCode,
      cartCount,
    }
  },
  component: ShopProductPage,
})

function ShopProductPage() {
  const { slug } = Route.useParams()
  const { countryCode, cartCount: initialCartCount } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()
  const navigate = useNavigate()
  const router = useRouter()
  const canGoBack = useCanGoBack()

  const [cartItemCount, setCartItemCount] = useState(initialCartCount)

  const profileUrl = getProfileUrl(user)

  const handleAddItem = async (item: GiftItem) => {
    setCartItemCount((c) => c + item.quantity)
    await addToCart({
      data: {
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
      },
    })
  }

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
      pageTitle="Gift Shop"
      hidePhoneTitle
    >
      <div className="relative flex flex-1 flex-col">
        <div className="flex-1">
          <ProductDetail
            slug={slug}
            // Back to the same page, category and search in the shop.
            onBack={() => (canGoBack ? router.history.back() : navigate({ to: '/shop' }))}
            onAddItem={handleAddItem}
            country={countryCode ?? undefined}
          />
        </div>

        {cartItemCount > 0 && (
          <CartFooter cartItemCount={cartItemCount} onCartChange={setCartItemCount} />
        )}
      </div>
    </AppShell>
  )
}

type CartItem = {
  id: string
  productName: string
  imageUrl: string | null
  currencyCode: string
  variantName: string | null
  unitPrice: string
  quantity: number
}

function CartFooter({
  cartItemCount,
  onCartChange,
}: {
  cartItemCount: number
  onCartChange: (n: number) => void
}) {
  const [showCart, setShowCart] = useState(false)
  const [items, setItems] = useState<CartItem[]>([])
  const [loading, setLoading] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowCart(false)
      }
    }
    if (showCart) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showCart])

  async function openCart() {
    if (showCart) {
      setShowCart(false)
      return
    }
    setShowCart(true)
    setLoading(true)
    try {
      const cart = await getActiveCart()
      setItems(cart?.items ?? [])
    } finally {
      setLoading(false)
    }
  }

  async function handleUpdateQty(itemId: string, delta: number) {
    const item = items.find((i) => i.id === itemId)
    if (!item) return
    const newQty = item.quantity + delta
    if (newQty < 1) return
    setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity: newQty } : i)))
    try {
      await updateCartItemQuantity({ data: { cartItemId: itemId, quantity: newQty } })
    } catch {
      setItems((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity: item.quantity } : i)))
    }
  }

  async function handleRemove(itemId: string) {
    const prev = items
    const updated = items.filter((i) => i.id !== itemId)
    setItems(updated)
    onCartChange(updated.reduce((sum, i) => sum + i.quantity, 0))
    try {
      await removeCartItem({ data: { cartItemId: itemId } })
    } catch {
      setItems(prev)
      onCartChange(prev.reduce((sum, i) => sum + i.quantity, 0))
    }
  }

  const subtotal = items.reduce((sum, i) => sum + Number(i.unitPrice) * i.quantity, 0)
  const currency = items[0]?.currencyCode ?? 'NGN'

  return (
    <div className="sticky bottom-0 border-t border-border bg-card/95 px-4 py-3 backdrop-blur-sm md:px-8 md:py-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-full" style={{ backgroundColor: 'var(--brand)' }}>
            <ShoppingBag className="size-4 text-white" />
          </div>
          <p className="text-body font-medium text-foreground">
            {cartItemCount} item{cartItemCount !== 1 ? 's' : ''} in cart
          </p>
        </div>

        <div className="relative flex items-center gap-2" ref={dropdownRef}>
          <Button
            variant="outline"
            className="hidden md:inline-flex"
            onClick={openCart}
          >
            <ShoppingCart className="size-4" />
            View cart
          </Button>
          <Link to="/shop/cart" className="md:hidden">
            <Button variant="outline">
              <ShoppingCart className="size-4" />
              Cart
            </Button>
          </Link>
          <Link to="/nods/new" search={{ draftId: undefined, fromCart: true, recipientName: undefined, recipientEmail: undefined }}>
            <Button variant="brand">
              <span className="hidden md:inline">Continue to create nod</span>
              <span className="md:hidden">Create nod</span>
              <ArrowRight className="size-4" />
            </Button>
          </Link>

          {showCart && (
            <div className="absolute bottom-full right-0 mb-2 hidden w-96 overflow-hidden rounded-xl border border-border bg-white shadow-xl md:block">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h3 className="text-body font-semibold text-foreground">Your Cart</h3>
                <button type="button" onClick={() => setShowCart(false)} className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <X className="size-4" />
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <Spinner className="text-muted-foreground" />
                  </div>
                ) : items.length === 0 ? (
                  <p className="py-8 text-center text-body text-muted-foreground">Cart is empty</p>
                ) : (
                  <div className="divide-y divide-border">
                    {items.map((item) => (
                      <div key={item.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                              {item.imageUrl ? (
                                <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                              ) : (
                                <Package className="size-5 text-muted-foreground/40" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-body font-medium text-foreground">{item.productName}</p>
                              {item.variantName && (
                                <p className="text-caption text-muted-foreground">{item.variantName}</p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemove(item.id)}
                            className="shrink-0 rounded-md p-1 text-muted-foreground/60 hover:bg-destructive/10 hover:text-destructive"
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between pl-14">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.id, -1)}
                              disabled={item.quantity <= 1}
                              className="flex size-6 items-center justify-center rounded border border-border text-muted-foreground hover:bg-muted disabled:opacity-30"
                            >
                              <Minus className="size-3" />
                            </button>
                            <span className="min-w-[24px] text-center text-caption font-medium">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.id, 1)}
                              className="flex size-6 items-center justify-center rounded border border-border text-muted-foreground hover:bg-muted"
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
                          <p className="text-body font-medium text-foreground">
                            {formatPrice(Number(item.unitPrice) * item.quantity, currency)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {items.length > 0 && (
                <div className="border-t border-border px-4 py-3">
                  <div className="flex items-center justify-between">
                    <span className="text-body text-muted-foreground">Subtotal</span>
                    <span className="text-body font-semibold text-foreground">{formatPrice(subtotal, currency)}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
