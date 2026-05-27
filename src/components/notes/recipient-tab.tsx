import { useState } from 'react'
import { ChevronDown, Printer, PenLine } from 'lucide-react'
import { cn } from '@/lib/utils'
import type {
  RecipientDetails,
  DeliveryAddress,
  PhysicalDeliveryType,
} from '@/lib/recipient.types'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export function RecipientTab({
  recipient,
  onChange,
  onAddressChange,
}: {
  recipient: RecipientDetails
  onChange: (update: Partial<RecipientDetails>) => void
  onAddressChange: (update: Partial<DeliveryAddress>) => void
}) {
  const [socialOpen, setSocialOpen] = useState(false)

  return (
    <div className="mt-5 rounded-2xl border border-border bg-white p-5">
      {/* Section 1: Recipient Name */}
      <div>
        <label className="text-sm font-medium text-foreground">
          Who is this note for? <span className="text-destructive">*</span>
        </label>
        <input
          type="text"
          value={recipient.recipientName}
          onChange={(e) => onChange({ recipientName: e.target.value })}
          maxLength={255}
          placeholder="e.g. Sarah, Mom, My Team Lead"
          className={cn(inputClass, 'mt-2')}
        />
      </div>

      {/* Section 2: Email */}
      <div className="mt-4 border-t border-border pt-4">
        <label className="text-sm font-medium text-foreground">
          Email address
        </label>
        <p className="mt-0.5 text-xs text-muted-foreground">
          We&apos;ll send the note to this email
        </p>
        <input
          type="email"
          value={recipient.email}
          onChange={(e) => onChange({ email: e.target.value })}
          maxLength={255}
          placeholder="recipient@email.com"
          className={cn(inputClass, 'mt-2')}
        />
      </div>

      {/* Section 3: Social Handles (collapsible) */}
      <div className="mt-4 border-t border-border pt-4">
        <button
          type="button"
          onClick={() => setSocialOpen((o) => !o)}
          className="flex w-full items-center justify-between"
        >
          <span className="text-sm font-medium text-foreground">
            Social media handles
          </span>
          <ChevronDown
            className={cn(
              'size-4 text-muted-foreground transition-transform',
              socialOpen && 'rotate-180',
            )}
          />
        </button>

        {socialOpen && (
          <div className="mt-3 space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Instagram
              </label>
              <div className="mt-1.5 flex">
                <span className="flex items-center rounded-l-lg border border-r-0 border-border bg-muted/50 px-2.5 text-sm text-muted-foreground">
                  @
                </span>
                <input
                  type="text"
                  value={recipient.instagramHandle}
                  onChange={(e) =>
                    onChange({ instagramHandle: e.target.value })
                  }
                  maxLength={100}
                  placeholder="username"
                  className="w-full rounded-r-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Twitter / X
              </label>
              <div className="mt-1.5 flex">
                <span className="flex items-center rounded-l-lg border border-r-0 border-border bg-muted/50 px-2.5 text-sm text-muted-foreground">
                  @
                </span>
                <input
                  type="text"
                  value={recipient.twitterHandle}
                  onChange={(e) =>
                    onChange({ twitterHandle: e.target.value })
                  }
                  maxLength={100}
                  placeholder="username"
                  className="w-full rounded-r-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Facebook
              </label>
              <input
                type="text"
                value={recipient.facebookProfile}
                onChange={(e) =>
                  onChange({ facebookProfile: e.target.value })
                }
                maxLength={255}
                placeholder="facebook.com/profile"
                className={cn(inputClass, 'mt-1.5')}
              />
            </div>
          </div>
        )}
      </div>

      {/* Section 4: Physical Copy */}
      <div className="mt-4 border-t border-border pt-4">
        <label className="flex cursor-pointer items-center gap-2">
          <div
            onClick={() =>
              onChange({ sendPhysicalCopy: !recipient.sendPhysicalCopy })
            }
            className={cn(
              'relative h-5 w-9 rounded-full transition-colors',
              recipient.sendPhysicalCopy
                ? 'bg-[oklch(0.61_0.17_25)]'
                : 'bg-muted-foreground/30',
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 h-4 w-4 rounded-full bg-background shadow transition-transform',
                recipient.sendPhysicalCopy
                  ? 'translate-x-4'
                  : 'translate-x-0.5',
              )}
            />
          </div>
          <span className="text-sm font-medium text-foreground">
            Send a physical copy
          </span>
        </label>

        {recipient.sendPhysicalCopy && (
          <div className="mt-4 space-y-4">
            {/* Physical type selection */}
            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Choose type <span className="text-destructive">*</span>
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <PhysicalTypeCard
                  type="printed"
                  icon={<Printer className="size-5" />}
                  label="Printed"
                  selected={recipient.physicalType === 'printed'}
                  onSelect={() => onChange({ physicalType: 'printed' })}
                />
                <PhysicalTypeCard
                  type="handwritten"
                  icon={<PenLine className="size-5" />}
                  label="Handwritten"
                  selected={recipient.physicalType === 'handwritten'}
                  onSelect={() => onChange({ physicalType: 'handwritten' })}
                />
              </div>
            </div>

            {/* Phone number */}
            <div>
              <label className="text-sm font-medium text-foreground">
                Phone number <span className="text-destructive">*</span>
              </label>
              <input
                type="tel"
                value={recipient.phoneNumber}
                onChange={(e) => onChange({ phoneNumber: e.target.value })}
                maxLength={50}
                placeholder="+234 800 000 0000"
                className={cn(inputClass, 'mt-2')}
              />
            </div>

            {/* Delivery address */}
            <div className="space-y-3">
              <label className="text-sm font-medium text-foreground">
                Delivery address <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={recipient.deliveryAddress.streetAddress}
                onChange={(e) =>
                  onAddressChange({ streetAddress: e.target.value })
                }
                placeholder="123 Main Street, Apt 4"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={recipient.deliveryAddress.city}
                  onChange={(e) =>
                    onAddressChange({ city: e.target.value })
                  }
                  placeholder="City"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={recipient.deliveryAddress.state}
                  onChange={(e) =>
                    onAddressChange({ state: e.target.value })
                  }
                  placeholder="State"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={recipient.deliveryAddress.country}
                  onChange={(e) =>
                    onAddressChange({ country: e.target.value })
                  }
                  placeholder="Country"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={recipient.deliveryAddress.postalCode}
                  onChange={(e) =>
                    onAddressChange({ postalCode: e.target.value })
                  }
                  placeholder="Postal code"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function PhysicalTypeCard({
  icon,
  label,
  selected,
  onSelect,
}: {
  type: PhysicalDeliveryType
  icon: React.ReactNode
  label: string
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex flex-col items-center gap-1.5 rounded-lg border-2 p-3 transition-colors',
        selected
          ? 'border-[oklch(0.61_0.17_25)] text-[oklch(0.61_0.17_25)]'
          : 'border-border text-muted-foreground hover:border-foreground/30',
      )}
    >
      {icon}
      <span className="text-xs font-medium">{label}</span>
    </button>
  )
}
