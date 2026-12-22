import { useEffect, useRef } from 'react'
import { Printer, PenLine } from 'lucide-react'
import { cn, formatPrice } from '@/lib/utils'
import { PHYSICAL_COPY_CURRENCY, PHYSICAL_COPY_LABELS, type PhysicalCopyPrices } from '@/lib/physical-copy'
import { PhoneWithCountryCode } from '@/components/ui/phone-input'
import type { RecipientDetails, DeliveryAddress, PhysicalDeliveryType } from '@/lib/recipient.types'

const inputClass =
  'h-10 w-full rounded-lg border border-border bg-white px-3 text-body text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-brand/40'

const PHYSICAL_TYPES: { value: PhysicalDeliveryType; icon: typeof Printer }[] = [
  { value: 'printed', icon: Printer },
  { value: 'handwritten', icon: PenLine },
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Empty is fine (email is optional); anything typed must look like an address. */
export function deliveryEmailValid(email: string) {
  return !email.trim() || EMAIL_PATTERN.test(email.trim())
}

/**
 * How the recipient gets the nod: WhatsApp number, optional email, and a
 * physical copy (printed or handwritten) with its address.
 */
export function DeliveryFields({
  recipient,
  copyPrices,
  onChange,
  onAddressChange,
}: {
  recipient: RecipientDetails
  /** A copy without a price isn't offered. */
  copyPrices: PhysicalCopyPrices
  onChange: (update: Partial<RecipientDetails>) => void
  onAddressChange: (update: Partial<DeliveryAddress>) => void
}) {
  const offered = PHYSICAL_TYPES.filter(({ value }) => copyPrices[value] !== null)
  const emailInvalid = !deliveryEmailValid(recipient.email)
  const physicalFieldsRef = useRef<HTMLDivElement>(null)
  const wasPhysicalCopy = useRef(recipient.sendPhysicalCopy)

  useEffect(() => {
    if (recipient.sendPhysicalCopy && !wasPhysicalCopy.current) {
      physicalFieldsRef.current?.scrollIntoView({ block: 'nearest' })
    }
    wasPhysicalCopy.current = recipient.sendPhysicalCopy
  }, [recipient.sendPhysicalCopy])

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="delivery-phone" className="text-body font-medium text-foreground">WhatsApp number</label>
        <PhoneWithCountryCode
          id="delivery-phone"
          value={recipient.phoneNumber}
          onChange={(fullNumber) => onChange({ phoneNumber: fullNumber, isWhatsApp: !!fullNumber })}
          defaultCountryCode="NG"
          placeholder="800 000 0000"
          className="mt-1.5"
        />
      </div>

      <div>
        <label htmlFor="delivery-email" className="text-body font-medium text-foreground">
          Email <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <input
          id="delivery-email"
          type="email"
          value={recipient.email}
          onChange={(e) => onChange({ email: e.target.value, sendToEmail: !!e.target.value.trim() })}
          maxLength={255}
          placeholder="We'll email them the nod"
          aria-invalid={emailInvalid || undefined}
          aria-describedby={emailInvalid ? 'delivery-email-error' : undefined}
          className={cn(inputClass, 'mt-1.5', emailInvalid && 'border-destructive')}
        />
        {emailInvalid && (
          <p id="delivery-email-error" className="mt-1 text-caption text-destructive">Check the email address.</p>
        )}
      </div>

      {offered.length > 0 && <fieldset>
        <legend className="text-body font-medium text-foreground">
          Send a physical copy <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="mt-1.5 space-y-2">
          {offered.map(({ value, icon: Icon }) => {
            const checked = recipient.sendPhysicalCopy && recipient.physicalType === value
            return (
              <label
                key={value}
                className={cn(
                  'flex h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 text-body font-medium text-foreground transition-colors',
                  checked ? 'border-brand bg-brand/5' : 'border-border bg-white hover:border-brand/40',
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) =>
                    onChange({ sendPhysicalCopy: e.target.checked, physicalType: e.target.checked ? value : null })
                  }
                  className="size-4 shrink-0 accent-brand"
                />
                <Icon className="size-4 text-muted-foreground" />
                {PHYSICAL_COPY_LABELS[value]}
                <span className="ml-auto text-body-sm font-semibold tabular-nums">
                  {formatPrice(String(copyPrices[value]), PHYSICAL_COPY_CURRENCY)}
                </span>
              </label>
            )
          })}
        </div>
        <p className="mt-1.5 text-caption text-muted-foreground">One copy per nod. Delivery is added at checkout.</p>

        {recipient.sendPhysicalCopy && (
          <div ref={physicalFieldsRef} className="mt-3 space-y-2">
            <input
              type="text"
              aria-label="Street address"
              value={recipient.deliveryAddress.address}
              onChange={(e) => onAddressChange({ address: e.target.value })}
              placeholder="Street address"
              className={inputClass}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                aria-label="State"
                value={recipient.deliveryAddress.state}
                onChange={(e) => onAddressChange({ state: e.target.value })}
                placeholder="State"
                className={inputClass}
              />
              <input
                type="text"
                aria-label="Country"
                value={recipient.deliveryAddress.country}
                onChange={(e) => onAddressChange({ country: e.target.value })}
                placeholder="Country"
                className={inputClass}
              />
            </div>
          </div>
        )}
      </fieldset>}
    </div>
  )
}
