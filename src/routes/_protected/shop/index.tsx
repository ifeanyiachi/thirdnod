import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Search, Package, ShoppingBag, ShoppingCart, ArrowRight, Minus, Plus, X, ChevronDown } from 'lucide-react'
import { getShopProductsPage, getShopCategories } from '@/lib/shop.functions'
import { getUserCountry } from '@/lib/country.functions'
import { getActiveCart, getCartItemCount, updateCartItemQuantity, removeCartItem, addToCart } from '@/lib/cart.functions'
import { Pagination } from '@/components/shop/pagination'
import { ProductCard } from '@/components/shop/product-card'
import { FloatingChatButton } from '@/components/ai-chat/floating-chat-button'
import { AppShell } from '@/components/layout/app-shell'
import { EmptyState } from '@/components/workspace/empty-state'
import { Button } from '@/components/ui/app-button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import { getProfileUrl } from '@/lib/constants'
import { fieldClass } from '@/components/ui/input'
import { chipVariants } from '@/components/ui/chip'

type ShopProduct = Awaited<ReturnType<typeof getShopProductsPage>>['items'][number]
type ShopCategory = Awaited<ReturnType<typeof getShopCategories>>[number]

/** Fills whole rows at every width: 2, 3 or 4 to a row. */
const PAGE_SIZE = 48

/** In the address, so Back from a product returns to the same place. */
type ShopSearch = { q?: string; category?: string; page?: number }

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export const Route = createFileRoute('/_protected/shop/')({
  validateSearch: (search: Record<string, unknown>): ShopSearch => {
    const page = Number(search.page)
    return {
      q: ['string', 'number'].includes(typeof search.q) ? String(search.q) || undefined : undefined,
      category: UUID.test(String(search.category)) ? String(search.category) : undefined,
      page: Number.isInteger(page) && page > 1 ? page : undefined,
    }
  },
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
  const { q, category: activeCategoryId = null, page = 1 } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const updateSearch = useCallback(
    (next: ShopSearch) => navigate({ search: (prev) => ({ ...prev, ...next }), replace: true, resetScroll: false }),
    [navigate],
  )

  const [products, setProducts] = useState<ShopProduct[]>([])
  const [total, setTotal] = useState(0)
  const latestFetch = useRef(0)
  const gridRef = useRef<HTMLDivElement>(null)
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState(q ?? '')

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

  useEffect(() => {
    if (!countryResolved) return
    getShopCategories({ data: { country: countryCode ?? undefined } }).then(
      setCategories,
    )
  }, [countryResolved, countryCode])

  // The address changed without typing, e.g. the Shop link in the menu: the box follows it.
  const sentSearch = useRef(q)
  useEffect(() => {
    if (q === sentSearch.current) return
    sentSearch.current = q
    setSearch(q ?? '')
  }, [q])

  // Only typing waits; a page or category change loads straight away.
  useEffect(() => {
    if (search === (sentSearch.current ?? '')) return
    const timeout = setTimeout(() => {
      sentSearch.current = search || undefined
      updateSearch({ q: sentSearch.current, page: undefined })
    }, 300)
    return () => clearTimeout(timeout)
  }, [search, updateSearch])

  useEffect(() => {
    if (!countryResolved) return
    const fetchId = ++latestFetch.current
    setLoading(true)
    getShopProductsPage({
      data: { search: q, categoryId: activeCategoryId ?? undefined, country: countryCode ?? undefined, page, pageSize: PAGE_SIZE },
    })
      .then((result) => {
        // A slower, older request must not replace a newer page.
        if (fetchId !== latestFetch.current) return
        const lastPage = Math.max(1, Math.ceil(result.total / PAGE_SIZE))
        if (page > lastPage) {
          updateSearch({ page: lastPage > 1 ? lastPage : undefined })
          return
        }
        setProducts(result.items)
        setTotal(result.total)
      })
      .finally(() => {
        if (fetchId === latestFetch.current) setLoading(false)
      })
  }, [q, activeCategoryId, page, countryCode, countryResolved, updateSearch])

  const selectCategory = (id: string | null) => updateSearch({ category: id ?? undefined, page: undefined })

  function changePage(next: number) {
    updateSearch({ page: next > 1 ? next : undefined })
    gridRef.current?.closest('main')?.scrollTo({ top: 0 })
  }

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
                className={cn(fieldClass, 'pl-9')}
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
                      className={chipVariants()}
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
                    onClick={() => selectCategory(chip.id)}
                    className={chipVariants({ selected: activeCategoryId === chip.id })}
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
                      className={chipVariants({ selected: allChips.slice(visibleChipCount).some((c) => c.id === activeCategoryId) })}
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
                              selectCategory(chip.id)
                              setShowMoreDropdown(false)
                            }}
                            className={cn(
                      'flex w-full items-center justify-between px-3 py-1.5 text-left text-caption transition-colors',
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
          <div ref={gridRef} className="mt-6">
            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <Skeleton key={i} className="aspect-[3/4] rounded-xl" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No products found"
                description={search ? 'Try a different search term' : 'Check back later for new products'}
              />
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
            {total > PAGE_SIZE && (
              <div className="mt-8 border-t border-border pt-4">
                <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={changePage} />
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
                          <div className="flex items-center gap-3 min-w-0">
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
