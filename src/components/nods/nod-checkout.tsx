import { useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, Mail, ShoppingBag, Truck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import { useDeliveryOptions } from '@/lib/hooks/use-delivery-options'
import { createOrder } from '@/lib/order.functions'
import type { ICountry, IState } from 'country-state-city'
import type { GiftItem } from '@/lib/gift-cart.types'
import type { DeliveryAddress, RecipientDetails } from '@/lib/recipient.types'

/** The printed or handwritten copy being paid for, at its price before delivery. */
export type CheckoutCopy = { label: string; price: number }

const controlClass =
  'h-11 w-full rounded-lg border border-border bg-card px-3 text-body text-foreground placeholder:text-muted-foreground/60 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand'
const labelClass = 'mb-1.5 block text-body-sm font-medium text-ink-soft'

/** One page: where it goes, what it costs, and Pay. Delivery has no price until a state is chosen. */
export function NodCheckout({
  nodId,
  giftItems,
  physicalCopy,
  needsDelivery,
  recipient,
  initialAddress,
  paymentFailed = false,
  onBack,
  onBeforeOrder,
  onOrderPlaced,
}: {
  nodId: string
  giftItems: GiftItem[]
  physicalCopy: CheckoutCopy | null
  /** False when there is nothing to post, e.g. only store credit. */
  needsDelivery: boolean
  recipient: RecipientDetails
  /** The address from an earlier, unpaid try. */
  initialAddress?: DeliveryAddress | null
  /** Back from a payment that didn't go through. */
  paymentFailed?: boolean
  onBack: () => void
  /** Saves the gifts to the nod's cart, which an earlier unpaid order may have emptied. */
  onBeforeOrder: () => Promise<unknown>
  onOrderPlaced: (order: { orderId: string; checkoutUrl: string | null }) => Promise<void>
}) {
  const typed = recipient.deliveryAddress
  const start = initialAddress ?? typed
  const [address, setAddress] = useState(start.address)
  const [region, setRegion] = useState(start.state)
  const [area, setArea] = useState(start.area ?? '')
  // A physical copy's country is typed freely; it is resolved to an ISO code below.
  const [country, setCountry] = useState(start.country && start.country.length !== 2 ? '' : start.country || 'NG')

  const [countries, setCountries] = useState<ICountry[]>([])
  // Null while the list loads. Some countries have none, so their state is typed.
  const [states, setStates] = useState<IState[] | null>(null)
  const [placing, setPlacing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void import('country-state-city').then(({ Country }) => {
      const all = Country.getAllCountries()
      setCountries(all)
      const name = start.country.trim().toLowerCase()
      setCountry((current) => current || (all.find((c) => c.name.toLowerCase() === name)?.isoCode ?? 'NG'))
    })
  }, [])

  useEffect(() => {
    if (!country) return
    let current = true
    setStates(null)
    void import('country-state-city').then(({ State }) => {
      if (!current) return
      const list = State.getStatesOfCountry(country)
      setStates(list)
      // "lagos" or "Lagos State", typed for a physical copy, is the list's "Lagos".
      setRegion((value) => {
        const key = value.trim().toLowerCase().replace(/\s+state$/, '')
        return list.length > 0 ? list.find((s) => s.name.toLowerCase() === key)?.name ?? '' : value
      })
    })
    return () => { current = false }
  }, [country])

  const regionReady = country !== '' && region.trim() !== ''

  const { areas, rates, rate, setRateId, loading, message, retry } = useDeliveryOptions({
    country,
    state: region,
    area,
    typedState: states?.length === 0,
    enabled: needsDelivery,
  })
  const areaMissing = areas.length > 0 && !areas.includes(area)
  const subtotal = giftItems.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, physicalCopy?.price ?? 0)
  const total = subtotal + Number(rate?.price ?? 0)
  const currencyCode = giftItems[0]?.currencyCode ?? 'NGN'
  const canPay = !needsDelivery || (!!rate && address.trim() !== '')
  const what = giftItems.length === 0 ? 'copy' : giftItems.length > 1 ? 'gifts' : 'gift'
  const subtotalLabel = giftItems.length > 0 && physicalCopy ? 'Gifts and copy' : what[0]!.toUpperCase() + what.slice(1)
  const hint = !regionReady
    ? 'Choose a state and add the address to continue'
    : areaMissing
      ? 'Choose an area and add the address to continue'
    : !rate
      ? null
      : 'Add the address to continue'

  const handlePay = async () => {
    if (!canPay || placing) return
    setPlacing(true)
    setError(null)
    try {
      await onBeforeOrder()
      const order = await createOrder({
        data: {
          nodId,
          shippingRateId: rate?.id ?? null,
          shippingAddress: needsDelivery ? { address: address.trim(), state: region.trim(), country, ...(areas.length > 0 ? { area } : {}) } : null,
        },
      })
      await onOrderPlaced(order)
    } catch (err) {
      setError(err instanceof Error ? err.message : "We couldn't start the payment. Please try again.")
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {paymentFailed && (
        <div role="alert" className="flex shrink-0 gap-3 border-b border-warning/30 bg-warning-soft px-4 py-3 text-body text-foreground md:px-6">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning-strong" />
          <p>
            <strong className="font-semibold">Your payment didn’t go through.</strong>{' '}
            Your nod is saved and hasn’t been sent. You can try again.
          </p>
        </div>
      )}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to the card"
          className="flex size-11 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
        >
          <ArrowLeft className="size-4" />
        </button>
        <h1 className="text-body-lg font-semibold text-foreground md:text-title">Checkout</h1>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div
          className={cn(
            'mx-auto grid max-w-[560px] items-start gap-6 px-4 py-5 md:py-10 lg:gap-16 lg:py-14',
            needsDelivery ? 'lg:max-w-[1104px] lg:grid-cols-[minmax(0,560px)_400px]' : 'lg:max-w-[480px]',
          )}
        >
          {needsDelivery && (
            <section className="space-y-5">
              <div>
                <h2 className="text-title-sm text-foreground md:text-title-lg">Where should the {what} go?</h2>
                <p className="mt-0.5 text-body text-muted-foreground">
                  For {recipient.recipientName.trim()}, delivered with your nod.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label htmlFor="checkout-country" className={labelClass}>Country</label>
                  <select
                    id="checkout-country"
                    value={country}
                    onChange={(e) => {
                      setCountry(e.target.value)
                      setRegion('')
                    }}
                    className={controlClass}
                  >
                    {!country && <option value="">Select country</option>}
                    {countries.map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}
                  </select>
                </div>
                <div className="min-w-0">
                  <label htmlFor="checkout-state" className={labelClass}>State</label>
                  {states?.length !== 0 ? (
                    <select id="checkout-state" disabled={!states} value={states ? region : ''} onChange={(e) => { setRegion(e.target.value); setArea('') }} className={controlClass}>
                      <option value="">Select state</option>
                      {states?.map((s) => <option key={s.isoCode} value={s.name}>{s.name}</option>)}
                    </select>
                  ) : (
                    <input
                      id="checkout-state"
                      type="text"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      placeholder="State or region"
                      className={controlClass}
                    />
                  )}
                </div>
                {areas.length > 0 && (
                  <div className="col-span-2">
                    <label htmlFor="checkout-area" className={labelClass}>Area in {region}</label>
                    <select
                      id="checkout-area"
                      value={areaMissing ? '' : area}
                      onChange={(e) => setArea(e.target.value)}
                      className={controlClass}
                    >
                      <option value="">Select area</option>
                      {areas.map((a) => <option key={a} value={a}>{a}</option>)}
                    </select>
                  </div>
                )}
                <div className="col-span-2">
                  <label htmlFor="checkout-address" className={labelClass}>Address</label>
                  <input
                    id="checkout-address"
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House number, street, area"
                    autoComplete="off"
                    className={controlClass}
                  />
                </div>
              </div>

              <div aria-live="polite">
                {!regionReady || areaMissing ? (
                  <p className="flex items-center gap-2.5 rounded-lg bg-muted px-3.5 py-3 text-body text-ink-soft">
                    <Truck className="size-4 shrink-0" />
                    Choose {regionReady ? 'an area' : 'a state'} to see delivery options.
                  </p>
                ) : loading ? (
                  <p className="flex items-center gap-2.5 px-3.5 py-3 text-body text-muted-foreground">
                    <Spinner size="sm" />
                    Getting delivery options…
                  </p>
                ) : message ? (
                  <p className="text-body text-warning-strong">
                    {message}
                    {retry && <>{' '}<button type="button" onClick={retry} className="font-semibold underline underline-offset-2">Try again</button></>}
                  </p>
                ) : null}
              </div>

              {rates.length > 0 && (
                <fieldset className="space-y-2">
                  <legend className={labelClass}>Delivery to {areas.length > 0 && !area.endsWith(region) ? `${area}, ${region}` : region}</legend>
                  {rates.map((r) => (
                    <label
                      key={r.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors',
                        r.id === rate?.id ? 'border-brand bg-brand/5' : 'border-border bg-card hover:border-brand/40',
                      )}
                    >
                      <input
                        type="radio"
                        name="delivery-rate"
                        checked={r.id === rate?.id}
                        onChange={() => setRateId(r.id)}
                        className="size-4 shrink-0 accent-brand"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-body font-semibold text-foreground">{r.name}</span>
                        {r.estimatedDaysMin != null && (
                          <span className="block text-caption text-muted-foreground">
                            {r.estimatedDaysMin}
                            {r.estimatedDaysMax && r.estimatedDaysMax !== r.estimatedDaysMin ? `–${r.estimatedDaysMax}` : ''} business days
                          </span>
                        )}
                      </span>
                      <span className="text-body font-semibold text-foreground">{formatPrice(r.price, r.currencyCode)}</span>
                    </label>
                  ))}
                </fieldset>
              )}
            </section>
          )}

          <section aria-label="Your order" className="space-y-5 lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-6">
            <div className="space-y-4 rounded-2xl border border-border bg-card p-4 lg:rounded-none lg:border-0 lg:p-0">
              <h2 className="text-body-lg font-semibold text-foreground">Your order</h2>
              <ul className="space-y-3">
                {giftItems.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 text-body">
                    <span className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
                      {item.imageUrl
                        ? <img src={item.imageUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                        : <ShoppingBag className="size-4 text-muted-foreground/40" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-foreground">{item.productName}</span>
                      <span className="block text-caption text-muted-foreground">
                        {item.variantName ? `${item.variantName}, quantity` : 'Quantity'} {item.quantity}
                      </span>
                    </span>
                    <span className="font-semibold text-foreground">
                      {formatPrice(Number(item.unitPrice) * item.quantity, item.currencyCode)}
                    </span>
                  </li>
                ))}
                {physicalCopy && (
                  <li className="flex items-center gap-3 text-body">
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted">
                      <Mail className="size-5 text-muted-foreground" />
                    </span>
                    <span className="min-w-0 flex-1 font-semibold text-foreground">{physicalCopy.label} copy of your nod</span>
                    <span className="font-semibold text-foreground">{formatPrice(physicalCopy.price, currencyCode)}</span>
                  </li>
                )}
              </ul>
              <div className="space-y-2 border-t border-border pt-4 text-body">
                {rate && (
                  <>
                    <p className="flex justify-between text-muted-foreground">
                      <span>{subtotalLabel}</span><span>{formatPrice(subtotal, currencyCode)}</span>
                    </p>
                    <p className="flex justify-between text-muted-foreground">
                      <span>Delivery</span><span>{formatPrice(rate.price, rate.currencyCode)}</span>
                    </p>
                  </>
                )}
                <p className="flex justify-between text-title-sm text-foreground">
                  <span>{rate || !needsDelivery ? 'Total' : subtotalLabel}</span>
                  <span>{formatPrice(total, currencyCode)}</span>
                </p>
              </div>
            </div>

            <div className="space-y-2.5 text-center">
              {error && <p role="alert" className="text-body text-destructive-strong">{error}</p>}
              <Button
                variant="brand"
                onClick={() => void handlePay()}
                disabled={!canPay || placing}
                className="h-11 w-full rounded-full text-body font-semibold"
              >
                {placing
                  ? <><Spinner size="sm" />Starting payment…</>
                  : canPay ? `Pay ${formatPrice(total, currencyCode)}` : 'Continue to payment'}
              </Button>
              {!canPay && hint && <p className="text-caption text-muted-foreground">{hint}</p>}
              <p className="text-caption text-muted-foreground">Your nod is sent once this is paid.</p>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
