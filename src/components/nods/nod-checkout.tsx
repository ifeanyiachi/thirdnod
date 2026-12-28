import { useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, Gift, Mail, ShoppingBag, Truck } from 'lucide-react'
import { Button } from '@/components/ui/app-button'
import { fieldClass } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatBusinessDays, formatPrice } from '@/lib/utils'
import { useDeliveryOptions } from '@/lib/hooks/use-delivery-options'
import { getUnknownAddressPrice } from '@/lib/nod-order.functions'
import { createOrder } from '@/lib/order.functions'
import { UNKNOWN_ADDRESS_CURRENCY } from '@/lib/unknown-address'
import type { ICountry, IState } from 'country-state-city'
import type { GiftItem } from '@/lib/gift-cart.types'
import type { DeliveryAddress, RecipientDetails } from '@/lib/recipient.types'

/** The printed or handwritten copy being paid for, at its price before delivery. */
export type CheckoutCopy = { label: string; price: number }

const labelClass = 'mb-1.5 block text-body font-medium text-foreground'

/** One page: where it goes, what it costs, and Pay. Delivery has no price until a state is chosen. */
export function NodCheckout({
  nodId,
  giftItems,
  physicalCopy,
  needsDelivery,
  recipient,
  initialAddress,
  initialAddressUnknown = false,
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
  /** That try was for a gift whose address the sender didn't know. */
  initialAddressUnknown?: boolean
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
  // Null until loaded, or when the admin hasn't set a price for it.
  const [unknownPrice, setUnknownPrice] = useState<number | null>(null)
  const [wantsUnknown, setWantsUnknown] = useState(initialAddressUnknown)
  const [error, setError] = useState<string | null>(null)

  // A copy of the nod is posted with the gifts, so that order always has an address.
  const canBeUnknown = needsDelivery && !physicalCopy && giftItems.every((item) => item.currencyCode === UNKNOWN_ADDRESS_CURRENCY)
  useEffect(() => {
    if (canBeUnknown) getUnknownAddressPrice().then(setUnknownPrice).catch(() => {})
  }, [canBeUnknown])
  const addressUnknown = canBeUnknown && unknownPrice !== null && wantsUnknown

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

  const { areas, rates, rate: chosenRate, setRateId, loading, message, retry } = useDeliveryOptions({
    country,
    state: region,
    area,
    typedState: states?.length === 0,
    enabled: needsDelivery && !addressUnknown,
  })
  const rate = addressUnknown ? null : chosenRate
  const deliveryPrice = addressUnknown ? unknownPrice : rate ? Number(rate.price) : null
  const areaMissing = areas.length > 0 && !areas.includes(area)
  const subtotal = giftItems.reduce((sum, item) => sum + Number(item.unitPrice) * item.quantity, physicalCopy?.price ?? 0)
  const total = subtotal + (deliveryPrice ?? 0)
  const currencyCode = giftItems[0]?.currencyCode ?? 'NGN'
  const canPay = !needsDelivery || addressUnknown || (!!rate && address.trim() !== '')
  const what = giftItems.length === 0 ? 'copy' : giftItems.length > 1 ? 'gifts' : 'gift'
  const subtotalLabel = giftItems.length > 0 && physicalCopy ? 'Gifts and copy' : what[0]!.toUpperCase() + what.slice(1)
  const hint = addressUnknown
    ? null
    : !regionReady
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
          addressUnknown,
          shippingRateId: rate?.id ?? null,
          shippingAddress: needsDelivery && !addressUnknown ? { address: address.trim(), state: region.trim(), country, ...(areas.length > 0 ? { area } : {}) } : null,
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

              {canBeUnknown && unknownPrice !== null && (
                <label
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-lg border px-3.5 py-3 transition-colors',
                    addressUnknown ? 'border-brand bg-brand/5' : 'border-border bg-card hover:border-brand/40',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={wantsUnknown}
                    onChange={(e) => setWantsUnknown(e.target.checked)}
                    aria-describedby="address-unknown-help"
                    className="mt-0.5 size-4 shrink-0 accent-brand"
                  />
                  <span className="min-w-0">
                    <span className="block text-body font-semibold text-foreground">I don’t know their address</span>
                    <span id="address-unknown-help" className="block text-caption text-muted-foreground">
                      They’ll add it when they claim the {what}. Delivery is {formatPrice(unknownPrice, UNKNOWN_ADDRESS_CURRENCY)}, anywhere in Nigeria.
                    </span>
                  </span>
                </label>
              )}

              {addressUnknown ? (
                <p className="flex items-start gap-2.5 rounded-lg bg-muted px-3.5 py-3 text-body text-ink-soft">
                  <Gift className="mt-0.5 size-4 shrink-0" />
                  After you pay, you’ll get a link and a password to send them.
                </p>
              ) : (
              <>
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
                    className={fieldClass}
                  >
                    {!country && <option value="">Select country</option>}
                    {countries.map((c) => <option key={c.isoCode} value={c.isoCode}>{c.name}</option>)}
                  </select>
                </div>
                <div className="min-w-0">
                  <label htmlFor="checkout-state" className={labelClass}>State</label>
                  {states?.length !== 0 ? (
                    <select id="checkout-state" disabled={!states} value={states ? region : ''} onChange={(e) => { setRegion(e.target.value); setArea('') }} className={fieldClass}>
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
                      className={fieldClass}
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
                      className={fieldClass}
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
                    className={fieldClass}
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
                            {formatBusinessDays(r.estimatedDaysMin, r.estimatedDaysMax)}
                          </span>
                        )}
                      </span>
                      <span className="text-body font-semibold text-foreground">{formatPrice(r.price, r.currencyCode)}</span>
                    </label>
                  ))}
                </fieldset>
              )}
              </>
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
                {deliveryPrice !== null && (
                  <>
                    <p className="flex justify-between text-muted-foreground">
                      <span>{subtotalLabel}</span><span>{formatPrice(subtotal, currencyCode)}</span>
                    </p>
                    <p className="flex justify-between text-muted-foreground">
                      <span>Delivery</span><span>{formatPrice(deliveryPrice, currencyCode)}</span>
                    </p>
                  </>
                )}
                <p className="flex justify-between text-title-sm text-foreground">
                  <span>{deliveryPrice !== null || !needsDelivery ? 'Total' : subtotalLabel}</span>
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
                className="w-full"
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
