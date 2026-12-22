import { useEffect, useState, useCallback, useRef, useLayoutEffect } from 'react'
import { Search, Package, ChevronDown, X, Truck, Maximize2 } from 'lucide-react'
import { getShopProducts, getShopProductsPage, getShopCategories } from '@/lib/shop.functions'
import { getUserCountry, saveUserCountry } from '@/lib/country.functions'
import { getCurrencyForCountry } from '@/lib/country'
import { ProductCard, type ProductCardItem } from './product-card'
import { ProductRow } from './product-row'
import { Pagination } from './pagination'
import { ProductDetail } from './product-detail'
import { CountryPicker } from './country-picker'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

type ShopProduct = Awaited<ReturnType<typeof getShopProducts>>[number]
type ShopCategory = Awaited<ReturnType<typeof getShopCategories>>[number]

const PAGE_SIZES = [30, 50] as const

export function GiftStoreModal({
  onClose,
  onAddItem,
  giftItems,
  addLabel,
  hideCartSummary,
  excludeProductIds,
  excludeStoreCredits,
  layout = 'fullscreen',
  initialSlug,
  recipientFirstName,
}: {
  onClose: () => void
  onAddItem: (item: GiftItem) => void
  giftItems: GiftItem[]
  addLabel?: string
  hideCartSummary?: boolean
  excludeProductIds?: string[]
  excludeStoreCredits?: boolean
  /**
   * 'drawer': full-screen on mobile, a 560px right drawer on desktop, with
   * pages, a running total, and a button that opens the shop in full.
   */
  layout?: 'fullscreen' | 'drawer'
  /** Open straight on this product (e.g. one that needs a variant chosen). */
  initialSlug?: string
  recipientFirstName?: string | null
}) {
  const drawer = layout === 'drawer'
  // Desktop: the drawer swapped for a shop that fills the screen. Search, category and page carry over.
  const [full, setFull] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0])
  const [total, setTotal] = useState(0)
  const listRef = useRef<HTMLDivElement>(null)
  const latestFetch = useRef(0)
  const [view, setView] = useState<'grid' | 'detail'>(initialSlug ? 'detail' : 'grid')
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSlug ?? null)

  const [products, setProducts] = useState<ShopProduct[]>([])
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)

  const [countryCode, setCountryCode] = useState<string | null>(null)
  const [showCountryPicker, setShowCountryPicker] = useState(false)
  const [detectedCountry, setDetectedCountry] = useState<string | null>(null)
  const [countryResolved, setCountryResolved] = useState(false)

  const [showMoreDropdown, setShowMoreDropdown] = useState(false)
  const [visibleChipCount, setVisibleChipCount] = useState<number | null>(null)
  const chipContainerRef = useRef<HTMLDivElement>(null)
  const chipMeasureRef = useRef<HTMLDivElement>(null)
  const moreDropdownRef = useRef<HTMLDivElement>(null)
  const lastContainerWidth = useRef<number>(0)

  const cartItemCount = giftItems.reduce((sum, i) => sum + i.quantity, 0)
  const cartTotal = giftItems.reduce(
    (sum, i) => sum + Number(i.unitPrice) * i.quantity,
    0,
  )
  const cartCurrency =
    giftItems[0]?.currencyCode ?? getCurrencyForCountry(countryCode)

  const allChips = [{ id: null, name: 'All' }, ...categories]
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
    getUserCountry()
      .then((res) => {
        if (!res.detected) {
          setCountryCode(res.countryCode)
          setCountryResolved(true)
        } else {
          setDetectedCountry(res.countryCode)
          setShowCountryPicker(true)
        }
      })
      .catch(() => {
        setCountryCode(null)
        setCountryResolved(true)
      })
  }, [])

  const handleCountryConfirm = async (code: string) => {
    setCountryCode(code)
    setShowCountryPicker(false)
    setCountryResolved(true)
    await saveUserCountry({ data: { countryCode: code } })
  }

  const fetchProducts = useCallback(
    async (s: string, catId: string | null, country: string | null) => {
      const fetchId = ++latestFetch.current
      const filters = { search: s || undefined, categoryId: catId ?? undefined, country: country ?? undefined }
      setLoading(true)
      try {
        const result = drawer
          ? await getShopProductsPage({ data: { ...filters, page, pageSize } })
          : { items: await getShopProducts({ data: filters }), total: 0 }
        // A slower, older request must not replace a newer page.
        if (fetchId !== latestFetch.current) return
        setProducts(result.items)
        setTotal(result.total)
        listRef.current?.scrollTo({ top: 0 })
      } finally {
        if (fetchId === latestFetch.current) setLoading(false)
      }
    },
    [drawer, page, pageSize],
  )

  useEffect(() => {
    if (!countryResolved) return
    getShopCategories({ data: { country: countryCode ?? undefined } }).then(
      setCategories,
    )
  }, [countryResolved, countryCode])

  // Only typing waits; a page or category change loads straight away.
  const lastSearch = useRef(search)
  useEffect(() => {
    if (!countryResolved) return
    const delay = lastSearch.current === search ? 0 : 300
    const timeout = setTimeout(() => {
      lastSearch.current = search
      fetchProducts(search, activeCategoryId, countryCode)
    }, delay)
    return () => clearTimeout(timeout)
  }, [search, activeCategoryId, countryCode, countryResolved, fetchProducts])

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (open) return
      if (showCountryPicker) return
      if (view === 'detail') {
        setView('grid')
        setSelectedSlug(null)
      } else {
        onClose()
      }
    },
    [view, onClose, showCountryPicker],
  )

  const handleSelectProduct = (slug: string) => {
    setSelectedSlug(slug)
    setView('detail')
  }

  const handleBack = () => {
    setView('grid')
    setSelectedSlug(null)
  }

  const handleDirectAdd = (product: ProductCardItem) => {
    const price = product.salePrice && Number(product.salePrice) < Number(product.basePrice)
      ? product.salePrice
      : product.basePrice
    onAddItem({
      id: crypto.randomUUID(),
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      imageUrl: product.imageUrl,
      currencyCode: product.currencyCode,
      variantId: null,
      variantName: null,
      unitPrice: price,
      originalPrice: product.salePrice ? product.basePrice : null,
      quantity: 1,
    })
  }

  const filteredProducts = products.filter((p) => {
    if (excludeStoreCredits && p.productType === 'store_credit') return false
    if (excludeProductIds?.includes(p.id)) return false
    return true
  })

  const searchInput = (
    <>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        placeholder="Search gifts..."
        aria-label="Search gifts"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value)
          setPage(1)
        }}
        className="w-full rounded-lg border border-border bg-transparent py-2 pl-9 pr-3 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
      />
    </>
  )

  // Category chips — inline with search
  const chipRow =
    categories.length > 0 && (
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
              className="shrink-0 rounded-full border px-4 py-1 text-caption font-medium"
            >
              {chip.name}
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
              'shrink-0 rounded-full border px-4 py-1 text-caption font-medium transition-colors',
              activeCategoryId === chip.id
                ? 'border-foreground bg-foreground text-background'
                : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
            )}
          >
            {chip.name}
          </button>
        ))}

        {/* More dropdown */}
        {visibleChipCount !== null && visibleChipCount < allChips.length && (
          <div ref={moreDropdownRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setShowMoreDropdown((v) => !v)}
              className={cn(
                'flex items-center gap-1 rounded-full border px-4 py-1 text-caption font-medium transition-colors',
                allChips.slice(visibleChipCount).some((c) => c.id === activeCategoryId)
                  ? 'border-foreground bg-foreground text-background'
                  : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
              )}
            >
              More
              <ChevronDown className="size-3" />
            </button>
            {showMoreDropdown && (
              <div className="absolute right-0 top-full z-50 mt-1.5 min-w-[160px] rounded-lg border border-border bg-background py-1 shadow-lg">
                {allChips.slice(visibleChipCount).map((chip) => (
                  <button
                    key={chip.id ?? '_all'}
                    type="button"
                    onClick={() => {
                      setActiveCategoryId(chip.id)
                      setShowMoreDropdown(false)
                    }}
                    className={cn(
                      'w-full px-3 py-1.5 text-left text-caption transition-colors',
                      activeCategoryId === chip.id
                        ? 'bg-muted font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                    )}
                  >
                    {chip.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    )

  return (
    <Dialog open={true} onOpenChange={handleOpenChange}>
      <DialogContent
        className={cn(
          'mx-0 flex h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none bg-background p-0 shadow-2xl',
          drawer && !full && 'md:ml-auto md:max-w-[560px]',
        )}
      >
        {view === 'grid' && (
          <>
            {/* Header */}
            {drawer ? (
              <div className="shrink-0 space-y-3 border-b px-5 pb-3 pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-title text-foreground">
                      {recipientFirstName ? `A gift for ${recipientFirstName}` : 'Add a gift'}
                    </h2>
                    <p className="mt-0.5 flex items-center gap-1.5 text-caption text-muted-foreground">
                      <Truck className="size-3.5" />
                      Arrives with your nod.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!full && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setFull(true)}
                        className="hidden h-9 gap-1.5 rounded-full px-3.5 text-caption font-medium md:inline-flex"
                      >
                        <Maximize2 className="size-3.5" />
                        Open full shop
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close"
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <X className="size-5" />
                    </button>
                  </div>
                </div>
                <div className="relative">{searchInput}</div>
                {categories.length > 0 && (
                  <div role="group" aria-label="Gift categories" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
                    {allChips.map((chip) => (
                      <button
                        key={chip.id ?? '_all'}
                        type="button"
                        aria-pressed={activeCategoryId === chip.id}
                        onClick={() => {
                          setActiveCategoryId(chip.id)
                          setPage(1)
                        }}
                        className={cn(
                          'h-9 shrink-0 rounded-full border px-4 text-caption font-medium transition-colors',
                          activeCategoryId === chip.id
                            ? 'border-foreground bg-foreground text-background'
                            : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                        )}
                      >
                        {chip.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
            <div className="flex shrink-0 items-center gap-4 border-b px-6 py-3.5">
              <span className="text-body text-muted-foreground">Shopping</span>

              <div className="relative w-56 shrink-0">{searchInput}</div>

              {chipRow}

              <div className="ml-auto flex shrink-0 items-center gap-4">
                {!hideCartSummary && (
                  <div className="flex items-center gap-2">
                    <span className="text-body text-muted-foreground">
                      {cartItemCount} item{cartItemCount !== 1 ? 's' : ''}
                    </span>
                    <span className="text-body-lg font-bold text-foreground">
                      {formatPrice(cartTotal.toString(), cartCurrency)}
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-full px-8 py-2 text-body font-medium text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  Continue
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="rounded-md p-1.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="size-5" />
                </button>
              </div>
            </div>
            )}

            {/* Product grid */}
            <div ref={listRef} className={cn('flex-1 overflow-y-auto', drawer && !full ? 'px-2.5 py-3' : 'px-6 py-6')}>
              {loading ? (
                drawer && !full ? (
                  <div>
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-4 p-2.5">
                        <Skeleton className="size-24 rounded-xl" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-1/2" />
                          <Skeleton className="h-3 w-full" />
                          <Skeleton className="h-4 w-1/4" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="flex flex-col gap-3">
                      <Skeleton className="aspect-square rounded-xl" />
                      <div className="flex justify-between">
                        <Skeleton className="h-4 w-1/2" />
                        <Skeleton className="h-4 w-1/4" />
                      </div>
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-7 w-24" />
                    </div>
                  ))}
                </div>
                )
              ) : filteredProducts.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-3 py-20">
                  <Package className="size-12 text-muted-foreground/30" />
                  <p className="text-body text-muted-foreground">
                    {search || activeCategoryId
                      ? 'No gifts match your search'
                      : 'No gifts available yet'}
                  </p>
                </div>
              ) : (
                drawer && !full ? (
                  <div>
                    {filteredProducts.map((product) => (
                      <ProductRow
                        key={product.id}
                        slug={product.slug}
                        name={product.name}
                        description={product.description}
                        primaryImageUrl={product.primaryImageUrl}
                        basePrice={product.basePrice}
                        salePrice={product.salePrice}
                        currencyCode={product.currencyCode}
                        productType={product.productType}
                        isCustomAmount={product.isCustomAmount}
                        inCart={giftItems.some((i) => i.productId === product.id)}
                        onSelect={handleSelectProduct}
                      />
                    ))}
                  </div>
                ) : (
                <div className={cn('grid grid-cols-2 gap-x-5 gap-y-0 sm:grid-cols-3 lg:grid-cols-4', full && 'xl:grid-cols-5 2xl:grid-cols-6')}>
                  {filteredProducts.map((product) => (
                    <div key={product.id} className="border-b border-border/40 py-5">
                      <ProductCard
                        id={product.id}
                        slug={product.slug}
                        name={product.name}
                        description={product.description}
                        primaryImageUrl={product.primaryImageUrl}
                        basePrice={product.basePrice}
                        salePrice={product.salePrice}
                        currencyCode={product.currencyCode}
                        variantCount={product.variantCount}
                        productType={product.productType}
                        isCustomAmount={product.isCustomAmount}
                        onSelect={handleSelectProduct}
                        onAddToCart={handleDirectAdd}
                        addLabel={addLabel ?? (drawer ? 'Add gift' : undefined)}
                      />
                    </div>
                  ))}
                </div>
                )
              )}
            </div>
            {drawer && total > 0 && (
              <div className="shrink-0 border-t border-border px-5 py-2.5">
                <Pagination
                  page={page}
                  pageSize={pageSize}
                  pageSizes={PAGE_SIZES}
                  total={total}
                  onPageChange={setPage}
                  onPageSizeChange={(size) => {
                    setPageSize(size)
                    setPage(1)
                  }}
                />
              </div>
            )}
          </>
        )}

        {view === 'detail' && selectedSlug && (
          <div className="flex min-h-0 flex-1 flex-col">
            <ProductDetail
              key={selectedSlug}
              slug={selectedSlug}
              onBack={handleBack}
              onAddItem={onAddItem}
              country={countryCode ?? undefined}
              addLabel={addLabel}
              stacked={drawer && !full}
            />
          </div>
        )}
        {drawer && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-background px-5 py-3">
            <p className="text-body">
              <span className="text-muted-foreground">
                {cartItemCount === 0 ? 'No gift yet' : `${cartItemCount} gift${cartItemCount !== 1 ? 's' : ''}`}
              </span>
              {cartItemCount > 0 && (
                <span className="ml-2 font-semibold text-foreground">
                  {formatPrice(cartTotal.toString(), cartCurrency)}
                </span>
              )}
            </p>
            <Button variant="brand" onClick={onClose} className="h-10 rounded-full px-5">
              Back to the card
            </Button>
          </div>
        )}
        {showCountryPicker && (
          <CountryPicker
            detectedCountryCode={detectedCountry}
            onConfirm={handleCountryConfirm}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
