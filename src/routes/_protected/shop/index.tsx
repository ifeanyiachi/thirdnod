import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Search, Package, ShoppingBag, ShoppingCart, ArrowRight, Minus, Plus, X, ChevronDown } from 'lucide-react'
import { getShopProducts, getShopCategories } from '@/lib/shop.functions'
import { getUserCountry } from '@/lib/country.functions'
import { getActiveCart, getCartItemCount, updateCartItemQuantity, removeCartItem, addToCart } from '@/lib/cart.functions'
import { ProductCard } from '@/components/shop/product-card'
import { FloatingChatButton } from '@/components/ai-chat/floating-chat-button'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import { getProfileUrl } from '@/lib/constants'

type ShopProduct = Awaited<ReturnType<typeof getShopProducts>>[number]
type ShopCategory = Awaited<ReturnType<typeof getShopCategories>>[number]

export const Route = createFileRoute('/_protected/shop/')({
  loader: async () => {
    const [countryData, cartCount] = await Promise.all([
      getUserCountry(),
      getCartItemCount(),
    ])
    return { countryData, cartCount }
  },
  component: ShopPage,
})

function ShopPage() {
  const { countryData, cartCount: initialCartCount } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()
  const navigate = useNavigate()

  const [products, setProducts] = useState<ShopProduct[]>([])
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)

  const [countryCode] = useState<string | null>(countryData.countryCode)
  const [countryResolved] = useState(true)
  const [cartItemCount, setCartItemCount] = useState(initialCartCount)

  const [showMoreDropdown, setShowMoreDropdown] = useState(false)
  const [visibleChipCount, setVisibleChipCount] = useState<number | null>(null)
  const chipContainerRef = useRef<HTMLDivElement>(null)
  const chipMeasureRef = useRef<HTMLDivElement>(null)
  const moreDropdownRef = useRef<HTMLDivElement>(null)
  const lastContainerWidth = useRef<number>(0)

  const visibleCategories = categories.filter((c) => c.productCount > 0)
  const allChips: Array<{ id: string | null; name: string; productCount?: number }> = [
    { id: null, name: 'All' },
    ...visibleCategories,
  ]
  const moreButtonWidth = 80
  const chipGap = 8

  const measureChips = useCallback((force?: boolean) => {
    const measure = chipMeasureRef.current
    const container = chipContainerRef.current
    if (!measure || !container || allChips.length <= 1) {
      setVisibleChipCount(null)
      return
    }

    const containerWidth = container.getBoundingClientRect().width
    if (!force && lastContainerWidth.current > 0 && Math.abs(containerWidth - lastContainerWidth.current) < 20) {
      return
    }
    lastContainerWidth.current = containerWidth

    const chips = Array.from(measure.children) as HTMLElement[]
    let usedWidth = 0
    let fitCount = 0

    for (let i = 0; i < chips.length; i++) {
      const chipWidth = chips[i].getBoundingClientRect().width
      const nextWidth = usedWidth + (i > 0 ? chipGap : 0) + chipWidth
      const needsMore = i < chips.length - 1
      const spaceForMore = needsMore ? chipGap + moreButtonWidth : 0

      if (nextWidth + spaceForMore > containerWidth) break
      usedWidth = nextWidth
      fitCount++
    }

    if (fitCount >= allChips.length) {
      setVisibleChipCount(null)
    } else {
      setVisibleChipCount(Math.max(1, fitCount))
    }
  }, [allChips.length])

  useLayoutEffect(() => {
    measureChips(true)
  }, [measureChips])

  useEffect(() => {
    const container = chipContainerRef.current
    if (!container) return
    const observer = new ResizeObserver(() => measureChips())
    observer.observe(container)
    return () => observer.disconnect()
  }, [measureChips])

  useEffect(() => {
    if (!showMoreDropdown) return
    const handleClickOutside = (e: MouseEvent) => {
      if (moreDropdownRef.current && !moreDropdownRef.current.contains(e.target as Node)) {
        setShowMoreDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showMoreDropdown])

  const fetchProducts = useCallback(
    async (s: string, catId: string | null, country: string | null) => {
      setLoading(true)
      try {
        const data = await getShopProducts({
          data: {
            search: s || undefined,
            categoryId: catId ?? undefined,
            country: country ?? undefined,
          },
        })
        setProducts(data)
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    if (!countryResolved) return
    getShopCategories({ data: { country: countryCode ?? undefined } }).then(
      setCategories,
    )
    fetchProducts('', null, countryCode)
  }, [countryResolved, countryCode, fetchProducts])

  useEffect(() => {
    if (!countryResolved) return
    const timeout = setTimeout(() => {
      fetchProducts(search, activeCategoryId, countryCode)
    }, 300)
    return () => clearTimeout(timeout)
  }, [search, activeCategoryId, countryCode, countryResolved, fetchProducts])

  const profileUrl = getProfileUrl(user)

  async function handleAddToCart(item: { id: string }) {
    setCartItemCount((c) => c + 1)
    await addToCart({
      data: {
        productId: item.id,
        variantId: null,
        quantity: 1,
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
      pageDescription="Browse gifts to attach to your nods"
    >
      <div className="relative flex flex-1 flex-col">
        <div className="px-4 pb-8 pt-5 md:px-8 md:pt-7">
          {/* Search + Categories */}
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative w-56 shrink-0">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search gifts..."
                className="w-full rounded-lg border border-border bg-transparent py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>

            {visibleCategories.length > 0 && (
              <div ref={chipContainerRef} className="flex min-w-0 flex-1 items-center gap-2">
                {/* Hidden measurer */}
                <div
                  ref={chipMeasureRef}
                  className="pointer-events-none invisible fixed -top-[9999px] left-0 flex gap-2 whitespace-nowrap"
                  aria-hidden="true"
                >
                  {allChips.map((chip) => (
                    <span
                      key={chip.id ?? '_all'}
                      className="shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium"
                    >
                      {chip.name}
                      {'productCount' in chip && chip.productCount != null && (
                        <span className="ml-1">{chip.productCount}</span>
                      )}
                    </span>
                  ))}
                </div>

                {/* Visible chips */}
                {(visibleChipCount !== null
                  ? allChips.slice(0, visibleChipCount)
                  : allChips
                ).map((chip) => (
                  <button
                    key={chip.id ?? '_all'}
                    type="button"
                    onClick={() => setActiveCategoryId(chip.id)}
                    className={cn(
                      'shrink-0 rounded-full px-4 py-1.5 text-xs font-medium transition-colors',
                      activeCategoryId === chip.id
                        ? 'border border-brand text-brand'
                        : 'border border-border text-foreground hover:bg-muted',
                    )}
                  >
                    {chip.name}
                    {'productCount' in chip && chip.productCount != null && (
                      <span className="ml-1 text-muted-foreground">
                        {chip.productCount}
                      </span>
                    )}
                  </button>
                ))}

                {/* More dropdown */}
                {visibleChipCount !== null && visibleChipCount < allChips.length && (
                  <div ref={moreDropdownRef} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowMoreDropdown((v) => !v)}
                      className={cn(
                        'flex items-center gap-1 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors',
                        allChips.slice(visibleChipCount).some((c) => c.id === activeCategoryId)
                          ? 'border-brand text-brand'
                          : 'border-border text-foreground hover:bg-muted',
                      )}
                    >
                      More
                      <ChevronDown className="size-3" />
                    </button>
                    {showMoreDropdown && (
                      <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[180px] rounded-lg border border-border bg-background py-1 shadow-lg">
                        {allChips.slice(visibleChipCount).map((chip) => (
                          <button
                            key={chip.id ?? '_all'}
                            type="button"
                            onClick={() => {
                              setActiveCategoryId(chip.id)
                              setShowMoreDropdown(false)
                            }}
                            className={cn(
                              'flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors',
                              activeCategoryId === chip.id
                                ? 'bg-muted font-medium text-foreground'
                                : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                            )}
                          >
                            {chip.name}
                            {'productCount' in chip && chip.productCount != null && (
                              <span className="text-muted-foreground">{chip.productCount}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Product Grid */}
          <div className="mt-6">
            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl bg-muted/30 py-20 text-center">
                <Package className="size-12 text-muted-foreground/30" />
                <p className="mt-4 text-sm font-medium text-muted-foreground">
                  No products found
                </p>
                <p className="mt-1 text-xs text-muted-foreground/70">
                  {search ? 'Try a different search term' : 'Check back later for new products'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    id={product.id}
                    slug={product.slug}
                    name={product.name}
                    description={product.description}
                    primaryImageUrl={product.primaryImageUrl}
                    basePrice={product.basePrice}
                    salePrice={product.salePrice}
                    currencyCode={product.currencyCode}
                    variantCount={product.variantCount}
                    onSelect={(slug) => navigate({ to: '/shop/$slug', params: { slug } })}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky cart footer */}
        {cartItemCount > 0 && (
          <CartFooter cartItemCount={cartItemCount} onCartChange={setCartItemCount} />
        )}
      </div>

      <FloatingChatButton placement="shop" />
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
          <p className="text-sm font-medium text-foreground">
            {cartItemCount} item{cartItemCount !== 1 ? 's' : ''} in cart
          </p>
        </div>

        <div className="relative flex items-center gap-2" ref={dropdownRef}>
          <Button
            variant="outline"
            className="hidden gap-2 rounded-full md:inline-flex"
            onClick={openCart}
          >
            <ShoppingCart className="size-4" />
            View cart
          </Button>
          <Link to="/shop/cart" className="md:hidden">
            <Button variant="outline" className="gap-2 rounded-full">
              <ShoppingCart className="size-4" />
              Cart
            </Button>
          </Link>
          <Link to="/nods/new" search={{ draftId: undefined, fromCart: true, recipientName: undefined, recipientEmail: undefined }}>
            <Button variant="brand" className="gap-2">
              <span className="hidden md:inline">Continue to create nod</span>
              <span className="md:hidden">Create nod</span>
              <ArrowRight className="size-4" />
            </Button>
          </Link>

          {showCart && (
            <div className="absolute bottom-full right-0 mb-2 hidden w-96 overflow-hidden rounded-xl border border-border bg-white shadow-xl md:block">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h3 className="text-sm font-semibold text-foreground">Your Cart</h3>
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
                  <p className="py-8 text-center text-sm text-muted-foreground">Cart is empty</p>
                ) : (
                  <div className="divide-y divide-border">
                    {items.map((item) => (
                      <div key={item.id} className="px-4 py-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
                              {item.imageUrl ? (
                                <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                              ) : (
                                <Package className="size-5 text-muted-foreground/40" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">{item.productName}</p>
                              {item.variantName && (
                                <p className="text-xs text-muted-foreground">{item.variantName}</p>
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
                            <span className="min-w-[24px] text-center text-xs font-medium">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(item.id, 1)}
                              className="flex size-6 items-center justify-center rounded border border-border text-muted-foreground hover:bg-muted"
                            >
                              <Plus className="size-3" />
                            </button>
                          </div>
                          <p className="text-sm font-medium text-foreground">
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
                    <span className="text-sm text-muted-foreground">Subtotal</span>
                    <span className="text-sm font-semibold text-foreground">{formatPrice(subtotal, currency)}</span>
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
