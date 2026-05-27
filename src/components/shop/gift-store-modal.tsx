import { useEffect, useState, useCallback } from 'react'
import { X, Search, Package, ShoppingBag, Globe } from 'lucide-react'
import { getShopProducts, getShopCategories } from '@/lib/shop.functions'
import { getUserCountry, saveUserCountry } from '@/lib/country.functions'
import { getCurrencyForCountry, COUNTRY_OPTIONS } from '@/lib/country'
import { ProductCard } from './product-card'
import { ProductDetail } from './product-detail'
import { CountryPicker } from './country-picker'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatPrice } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'

type ShopProduct = Awaited<ReturnType<typeof getShopProducts>>[number]
type ShopCategory = Awaited<ReturnType<typeof getShopCategories>>[number]

export function GiftStoreModal({
  onClose,
  onAddItem,
  giftItems,
}: {
  onClose: () => void
  onAddItem: (item: GiftItem) => void
  giftItems: GiftItem[]
}) {
  const [view, setView] = useState<'grid' | 'detail'>('grid')
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)

  const [products, setProducts] = useState<ShopProduct[]>([])
  const [categories, setCategories] = useState<ShopCategory[]>([])
  const [loading, setLoading] = useState(true)

  const [search, setSearch] = useState('')
  const [activeCategoryId, setActiveCategoryId] = useState<string | null>(null)

  const [countryCode, setCountryCode] = useState<string | null>(null)
  const [showCountryPicker, setShowCountryPicker] = useState(false)
  const [detectedCountry, setDetectedCountry] = useState<string | null>(null)
  const [countryResolved, setCountryResolved] = useState(false)

  const cartItemCount = giftItems.reduce((sum, i) => sum + i.quantity, 0)
  const cartTotal = giftItems.reduce(
    (sum, i) => sum + Number(i.unitPrice) * i.quantity,
    0,
  )
  const cartCurrency =
    giftItems[0]?.currencyCode ?? getCurrencyForCountry(countryCode)

  useEffect(() => {
    getUserCountry().then((res) => {
      if (!res.detected) {
        setCountryCode(res.countryCode)
        setCountryResolved(true)
      } else {
        setDetectedCountry(res.countryCode)
        setShowCountryPicker(true)
      }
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

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showCountryPicker) return
        if (view === 'detail') {
          setView('grid')
          setSelectedSlug(null)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [view, onClose, showCountryPicker])

  const handleSelectProduct = (slug: string) => {
    setSelectedSlug(slug)
    setView('detail')
  }

  const handleBack = () => {
    setView('grid')
    setSelectedSlug(null)
  }

  const countryName =
    COUNTRY_OPTIONS.find((c) => c.code === countryCode)?.name ?? countryCode

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      {view === 'grid' && (
        <>
          <div className="flex shrink-0 items-center gap-3 border-b px-6 py-3">
            <h2 className="text-lg font-bold">Gift Store</h2>
            {countryCode && (
              <button
                type="button"
                onClick={() => {
                  setDetectedCountry(countryCode)
                  setShowCountryPicker(true)
                }}
                className="flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
              >
                <Globe className="size-3" />
                {countryName}
              </button>
            )}
            <div className="flex-1" />
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>

          <div className="flex shrink-0 flex-col gap-3 border-b px-6 py-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search gifts..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>

            {categories.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setActiveCategoryId(null)}
                  className={cn(
                    'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    activeCategoryId === null
                      ? 'border-foreground bg-foreground text-background'
                      : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                  )}
                >
                  All
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategoryId(cat.id)}
                    className={cn(
                      'shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      activeCategoryId === cat.id
                        ? 'border-foreground bg-foreground text-background'
                        : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                    )}
                  >
                    {cat.name}
                    {cat.productCount > 0 && (
                      <span className="ml-1 opacity-60">{cat.productCount}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="flex flex-col gap-2">
                    <Skeleton className="aspect-square rounded-xl" />
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-3 py-20">
                <Package className="size-12 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">
                  {search || activeCategoryId
                    ? 'No gifts match your search'
                    : 'No gifts available yet'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {products.map((product) => (
                  <ProductCard
                    key={product.id}
                    slug={product.slug}
                    name={product.name}
                    primaryImageUrl={product.primaryImageUrl}
                    basePrice={product.basePrice}
                    salePrice={product.salePrice}
                    currencyCode={product.currencyCode}
                    isFeatured={product.isFeatured}
                    variantCount={product.variantCount}
                    onSelect={handleSelectProduct}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {view === 'detail' && selectedSlug && (
        <ProductDetail
          slug={selectedSlug}
          onBack={handleBack}
          onAddItem={onAddItem}
          country={countryCode ?? undefined}
        />
      )}

      {cartItemCount > 0 && (
        <div className="shrink-0 border-t bg-background px-6 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <ShoppingBag className="size-4" />
              <span className="font-medium">
                {cartItemCount} gift{cartItemCount !== 1 ? 's' : ''} selected
              </span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold">
                Total: {formatPrice(cartTotal.toString(), cartCurrency)}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg px-4 py-1.5 text-sm font-medium text-white transition-colors"
                style={{ backgroundColor: 'oklch(0.61 0.17 25)' }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showCountryPicker && (
        <CountryPicker
          detectedCountryCode={detectedCountry}
          onConfirm={handleCountryConfirm}
        />
      )}
    </div>
  )
}
