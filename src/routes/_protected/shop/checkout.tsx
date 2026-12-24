import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { ICountry, IState } from 'country-state-city'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  Package,
  ShoppingBag,
  Tag,
  X,
} from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { CreditToggle } from '@/components/checkout/credit-toggle'
import {
  getActiveCart,
  getCartItemCount,
} from '@/lib/cart.functions'
import {
  validateDiscountCode,
  createOrder,
} from '@/lib/order.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Button } from '@/components/ui/button'
import { useDeliveryOptions } from '@/lib/hooks/use-delivery-options'
import { formatPrice } from '@/lib/utils'
import { getProfileUrl } from '@/lib/constants'

type CartData = NonNullable<Awaited<ReturnType<typeof getActiveCart>>>
type CartItem = CartData['items'][number]

type DiscountResult =
  | { valid: false; message: string }
  | {
      valid: true
      discountId: string
      discountType: string
      discountValue: string
      discountAmount: string
      description: string | null
    }

export const Route = createFileRoute('/_protected/shop/checkout')({
  loader: async () => {
    const [cart, cartCount] = await Promise.all([
      getActiveCart(),
      getCartItemCount(),
    ])
    return { cart, cartCount }
  },
  component: CheckoutPage,
})

function CheckoutPage() {
  const { cart, cartCount } = Route.useLoaderData()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()
  const navigate = useNavigate()

  const items = cart?.items ?? []
  const needsDelivery = cart?.needsDelivery ?? true
  const currencyCode = items[0]?.currencyCode ?? 'NGN'
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unitPrice) * item.quantity,
    0,
  )

  const [shippingAddress, setShippingAddress] = useState({
    address: '',
    state: '',
    country: 'NG',
    area: '',
  })

  const [discountInput, setDiscountInput] = useState('')
  const [discountResult, setDiscountResult] = useState<DiscountResult | null>(null)
  const [discountLoading, setDiscountLoading] = useState(false)
  const [appliedCode, setAppliedCode] = useState<string | null>(null)

  const [useStoreCredit, setUseStoreCredit] = useState(false)

  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const profileUrl = getProfileUrl(user)

  const [countries, setCountries] = useState<ICountry[]>([])
  const [states, setStates] = useState<IState[]>([])

  useEffect(() => {
    import('country-state-city').then(({ Country }) => {
      setCountries(Country.getAllCountries())
    })
  }, [])

  useEffect(() => {
    if (!shippingAddress.country) { setStates([]); return }
    import('country-state-city').then(({ State }) => {
      setStates(State.getStatesOfCountry(shippingAddress.country))
    })
  }, [shippingAddress.country])

  const handleCountryChange = (countryCode: string) => {
    setShippingAddress((prev) => ({ ...prev, country: countryCode, state: '', area: '' }))
  }

  const { areas, rates, rate: selectedRate, setRateId, loading: shippingLoading, message: shippingMessage, retry: retryShipping } =
    useDeliveryOptions({ ...shippingAddress, typedState: states.length === 0 })

  const handleApplyDiscount = async () => {
    if (!discountInput.trim()) return
    setDiscountLoading(true)
    try {
      const result = await validateDiscountCode({
        data: { code: discountInput.trim() },
      })
      setDiscountResult(result)
      if (result.valid) {
        setAppliedCode(discountInput.trim().toUpperCase())
      }
    } catch {
      setDiscountResult({ valid: false, message: 'Failed to validate code' })
    } finally {
      setDiscountLoading(false)
    }
  }

  const handleRemoveDiscount = () => {
    setDiscountResult(null)
    setAppliedCode(null)
    setDiscountInput('')
  }

  const shippingCost = needsDelivery && selectedRate ? Number(selectedRate.price) : 0
  const discountAmount =
    discountResult?.valid ? Number(discountResult.discountAmount) : 0
  const totalBeforeCredit = Math.max(0, subtotal + shippingCost - discountAmount)
  const creditApplied =
    useStoreCredit && walletBalance
      ? Math.min(walletBalance, totalBeforeCredit)
      : 0
  const total = Math.max(0, totalBeforeCredit - creditApplied)

  const addressValid =
    shippingAddress.address.trim().length > 0 &&
    shippingAddress.state.trim().length > 0 &&
    shippingAddress.country.trim().length > 0

  const canPlaceOrder = items.length > 0 && addressValid && (!needsDelivery || !!selectedRate)

  const handlePlaceOrder = async () => {
    if (!canPlaceOrder) return
    setPlacing(true)
    setError(null)

    try {
      const result = await createOrder({
        data: {
          shippingRateId: selectedRate?.id ?? null,
          shippingAddress: addressValid
            ? { ...shippingAddress, area: areas.length > 0 ? shippingAddress.area : undefined }
            : null,
          discountCode: appliedCode,
          useStoreCredit,
        },
      })

      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl
        return
      }

      navigate({
        to: '/shop/order/$orderId',
        params: { orderId: result.orderId },
      })
    } catch {
      setError('Something went wrong processing your order. Please try again.')
    } finally {
      setPlacing(false)
    }
  }

  if (items.length === 0) {
    return (
      <AppShell
        activePage="shop"
        profileUrl={profileUrl}
        userName={user.name}
        userImage={user.image}
        cartItemCount={0}
        walletBalance={walletBalance}
        workspaces={workspaces}
        wishlistEnabled={wishlistEnabled}
        pageTitle="Checkout"
      >
        <div className="flex flex-1 flex-col items-center justify-center">
          <ShoppingBag className="size-12 text-muted-foreground/30" />
          <p className="mt-4 text-body font-medium text-muted-foreground">
            Your cart is empty
          </p>
          <Link to="/shop" className="mt-4">
            <Button variant="brand">Browse Shop</Button>
          </Link>
        </div>
      </AppShell>
    )
  }

  return (
    <AppShell
      activePage="shop"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Checkout"
    >
      <div className="relative flex flex-1 flex-col">
        <div className="flex-1 px-4 pb-32 pt-5 md:px-8 md:pt-7">
          {/* Header */}
          <div className="flex items-center gap-3">
            <Link
              to="/shop/cart"
              className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-4" />
            </Link>
            <div>
              <h1 className="text-title text-foreground">
                Checkout
              </h1>
              <p className="mt-0.5 text-body text-muted-foreground">
                Review your order and complete purchase
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-5">
            {/* Left column — forms */}
            <div className="space-y-6 lg:col-span-3">
              {/* Shipping address */}
              <section className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                  <MapPin className="size-4" />
                  Shipping Address
                </div>

                <div className="mt-4 space-y-3">
                  <div>
                    <label className="mb-1 block text-caption font-medium text-muted-foreground">
                      Country
                    </label>
                    <select aria-label="Country"
                      value={shippingAddress.country}
                      onChange={(e) => handleCountryChange(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                    >
                      <option value="">Select country</option>
                      {countries.map((c) => (
                        <option key={c.isoCode} value={c.isoCode}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-caption font-medium text-muted-foreground">
                      State / Region
                    </label>
                    {states.length > 0 ? (
                      <select aria-label="State"
                        value={shippingAddress.state}
                        onChange={(e) =>
                          setShippingAddress((p) => ({ ...p, state: e.target.value, area: '' }))
                        }
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      >
                        <option value="">Select state</option>
                        {states.map((s) => (
                          <option key={s.isoCode} value={s.name}>{s.name}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={shippingAddress.state}
                        onChange={(e) =>
                          setShippingAddress((p) => ({ ...p, state: e.target.value, area: '' }))
                        }
                        placeholder="Enter state or region"
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      />
                    )}
                  </div>
                  {areas.length > 0 && (
                    <div>
                      <label htmlFor="shop-area" className="mb-1 block text-caption font-medium text-muted-foreground">
                        Area in {shippingAddress.state}
                      </label>
                      <select
                        id="shop-area"
                        value={shippingAddress.area}
                        onChange={(e) => setShippingAddress((p) => ({ ...p, area: e.target.value }))}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      >
                        <option value="">Select area</option>
                        {areas.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-caption font-medium text-muted-foreground">
                      Address
                    </label>
                    <input
                      type="text"
                      value={shippingAddress.address}
                      onChange={(e) =>
                        setShippingAddress((p) => ({ ...p, address: e.target.value }))
                      }
                      placeholder="123 Main Street, Apt 4, Lagos 100001"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                    />
                  </div>
                </div>

                {/* Shipping rates */}
                {shippingLoading && (
                  <div className="mt-4 flex items-center gap-2 text-caption text-muted-foreground">
                    <Spinner size="sm" />
                    Calculating shipping...
                  </div>
                )}
                {shippingMessage && (
                  <p className="mt-4 text-caption text-warning-strong">
                    {shippingMessage}
                    {retryShipping && <>{' '}<button type="button" onClick={retryShipping} className="font-semibold underline underline-offset-2">Try again</button></>}
                  </p>
                )}
                {rates.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="text-caption font-medium text-muted-foreground">
                      Shipping options
                    </p>
                    {rates.map((rate) => (
                      <label
                        key={rate.id}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-colors ${
                          selectedRate?.id === rate.id
                            ? 'border-brand bg-brand/5'
                            : 'border-border hover:border-brand/40'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="shipping-rate"
                            checked={selectedRate?.id === rate.id}
                            onChange={() => setRateId(rate.id)}
                            className="accent-brand"
                          />
                          <div>
                            <p className="text-body font-medium text-foreground">
                              {rate.name}
                            </p>
                            {rate.estimatedDaysMin != null && (
                              <p className="text-caption text-muted-foreground">
                                {rate.estimatedDaysMin}
                                {rate.estimatedDaysMax && rate.estimatedDaysMax !== rate.estimatedDaysMin
                                  ? `–${rate.estimatedDaysMax}`
                                  : ''}{' '}
                                business days
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-body font-semibold text-foreground">
                          {formatPrice(rate.price, rate.currencyCode)}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </section>

              {/* Discount code */}
              <section className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                  <Tag className="size-4" />
                  Discount Code
                </div>

                {appliedCode ? (
                  <div className="mt-3 flex items-center justify-between rounded-lg border border-success/30 bg-success-soft px-3 py-2">
                    <div className="flex items-center gap-2">
                      <Check className="size-4 text-success-strong" />
                      <span className="text-body font-medium text-success-strong">
                        {appliedCode}
                      </span>
                      {discountResult?.valid && (
                        <span className="text-caption text-success-strong">
                          (-{formatPrice(discountResult.discountAmount, currencyCode)})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveDiscount}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={discountInput}
                      onChange={(e) => {
                        setDiscountInput(e.target.value)
                        if (discountResult && !discountResult.valid) {
                          setDiscountResult(null)
                        }
                      }}
                      placeholder="Enter code"
                      className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-body uppercase text-foreground placeholder:normal-case placeholder:text-muted-foreground/50 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleApplyDiscount()
                      }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleApplyDiscount}
                      disabled={discountLoading || !discountInput.trim()}
                      className="h-auto px-4"
                    >
                      {discountLoading ? (
                        <Spinner size="sm" />
                      ) : (
                        'Apply'
                      )}
                    </Button>
                  </div>
                )}
                {discountResult && !discountResult.valid && (
                  <p className="mt-2 text-caption text-destructive">
                    {discountResult.message}
                  </p>
                )}
              </section>

              {walletBalance != null && walletBalance > 0 && (
                <CreditToggle
                  walletBalance={walletBalance}
                  orderTotal={totalBeforeCredit}
                  currencyCode={currencyCode}
                  enabled={useStoreCredit}
                  onToggle={setUseStoreCredit}
                />
              )}
            </div>

            {/* Right column — order summary */}
            <div className="lg:col-span-2">
              <div className="sticky top-7 rounded-xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 text-body font-semibold text-foreground">
                  <Package className="size-4" />
                  Order Summary
                </div>

                <div className="mt-4 space-y-3">
                  {items.map((item) => (
                    <OrderSummaryItem key={item.id} item={item} />
                  ))}
                </div>

                <div className="mt-4 space-y-2 border-t border-border pt-4 text-body">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatPrice(subtotal, currencyCode)}</span>
                  </div>
                  {shippingCost > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Shipping</span>
                      <span>{formatPrice(shippingCost, currencyCode)}</span>
                    </div>
                  )}
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-success-strong">
                      <span>Discount</span>
                      <span>-{formatPrice(discountAmount, currencyCode)}</span>
                    </div>
                  )}
                  {creditApplied > 0 && (
                    <div className="flex justify-between text-success-strong">
                      <span>Store Credit</span>
                      <span>-{formatPrice(creditApplied, currencyCode)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-border pt-2 text-body-lg font-semibold text-foreground">
                    <span>Total</span>
                    <span>{formatPrice(total, currencyCode)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky footer */}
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
                <p className="text-body font-medium text-foreground">
                  {formatPrice(total, currencyCode)}
                </p>
                <p className="text-micro text-muted-foreground">
                  {cartCount} item{cartCount !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {error && (
                <span className="text-caption text-destructive">{error}</span>
              )}
              <Button
                variant="brand"
                onClick={handlePlaceOrder}
                disabled={!canPlaceOrder || placing}
                className="gap-2"
              >
                {placing ? (
                  <>
                    <Spinner size="sm" />
                    Placing order...
                  </>
                ) : (
                  <>
                    Place Order
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  )
}

function OrderSummaryItem({ item }: { item: CartItem }) {
  const lineTotal = Number(item.unitPrice) * item.quantity

  return (
    <div className="flex gap-3">
      <div className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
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
            <ShoppingBag className="size-4 text-muted-foreground/30" />
          </div>
        )}
      </div>
      <div className="flex flex-1 justify-between">
        <div>
          <p className="text-body font-medium text-foreground">
            {item.productName}
          </p>
          {item.variantName && (
            <p className="text-caption text-muted-foreground">{item.variantName}</p>
          )}
          <p className="text-caption text-muted-foreground">Qty: {item.quantity}</p>
        </div>
        <p className="text-body font-semibold text-foreground">
          {formatPrice(lineTotal, item.currencyCode)}
        </p>
      </div>
    </div>
  )
}
