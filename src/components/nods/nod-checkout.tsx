import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Mail,
  MapPin,
  Tag,
  Package,
  ShoppingBag,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import {
  calculateShipping,
  validateDiscountCode,
  createOrder,
} from '@/lib/order.functions'
import type { ICountry, IState } from 'country-state-city'
import type { GiftItem } from '@/lib/gift-cart.types'
import type { RecipientDetails } from '@/lib/recipient.types'

type ShippingRate = {
  id: string
  name: string
  price: string
  currencyCode: string
  estimatedDaysMin: number | null
  estimatedDaysMax: number | null
}

type ShippingResult =
  | { available: false; message: string }
  | { available: true; zoneName: string; rates: ShippingRate[] }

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

/** The printed or handwritten copy being paid for, at its price before delivery. */
export type CheckoutCopy = { label: string; price: number }

export function NodCheckout({
  nodId,
  giftItems,
  physicalCopy,
  recipient,
  onBack,
  onOrderPlaced,
  onCheckoutUpdate,
}: {
  nodId: string
  giftItems: GiftItem[]
  physicalCopy: CheckoutCopy | null
  recipient: RecipientDetails
  onBack: () => void
  onOrderPlaced: (checkoutUrl?: string) => void
  onCheckoutUpdate: (totals: { shippingCost: number; discountAmount: number }) => void
}) {
  const subtotal = giftItems.reduce(
    (sum, item) => sum + Number(item.unitPrice) * item.quantity,
    physicalCopy?.price ?? 0,
  )

  // A physical copy already has a full address: offer it instead of the form.
  const physicalAddress =
    recipient.sendPhysicalCopy &&
    recipient.deliveryAddress.address.trim() &&
    recipient.deliveryAddress.state.trim() &&
    recipient.deliveryAddress.country.trim()
      ? recipient.deliveryAddress
      : null
  const [sameAsPhysical, setSameAsPhysical] = useState(!!physicalAddress)

  // A physical-copy country is free text: leave it unset (so the order can't be
  // placed) until the country list loads and resolves it to an ISO code.
  const initCountry = physicalAddress ? '' : recipient.deliveryAddress.country || 'NG'
  const [shippingAddress, setShippingAddress] = useState({
    address: recipient.deliveryAddress.address || '',
    state: recipient.deliveryAddress.state || '',
    country: initCountry,
  })
  const [shippingResult, setShippingResult] = useState<ShippingResult | null>(null)
  const [selectedRateId, setSelectedRateId] = useState<string | null>(null)
  const [shippingLoading, setShippingLoading] = useState(false)

  const [discountInput, setDiscountInput] = useState('')
  const [discountResult, setDiscountResult] = useState<DiscountResult | null>(null)
  const [discountLoading, setDiscountLoading] = useState(false)
  const [appliedCode, setAppliedCode] = useState<string | null>(null)

  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [countries, setCountries] = useState<ICountry[]>([])
  const [states, setStates] = useState<IState[]>([])

  useEffect(() => {
    import('country-state-city').then(({ Country }) => {
      const all = Country.getAllCountries()
      setCountries(all)
      if (!physicalAddress) return
      // The physical copy's country is typed freely; shipping needs its ISO code.
      const typed = physicalAddress.country.trim().toLowerCase()
      const match = all.find((c) => c.name.toLowerCase() === typed || c.isoCode.toLowerCase() === typed)
      if (!match) {
        setSameAsPhysical(false)
        return
      }
      setShippingAddress({ address: physicalAddress.address, state: physicalAddress.state, country: match.isoCode })
      setSelectedRateId(null)
      fetchShipping(match.isoCode)
    })
  }, [])

  useEffect(() => {
    if (!shippingAddress.country) { setStates([]); return }
    import('country-state-city').then(({ State }) => {
      setStates(State.getStatesOfCountry(shippingAddress.country))
    })
  }, [shippingAddress.country])

  const fetchShipping = async (countryCode: string) => {
    if (!countryCode) return
    setShippingLoading(true)
    try {
      const result = await calculateShipping({ data: { countryCode } })
      setShippingResult(result)
      if (result.available && result.rates.length === 1) {
        setSelectedRateId(result.rates[0]!.id)
      }
    } catch {
      setShippingResult({ available: false, message: 'Failed to calculate shipping' })
    } finally {
      setShippingLoading(false)
    }
  }

  useEffect(() => {
    // With a physical-copy address, shipping is fetched once its country resolves.
    if (!physicalAddress) fetchShipping(initCountry)
  }, [])

  const handleCountryChange = (countryCode: string) => {
    setShippingAddress((prev) => ({ ...prev, country: countryCode, state: '' }))
    setSelectedRateId(null)
    setShippingResult(null)
    fetchShipping(countryCode)
  }

  const handleApplyDiscount = async () => {
    if (!discountInput.trim()) return
    setDiscountLoading(true)
    try {
      const result = await validateDiscountCode({
        data: { code: discountInput.trim(), nodId },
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

  const selectedRate =
    shippingResult?.available
      ? shippingResult.rates.find((r) => r.id === selectedRateId) ?? null
      : null
  const shippingCost = selectedRate ? Number(selectedRate.price) : 0
  const discountAmount =
    discountResult?.valid ? Number(discountResult.discountAmount) : 0
  const total = Math.max(0, subtotal + shippingCost - discountAmount)

  useEffect(() => {
    onCheckoutUpdate({ shippingCost, discountAmount })
  }, [shippingCost, discountAmount, onCheckoutUpdate])

  const addressValid =
    shippingAddress.address.trim().length > 0 &&
    shippingAddress.state.trim().length > 0 &&
    shippingAddress.country.trim().length > 0

  // The server refuses to post a copy without a delivery rate.
  const canPlaceOrder = addressValid && (!physicalCopy || !!selectedRate)

  const handlePlaceOrder = async () => {
    if (!canPlaceOrder) return
    setPlacing(true)
    setError(null)

    try {
      const result = await createOrder({
        data: {
          nodId,
          shippingRateId: selectedRateId,
          shippingAddress: addressValid ? shippingAddress : null,
          discountCode: appliedCode,
        },
      })

      onOrderPlaced(result.checkoutUrl ?? undefined)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place order')
    } finally {
      setPlacing(false)
    }
  }

  const inputCls = 'w-full rounded-lg border border-border bg-background px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand'
  const currencyCode = giftItems[0]?.currencyCode ?? 'NGN'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div>
          <h2 className="text-title-sm font-semibold text-foreground">Checkout</h2>
          <p className="text-caption text-muted-foreground">
            Your nod is sent once this is paid
          </p>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto pb-4">
        {/* Shipping address */}
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-body font-semibold text-foreground">
            <MapPin className="size-4" />
            Shipping Address
          </div>
          {sameAsPhysical && physicalAddress ? (
            <div className="mt-3 flex items-start justify-between gap-3 text-body">
              <div className="min-w-0">
                <p className="font-medium text-foreground">Same address as the physical copy</p>
                <p className="mt-0.5 truncate text-muted-foreground">
                  {physicalAddress.address}, {physicalAddress.state}, {physicalAddress.country}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSameAsPhysical(false)}
                className="shrink-0 text-body font-medium text-brand-strong hover:underline"
              >
                Change
              </button>
            </div>
          ) : (
          <div className="mt-3 space-y-3">
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">Country</label>
              <select aria-label="Country"
                value={shippingAddress.country}
                onChange={(e) => handleCountryChange(e.target.value)}
                className={inputCls}
              >
                <option value="">Select country</option>
                {countries.map((c) => (
                  <option key={c.isoCode} value={c.isoCode}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">State / Region</label>
              {states.length > 0 ? (
                <select aria-label="State"
                  value={shippingAddress.state}
                  onChange={(e) => setShippingAddress((p) => ({ ...p, state: e.target.value }))}
                  className={inputCls}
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
                  onChange={(e) => setShippingAddress((p) => ({ ...p, state: e.target.value }))}
                  placeholder="Enter state or region"
                  className={inputCls}
                />
              )}
            </div>
            <div>
              <label className="mb-1 block text-caption font-medium text-muted-foreground">Address</label>
              <input
                type="text"
                value={shippingAddress.address}
                onChange={(e) => setShippingAddress((p) => ({ ...p, address: e.target.value }))}
                placeholder="123 Main Street, Apt 4, Lagos 100001"
                className={inputCls}
              />
            </div>
          </div>
          )}

          {shippingLoading && (
            <div className="mt-3 flex items-center gap-2 text-caption text-muted-foreground">
              <Spinner size="sm" />
              Calculating shipping...
            </div>
          )}
          {shippingResult && !shippingResult.available && (
            <p className="mt-3 text-caption text-warning-strong">{shippingResult.message}</p>
          )}
          {shippingResult?.available && shippingResult.rates.length > 0 && (
            <div className="mt-3 space-y-2">
              <p className="text-caption font-medium text-muted-foreground">Shipping options</p>
              {shippingResult.rates.map((rate) => (
                <label
                  key={rate.id}
                  className={cn(
                    'flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-colors',
                    selectedRateId === rate.id
                      ? 'border-brand bg-brand/5'
                      : 'border-border hover:border-brand/40',
                  )}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="shipping-rate"
                      checked={selectedRateId === rate.id}
                      onChange={() => setSelectedRateId(rate.id)}
                      className="accent-brand"
                    />
                    <div>
                      <p className="text-body font-medium text-foreground">{rate.name}</p>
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

        {/* Discount code: for gifts only */}
        {giftItems.length > 0 && <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-body font-semibold text-foreground">
            <Tag className="size-4" />
            Discount Code
          </div>
          {appliedCode ? (
            <div className="mt-3 flex items-center justify-between rounded-lg border border-success/30 bg-success-soft px-3 py-2">
              <div className="flex items-center gap-2">
                <Check className="size-4 text-success-strong" />
                <span className="text-body font-medium text-success-strong">{appliedCode}</span>
                {discountResult?.valid && (
                  <span className="text-caption text-success-strong">
                    (-{formatPrice(discountResult.discountAmount, currencyCode)})
                  </span>
                )}
              </div>
              <button type="button" onClick={handleRemoveDiscount} className="text-muted-foreground hover:text-foreground">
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
                  if (discountResult && !discountResult.valid) setDiscountResult(null)
                }}
                placeholder="Enter code"
                className="flex-1 rounded-lg border border-border bg-background px-3 py-2 text-body uppercase text-foreground placeholder:normal-case placeholder:text-muted-foreground/50 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                onKeyDown={(e) => { if (e.key === 'Enter') handleApplyDiscount() }}
              />
              <Button variant="outline" size="sm" onClick={handleApplyDiscount} disabled={discountLoading || !discountInput.trim()} className="h-auto px-4">
                {discountLoading ? <Spinner size="sm" /> : 'Apply'}
              </Button>
            </div>
          )}
          {discountResult && !discountResult.valid && (
            <p className="mt-2 text-caption text-destructive">{discountResult.message}</p>
          )}
        </section>}

        {error && (
          <p className="text-caption text-destructive">{error}</p>
        )}

        {physicalCopy && addressValid && !selectedRate && shippingResult?.available && (
          <p className="text-caption text-muted-foreground">Choose a shipping option to continue</p>
        )}
        <Button
          variant="brand"
          className="w-full gap-2 rounded-full"
          onClick={handlePlaceOrder}
          disabled={!canPlaceOrder || placing}
        >
          {placing ? (
            <><Spinner size="sm" />Placing order...</>
          ) : (
            <>
              Checkout {formatPrice(total, currencyCode)}
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

export function CheckoutSummary({
  giftItems,
  physicalCopy,
  shippingCost,
  discountAmount,
}: {
  giftItems: GiftItem[]
  physicalCopy: CheckoutCopy | null
  shippingCost: number
  discountAmount: number
}) {
  const currencyCode = giftItems[0]?.currencyCode ?? 'NGN'
  const subtotal = giftItems.reduce(
    (sum, item) => sum + Number(item.unitPrice) * item.quantity,
    physicalCopy?.price ?? 0,
  )
  const total = Math.max(0, subtotal + shippingCost - discountAmount)

  return (
    <div className="flex h-full w-full max-w-md flex-col p-6">
      <div className="flex items-center gap-2 text-body font-semibold text-foreground">
        <Package className="size-4" />
        Order Summary
      </div>

      <div className="mt-5 flex-1 space-y-4 overflow-y-auto">
        {giftItems.map((item) => {
          const lineTotal = Number(item.unitPrice) * item.quantity
          return (
            <div key={item.id} className="flex gap-3">
              <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-muted">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.productName} loading="lazy" decoding="async" className="size-full object-cover" />
                ) : (
                  <div className="flex size-full items-center justify-center">
                    <ShoppingBag className="size-4 text-muted-foreground/30" />
                  </div>
                )}
              </div>
              <div className="flex flex-1 justify-between">
                <div>
                  <p className="text-body font-medium text-foreground">{item.productName}</p>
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
        })}
        {physicalCopy && (
          <div className="flex items-center gap-3">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
              <Mail className="size-5 text-muted-foreground" />
            </div>
            <p className="flex-1 text-body font-medium text-foreground">{physicalCopy.label} copy of your nod</p>
            <p className="text-body font-semibold text-foreground">{formatPrice(String(physicalCopy.price), currencyCode)}</p>
          </div>
        )}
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
        <div className="flex justify-between border-t border-border pt-2 text-body-lg font-semibold text-foreground">
          <span>Total</span>
          <span>{formatPrice(total, currencyCode)}</span>
        </div>
      </div>
    </div>
  )
}
