import { useEffect, useRef, useState } from 'react'
import { Printer, PenLine, User, AtSign } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import { getContacts, searchUsersByUsername } from '@/lib/contacts.functions'
import type {
  RecipientDetails,
  DeliveryAddress,
} from '@/lib/recipient.types'
import { PhoneWithCountryCode } from '@/components/ui/phone-input'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type ContactResult = {
  id: string
  name: string
  email: string | null
  phoneNumber: string | null
  instagramHandle: string | null
  twitterHandle: string | null
  streetAddress: string | null
  state: string | null
  country: string | null
}

type UserResult = {
  id: string
  username: string | null
  displayName: string | null
  name: string
  image: string | null
  email: string
}

export function RecipientTab({
  recipient,
  onChange,
  onAddressChange,
  allowLookup = true,
}: {
  /** Contact/username lookup needs a session; off for guests. */
  allowLookup?: boolean
  recipient: RecipientDetails
  onChange: (update: Partial<RecipientDetails>) => void
  onAddressChange: (update: Partial<DeliveryAddress>) => void
}) {
  const hasSocialValues = !!(recipient.instagramHandle || recipient.twitterHandle || recipient.facebookProfile)
  const [socialOpen, setSocialOpen] = useState(hasSocialValues)
  const [dontKnowWhatsApp, setDontKnowWhatsApp] = useState(false)
  const [contactResults, setContactResults] = useState<ContactResult[]>([])
  const [userResults, setUserResults] = useState<UserResult[]>([])
  const [searchMode, setSearchMode] = useState<'contact' | 'username'>('contact')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const suggestionsRef = useRef<HTMLDivElement>(null)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (suggestionsRef.current && !suggestionsRef.current.contains(e.target as Node)) {
        setShowSuggestions(false)
      }
    }
    if (showSuggestions) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showSuggestions])

  useEffect(() => {
    return () => {
      if (searchTimeout.current) clearTimeout(searchTimeout.current)
    }
  }, [])

  function handleNameChange(value: string) {
    onChange({ recipientName: value })

    if (searchTimeout.current !== null) clearTimeout(searchTimeout.current)
    if (!allowLookup) return

    const isUsernameSearch = value.startsWith('@')
    const query = isUsernameSearch ? value.slice(1).trim() : value.trim()

    setSearchMode(isUsernameSearch ? 'username' : 'contact')

    const minChars = isUsernameSearch ? 4 : 2
    if (query.length < minChars) {
      setContactResults([])
      setUserResults([])
      setShowSuggestions(false)
      return
    }

    searchTimeout.current = setTimeout(async () => {
      setSearchLoading(true)
      try {
        if (isUsernameSearch) {
          const results = await searchUsersByUsername({ data: { query } })
          setUserResults(results as UserResult[])
          setContactResults([])
          setShowSuggestions(results.length > 0)
        } else {
          const results = await getContacts({ data: { search: query } })
          setContactResults(results as ContactResult[])
          setUserResults([])
          setShowSuggestions(results.length > 0)
        }
      } finally {
        setSearchLoading(false)
      }
    }, 250)
  }

  function selectContact(contact: ContactResult) {
    const hasEmail = !!contact.email
    const hasPhone = !!contact.phoneNumber
    onChange({
      recipientName: contact.name,
      email: contact.email ?? '',
      sendToEmail: hasEmail,
      phoneNumber: contact.phoneNumber ?? '',
      isWhatsApp: hasPhone,
      instagramHandle: contact.instagramHandle ?? '',
      twitterHandle: contact.twitterHandle ?? '',
      saveAsContact: false,
    })
    setDontKnowWhatsApp(!hasPhone)
    if (contact.streetAddress || contact.state || contact.country) {
      onAddressChange({
        address: contact.streetAddress ?? '',
        state: contact.state ?? '',
        country: contact.country ?? '',
      })
    }
    setShowSuggestions(false)
  }

  function selectUser(user: UserResult) {
    onChange({
      recipientName: user.displayName || user.name,
      email: user.email,
      sendToEmail: true,
      recipientUserId: user.id,
      saveAsContact: false,
    })
    setShowSuggestions(false)
  }

  return (
    <div className="mt-5 rounded-2xl border border-border bg-white p-5">
      {/* Section 1: Recipient Name with contact search */}
      <div className="relative" ref={suggestionsRef}>
        <label className="text-sm font-medium text-foreground">
          Who is this nod for? <span className="text-destructive">*</span>
        </label>
        <input
          type="text"
          value={recipient.recipientName}
          onChange={(e) => handleNameChange(e.target.value)}
          onFocus={() => {
            if (contactResults.length > 0 || userResults.length > 0) setShowSuggestions(true)
          }}
          maxLength={255}
          placeholder="Name or @username"
          className={cn(inputClass, 'mt-2')}
          autoComplete="off"
        />

        {showSuggestions && (searchMode === 'username' ? userResults.length > 0 : contactResults.length > 0) && (
          <div className="absolute left-0 right-0 top-full z-10 mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-white shadow-lg">
            {searchMode === 'username'
              ? userResults.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => selectUser(user)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted"
                  >
                    {user.image ? (
                      <img
                        src={user.image}
                        alt=""
                        className="size-7 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/10">
                        <AtSign className="size-3.5 text-brand" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {user.displayName || user.name}
                      </p>
                      {user.username && (
                        <p className="truncate text-xs text-muted-foreground">@{user.username}</p>
                      )}
                    </div>
                  </button>
                ))
              : contactResults.map((contact) => (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => selectContact(contact)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted"
                  >
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted">
                      <User className="size-3.5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{contact.name}</p>
                      {contact.email && (
                        <p className="truncate text-xs text-muted-foreground">{contact.email}</p>
                      )}
                    </div>
                  </button>
                ))}
          </div>
        )}

        {searchLoading && (
          <div className="absolute right-3 top-[38px]">
            <Spinner size="sm" className="text-muted-foreground" />
          </div>
        )}
      </div>

      {/* Section 2: WhatsApp number */}
      <div className="mt-4 border-t border-border pt-4">
        <label className="text-sm font-medium text-foreground">
          WhatsApp number
        </label>
        {!dontKnowWhatsApp && (
          <PhoneWithCountryCode
            value={recipient.phoneNumber}
            onChange={(fullNumber) => onChange({ phoneNumber: fullNumber, isWhatsApp: true })}
            defaultCountryCode="NG"
            placeholder="800 000 0000"
            className="mt-2"
          />
        )}
        <label className="mt-2.5 flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={dontKnowWhatsApp}
            onChange={(e) => {
              setDontKnowWhatsApp(e.target.checked)
              if (e.target.checked) {
                onChange({ phoneNumber: '', isWhatsApp: false })
              }
            }}
            className="size-4 rounded border-border accent-[var(--brand)]"
          />
          <span className="text-sm text-muted-foreground">
            I don&apos;t know their WhatsApp number
          </span>
        </label>
      </div>

      {/* Section 3: Email (toggle) */}
      <div className="mt-4 border-t border-border pt-4">
        <label className="flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={recipient.sendToEmail}
            onChange={(e) => {
              onChange({ sendToEmail: e.target.checked })
              if (!e.target.checked) onChange({ email: '' })
            }}
            className="size-4 rounded border-border accent-[var(--brand)]"
          />
          <span className="text-sm font-medium text-foreground">
            Send to email address
          </span>
        </label>
        <p className="mt-1 pl-[26px] text-xs text-muted-foreground">
          We&apos;ll send the nod to this email
        </p>
        {recipient.sendToEmail && (
          <input
            type="email"
            value={recipient.email}
            onChange={(e) => onChange({ email: e.target.value })}
            maxLength={255}
            placeholder="recipient@email.com"
            className={cn(inputClass, 'mt-2')}
          />
        )}
      </div>

      {/* Section 4: Social media (toggle) */}
      <div className="mt-4 border-t border-border pt-4">
        <ToggleRow
          checked={socialOpen}
          onToggle={() => setSocialOpen((o) => !o)}
          label="Tag them on social media"
        />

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

      {/* Section 5: Physical Copy */}
      <div className="mt-4 border-t border-border pt-4">
        <ToggleRow
          checked={recipient.sendPhysicalCopy}
          onToggle={() =>
            onChange({ sendPhysicalCopy: !recipient.sendPhysicalCopy })
          }
          label="Send a physical copy"
        />

        {recipient.sendPhysicalCopy && (
          <div className="mt-4">
            <p className="text-xs font-medium text-muted-foreground">
              Choose type <span className="text-destructive">*</span>
            </p>
            <div className="mt-2 space-y-2">
              <label
                className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1"
                onClick={() => onChange({ physicalType: 'printed' })}
              >
                <span
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full border-2',
                    recipient.physicalType === 'printed'
                      ? 'border-[var(--brand)]'
                      : 'border-muted-foreground/40',
                  )}
                >
                  {recipient.physicalType === 'printed' && (
                    <span className="size-2 rounded-full bg-[var(--brand)]" />
                  )}
                </span>
                <Printer className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Printed</span>
              </label>
              <label
                className="flex cursor-pointer items-center gap-3 rounded-lg px-1 py-1"
                onClick={() => onChange({ physicalType: 'handwritten' })}
              >
                <span
                  className={cn(
                    'flex size-4 shrink-0 items-center justify-center rounded-full border-2',
                    recipient.physicalType === 'handwritten'
                      ? 'border-[var(--brand)]'
                      : 'border-muted-foreground/40',
                  )}
                >
                  {recipient.physicalType === 'handwritten' && (
                    <span className="size-2 rounded-full bg-[var(--brand)]" />
                  )}
                </span>
                <PenLine className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Handwritten</span>
              </label>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-xs font-medium text-muted-foreground">
                Delivery address <span className="text-destructive">*</span>
              </p>
              <input
                type="text"
                value={recipient.deliveryAddress.address}
                onChange={(e) =>
                  onAddressChange({ address: e.target.value })
                }
                placeholder="Street address"
                className={inputClass}
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={recipient.deliveryAddress.state}
                  onChange={(e) =>
                    onAddressChange({ state: e.target.value })
                  }
                  placeholder="State / Province"
                  className={inputClass}
                />
                <input
                  type="text"
                  value={recipient.deliveryAddress.country}
                  onChange={(e) =>
                    onAddressChange({ country: e.target.value })
                  }
                  placeholder="Country"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 6: Save as contact (always visible) */}
      <div className="mt-4 border-t border-border pt-4">
        <label className="flex cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            checked={recipient.saveAsContact}
            onChange={(e) => onChange({ saveAsContact: e.target.checked })}
            className="size-4 rounded border-border accent-[var(--brand)]"
          />
          <span className="text-sm font-medium text-foreground">
            Save as contact
          </span>
        </label>
        <p className="mt-1 pl-[26px] text-xs text-muted-foreground">
          Save this recipient to your contacts for future nods
        </p>
      </div>
    </div>
  )
}

function ToggleSwitch({
  checked,
  onToggle,
}: {
  checked: boolean
  onToggle: () => void
}) {
  return (
    <div
      onClick={(e) => { e.stopPropagation(); onToggle() }}
      className={cn(
        'relative h-5 w-9 cursor-pointer rounded-full transition-colors',
        checked
          ? 'bg-[var(--brand)]'
          : 'bg-muted-foreground/30',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 h-4 w-4 rounded-full bg-background shadow transition-transform',
          checked ? 'translate-x-4' : 'translate-x-0.5',
        )}
      />
    </div>
  )
}

function ToggleRow({
  checked,
  onToggle,
  label,
}: {
  checked: boolean
  onToggle: () => void
  label: string
}) {
  return (
    <div
      className="flex cursor-pointer items-center gap-2"
      onClick={onToggle}
      role="switch"
      aria-checked={checked}
    >
      <ToggleSwitch checked={checked} onToggle={onToggle} />
      <span className="text-sm font-medium text-foreground">{label}</span>
    </div>
  )
}
