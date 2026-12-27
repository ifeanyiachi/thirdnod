import { useEffect, useRef, useState } from 'react'
import { User, AtSign } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { getContacts, searchUsersByUsername } from '@/lib/contacts.functions'
import { useEarlyTyping } from '@/lib/hooks/use-early-typing'
import type { RecipientDetails, DeliveryAddress } from '@/lib/recipient.types'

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
}

/**
 * The recipient's name, with contact search (2+ characters) and @username
 * search (4+ characters). Picking a result fills in their details.
 */
export function RecipientNameInput({
  recipient,
  onChange,
  onAddressChange,
  allowLookup = true,
  className,
  placeholder = 'Name or @username',
  'aria-label': ariaLabel,
}: {
  recipient: RecipientDetails
  onChange: (update: Partial<RecipientDetails>) => void
  onAddressChange: (update: Partial<DeliveryAddress>) => void
  /** Contact/username lookup needs a session; off for guests. */
  allowLookup?: boolean
  className?: string
  placeholder?: string
  'aria-label'?: string
}) {
  const [contactResults, setContactResults] = useState<ContactResult[]>([])
  const [userResults, setUserResults] = useState<UserResult[]>([])
  const [searchMode, setSearchMode] = useState<'contact' | 'username'>('contact')
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [searchLoading, setSearchLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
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
    // Someone else's name now: don't send it to the person picked before.
    onChange({ recipientName: value, recipientUserId: undefined })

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

  useEarlyTyping(inputRef, recipient.recipientName, handleNameChange)

  function selectContact(contact: ContactResult) {
    onChange({
      recipientName: contact.name,
      email: contact.email ?? '',
      sendToEmail: !!contact.email,
      phoneNumber: contact.phoneNumber ?? '',
      isWhatsApp: !!contact.phoneNumber,
      recipientUserId: undefined,
    })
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
      // The server emails their account's address, which we don't get to see.
      email: '',
      sendToEmail: false,
      recipientUserId: user.id,
    })
    setShowSuggestions(false)
  }

  const hasResults = searchMode === 'username' ? userResults.length > 0 : contactResults.length > 0

  return (
    <div className="relative min-w-0 flex-1" ref={suggestionsRef}>
      <input
        ref={inputRef}
        type="text"
        value={recipient.recipientName}
        onChange={(e) => handleNameChange(e.target.value)}
        onFocus={() => {
          if (contactResults.length > 0 || userResults.length > 0) setShowSuggestions(true)
        }}
        maxLength={255}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
        autoComplete="off"
      />

      {showSuggestions && hasResults && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-border bg-white shadow-lg">
          {searchMode === 'username'
            ? userResults.map((user) => (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => selectUser(user)}
                  className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-muted"
                >
                  {user.image ? (
                    <img src={user.image} alt="" className="size-7 shrink-0 rounded-full object-cover" />
                  ) : (
                    <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand/10">
                      <AtSign className="size-3.5 text-brand" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-body font-medium text-foreground">
                      {user.displayName || user.name}
                    </p>
                    {user.username && (
                      <p className="truncate text-caption text-muted-foreground">@{user.username}</p>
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
                    <p className="truncate text-body font-medium text-foreground">{contact.name}</p>
                    {contact.email && (
                      <p className="truncate text-caption text-muted-foreground">{contact.email}</p>
                    )}
                  </div>
                </button>
              ))}
        </div>
      )}

      {searchLoading && (
        <div className="absolute right-1 top-1/2 -translate-y-1/2">
          <Spinner size="sm" className="text-muted-foreground" />
        </div>
      )}
    </div>
  )
}
