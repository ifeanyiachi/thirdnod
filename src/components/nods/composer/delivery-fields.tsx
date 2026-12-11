import { useEffect, useRef } from 'react'
import { Printer, PenLine } from 'lucide-react'
import { cn } from '@/lib/utils'
import { PhoneWithCountryCode } from '@/components/ui/phone-input'
import type { RecipientDetails, DeliveryAddress, PhysicalDeliveryType } from '@/lib/recipient.types'

const inputClass =
  'h-10 w-full rounded-lg border border-border bg-white px-3 text-body text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-brand/40'

const PHYSICAL_TYPES: { value: PhysicalDeliveryType; label: string; icon: typeof Printer }[] = [
  { value: 'printed', label: 'Printed', icon: Printer },
  { value: 'handwritten', label: 'Handwritten', icon: PenLine },
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Empty is fine (email is optional); anything typed must look like an address. */
export function deliveryEmailValid(email: string) {
  return !email.trim() || EMAIL_PATTERN.test(email.trim())
}

/**
 * How the recipient gets the nod: WhatsApp number, optional email, and a free
 * physical copy (printed or handwritten) with its address.
 */
export function DeliveryFields({
  recipient,
  onChange,
  onAddressChange,
}: {
  recipient: RecipientDetails
  onChange: (update: Partial<RecipientDetails>) => void
  onAddressChange: (update: Partial<DeliveryAddress>) => void
}) {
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
        <label className="text-body font-medium text-foreground">WhatsApp number</label>
        <PhoneWithCountryCode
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

      <div className="rounded-xl border border-border bg-white p-3">
        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span className="text-body font-medium text-foreground">
            Send a physical copy <span className="ml-1 rounded-full bg-brand/10 px-2 py-0.5 text-micro font-semibold text-brand-strong">Free</span>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={recipient.sendPhysicalCopy}
            onChange={(e) => onChange({ sendPhysicalCopy: e.target.checked })}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={cn(
              'relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40',
              recipient.sendPhysicalCopy ? 'bg-brand' : 'bg-muted-foreground/30',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 size-4 rounded-full bg-white shadow transition-transform',
                recipient.sendPhysicalCopy ? 'translate-x-4' : 'translate-x-0.5',
              )}
            />
          </span>
        </label>

        {recipient.sendPhysicalCopy && (
          <div ref={physicalFieldsRef} className="mt-3 space-y-3">
            <div role="radiogroup" aria-label="Kind of copy" className="flex rounded-full bg-muted p-1">
              {PHYSICAL_TYPES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={recipient.physicalType === value}
                  onClick={() => onChange({ physicalType: value })}
                  className={cn(
                    'flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full text-caption font-medium transition-colors',
                    recipient.physicalType === value
                      ? 'bg-white text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="size-3.5" />
                  {label}
                </button>
              ))}
            </div>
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
      </div>
    </div>
  )
}
