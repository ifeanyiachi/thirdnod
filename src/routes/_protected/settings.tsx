import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useRef, useState, useEffect, useCallback } from 'react'
import {
  Camera,
  Check,
  Trash2,
  X,
} from 'lucide-react'

import {
  getSettingsData,
  updateProfile,
  checkUsernameAvailability,
  uploadProfileImage,
  updatePrivacySetting,
  updateNotificationPreference,
  deleteAccount,
} from '@/lib/settings.functions'
import { getMyBankDetails, upsertBankDetails } from '@/lib/bank-details.functions'
import { signOut } from '@/lib/auth-client'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { getCartItemCount } from '@/lib/cart.functions'
import { AppShell } from '@/components/layout/app-shell'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Avatar } from '@/components/ui/avatar'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { getProfileUrl } from '@/lib/constants'
import { PhoneWithCountryCode } from '@/components/ui/phone-input'
import { Textarea } from '@/components/ui/textarea'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type SettingsTab = 'profile' | 'privacy' | 'notifications' | 'account'

export const Route = createFileRoute('/_protected/settings')({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: (
      ['profile', 'privacy', 'notifications', 'account'].includes(
        search.tab as string,
      )
        ? search.tab
        : 'profile'
    ) as SettingsTab,
  }),
  loader: async () => {
    const [data, cartItemCount, bankDetails] = await Promise.all([
      getSettingsData(),
      getCartItemCount(),
      getMyBankDetails().catch(() => null),
    ])
    return { ...data, cartItemCount, bankDetails }
  },
  component: SettingsPage,
})

function SettingsPage() {
  const { cartItemCount, bankDetails: initialBankDetails, ...data } = Route.useLoaderData()
  const { tab } = Route.useSearch()
  const { user, workspaces, walletBalance, wishlistEnabled } = Route.useRouteContext()
  const navigate = useNavigate()

  const profileUrl = getProfileUrl(user)

  function handleTabChange(value: string | number | null) {
    if (typeof value === 'string') {
      navigate({
        to: '/settings',
        search: { tab: value as SettingsTab },
      })
    }
  }

  return (
    <AppShell
      activePage="nods"
      profileUrl={profileUrl}
      userName={user.name}
      userImage={user.image}
      cartItemCount={cartItemCount}
      walletBalance={walletBalance}
      workspaces={workspaces}
      wishlistEnabled={wishlistEnabled}
      pageTitle="Settings"
    >
      <div className="px-4 pb-8 pt-5 md:px-8 md:pt-7">
        <Tabs
          value={tab}
          onValueChange={handleTabChange}
          className="mt-6"
        >
          <div className="overflow-x-auto">
            <TabsList variant="line">
              <TabsTrigger value="profile">Profile</TabsTrigger>
              <TabsTrigger value="privacy">Privacy</TabsTrigger>
              <TabsTrigger value="notifications">Notifications</TabsTrigger>
              <TabsTrigger value="account">Account</TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="profile" className="mt-6">
            <ProfileTab data={data} initialBankDetails={initialBankDetails} />
          </TabsContent>
          <TabsContent value="privacy" className="mt-6">
            <PrivacyTab data={data} />
          </TabsContent>
          <TabsContent value="notifications" className="mt-6">
            <NotificationsTab data={data} />
          </TabsContent>
          <TabsContent value="account" className="mt-6">
            <AccountTab data={data} />
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  )
}

type SettingsData = Awaited<ReturnType<typeof getSettingsData>>

/* ─── Profile Tab ──────────────────────────────────────────────────────────── */

type BankDetailsData = Awaited<ReturnType<typeof getMyBankDetails>>

function ProfileTab({ data, initialBankDetails }: { data: SettingsData; initialBankDetails: BankDetailsData | null }) {
  const [displayName, setDisplayName] = useState(data.profile.displayName ?? '')
  const [username, setUsername] = useState(data.profile.username ?? '')
  const [bio, setBio] = useState(data.profile.bio ?? '')
  const [whatsapp, setWhatsapp] = useState(data.profile.whatsappNumber ?? '')
  const [avatarUrl, setAvatarUrl] = useState(data.profile.image)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const addr = data.profile.shippingAddress as { street: string; state: string; country: string } | null
  const [street, setStreet] = useState(addr?.street ?? '')
  const [addrState, setAddrState] = useState(addr?.state ?? '')
  const [addrCountry, setAddrCountry] = useState(addr?.country ?? '')
  const [savingAddress, setSavingAddress] = useState(false)
  const [savedAddress, setSavedAddress] = useState(false)
  const [addressError, setAddressError] = useState('')

  const [bankName, setBankName] = useState(initialBankDetails?.bankName ?? '')
  const [accountNumber, setAccountNumber] = useState(initialBankDetails?.accountNumber ?? '')
  const [accountName, setAccountName] = useState(initialBankDetails?.accountName ?? '')
  const [savingBank, setSavingBank] = useState(false)
  const [savedBank, setSavedBank] = useState(false)
  const [bankError, setBankError] = useState('')

  const originalDisplayName = data.profile.displayName ?? ''
  const originalUsername = data.profile.username ?? ''
  const originalBio = data.profile.bio ?? ''
  const originalWhatsapp = data.profile.whatsappNumber ?? ''
  const hasChanges =
    displayName !== originalDisplayName ||
    username !== originalUsername ||
    bio !== originalBio ||
    whatsapp !== originalWhatsapp

  const usernameTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => {
      if (usernameTimer.current) clearTimeout(usernameTimer.current)
    }
  }, [])

  const checkUsername = useCallback(
    (value: string) => {
      if (usernameTimer.current) clearTimeout(usernameTimer.current)
      if (!value || value === originalUsername) {
        setUsernameStatus('idle')
        return
      }
      setUsernameStatus('checking')
      usernameTimer.current = setTimeout(async () => {
        try {
          const result = await checkUsernameAvailability({
            data: { username: value },
          })
          setUsernameStatus(result.available ? 'available' : 'taken')
        } catch {
          setUsernameStatus('idle')
        }
      }, 500)
    },
    [originalUsername],
  )

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingAvatar(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadProfileImage({ data: formData })
      setAvatarUrl(result.publicUrl)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to upload photo')
    } finally {
      setUploadingAvatar(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSave() {
    setSaving(true)
    try {
      await updateProfile({
        data: {
          displayName: displayName.trim(),
          username: username.trim(),
          bio: bio.trim(),
          whatsappNumber: whatsapp,
        },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save profile')
    } finally {
      setSaving(false)
    }
  }

  const hasAddressChanges =
    street !== (addr?.street ?? '') ||
    addrState !== (addr?.state ?? '') ||
    addrCountry !== (addr?.country ?? '')

  async function handleSaveAddress() {
    if (!street.trim() || !addrState.trim() || !addrCountry.trim()) return
    setSavingAddress(true)
    setAddressError('')
    try {
      await updateProfile({
        data: {
          shippingAddress: {
            street: street.trim(),
            state: addrState.trim(),
            country: addrCountry.trim(),
          },
        },
      })
      setSavedAddress(true)
      setTimeout(() => setSavedAddress(false), 2000)
    } catch (err) {
      setAddressError(err instanceof Error ? err.message : 'Failed to save address')
    } finally {
      setSavingAddress(false)
    }
  }

  const hasBankChanges =
    bankName !== (initialBankDetails?.bankName ?? '') ||
    accountNumber !== (initialBankDetails?.accountNumber ?? '') ||
    accountName !== (initialBankDetails?.accountName ?? '')

  async function handleSaveBank() {
    if (!bankName.trim() || !accountNumber.trim() || !accountName.trim()) return
    setSavingBank(true)
    setBankError('')
    try {
      await upsertBankDetails({
        data: {
          bankName: bankName.trim(),
          accountNumber: accountNumber.trim(),
          accountName: accountName.trim(),
        },
      })
      setSavedBank(true)
      setTimeout(() => setSavedBank(false), 2000)
    } catch (err) {
      setBankError(err instanceof Error ? err.message : 'Failed to save bank details')
    } finally {
      setSavingBank(false)
    }
  }

  const countryName =
    COUNTRY_OPTIONS.find((c) => c.code === data.profile.countryCode)?.name ??
    data.profile.countryCode

  return (
    <div className="max-w-lg space-y-8">
      <div className="flex items-center gap-5">
        <div className="relative">
          <Avatar src={avatarUrl} name={displayName || undefined} size="xl" ring className="ring-2" />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar}
            aria-label="Change profile photo"
            className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-foreground text-background transition-colors hover:bg-foreground/80"
          >
            {uploadingAvatar ? (
              <Spinner size="sm" />
            ) : (
              <Camera className="size-3.5" />
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleAvatarUpload}
          />
        </div>
        <div>
          <p className="text-body font-medium text-foreground">Profile photo</p>
          <p className="text-caption text-muted-foreground">
            JPG, PNG or WebP. Max 5MB.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="displayName" className="text-body font-medium text-foreground">Display name</label>
          <input
            id="displayName"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={100}
            placeholder="How you want to be known"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="username" className="text-body font-medium text-foreground">Username</label>
          <div className="relative">
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => {
                const val = e.target.value.toLowerCase()
                setUsername(val)
                checkUsername(val)
              }}
              maxLength={50}
              placeholder="yourname"
              className={cn(
                inputClass,
                usernameStatus === 'taken' && 'border-destructive focus:border-destructive focus:ring-destructive/20',
                usernameStatus === 'available' && 'border-success focus:border-success focus:ring-success/20',
              )}
            />
            {usernameStatus === 'checking' && (
              <Spinner size="sm" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            )}
            {usernameStatus === 'available' && (
              <Check className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-success-strong" />
            )}
            {usernameStatus === 'taken' && (
              <X className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-destructive-strong" />
            )}
          </div>
          {usernameStatus === 'taken' && (
            <p className="text-caption text-destructive-strong">Username is already taken</p>
          )}
          {username && usernameStatus !== 'taken' && (
            <p className="text-caption text-muted-foreground">
              {window.location.origin}/u/{username}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="bio" className="text-body font-medium text-foreground">Bio</label>
          <Textarea
            id="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            placeholder="A short bio about yourself"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-body font-medium text-foreground">Email</label>
          <input type="email" value={data.profile.email} disabled className={cn(inputClass, 'opacity-60')} />
        </div>

        {data.profile.countryCode && (
          <div className="space-y-1.5">
            <label className="text-body font-medium text-foreground">Country</label>
            <p className="text-body text-muted-foreground">
              {countryFlag(data.profile.countryCode)} {countryName}
            </p>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-body font-medium text-foreground">WhatsApp number</label>
          <PhoneWithCountryCode
            value={whatsapp}
            onChange={setWhatsapp}
            defaultCountryCode={data.profile.countryCode ?? 'NG'}
            placeholder="800 000 0000"
          />
          <p className="text-caption text-muted-foreground">
            Your WhatsApp number for receiving nod notifications
          </p>
        </div>
      </div>

      {saveError && (
        <p className="text-caption text-destructive">{saveError}</p>
      )}
      <Button
        variant="brand"
        disabled={!hasChanges || saving || usernameStatus === 'taken'}
        onClick={handleSave}
        className="gap-2"
      >
        {saving ? (
          <Spinner size="sm" />
        ) : saved ? (
          <Check className="size-4" />
        ) : null}
        {saved ? 'Saved' : 'Save changes'}
      </Button>

      <hr className="border-border" />

      <div className="space-y-4">
        <div>
          <h3 className="text-body font-semibold text-foreground">Address</h3>
          <p className="text-caption text-muted-foreground">Used for wishlist shipping and deliveries.</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="addr-street" className="text-body font-medium text-foreground">Address</label>
          <input id="addr-street" type="text" value={street} onChange={(e) => setStreet(e.target.value)} maxLength={500} placeholder="123 Main Street" className={inputClass} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="addr-state" className="text-body font-medium text-foreground">State</label>
            <input id="addr-state" type="text" value={addrState} onChange={(e) => setAddrState(e.target.value)} maxLength={100} placeholder="Lagos" className={inputClass} />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="addr-country" className="text-body font-medium text-foreground">Country</label>
            <input id="addr-country" type="text" value={addrCountry} onChange={(e) => setAddrCountry(e.target.value)} maxLength={100} placeholder="Nigeria" className={inputClass} />
          </div>
        </div>

        {addressError && <p className="text-caption text-destructive">{addressError}</p>}
        <Button
          variant="brand"
          disabled={!hasAddressChanges || !street.trim() || !addrState.trim() || !addrCountry.trim() || savingAddress}
          onClick={handleSaveAddress}
          className="gap-2"
        >
          {savingAddress ? <Spinner size="sm" /> : savedAddress ? <Check className="size-4" /> : null}
          {savedAddress ? 'Saved' : 'Save address'}
        </Button>
      </div>

      <hr className="border-border" />

      <div className="space-y-4">
        <div>
          <h3 className="text-body font-semibold text-foreground">Bank details</h3>
          <p className="text-caption text-muted-foreground">Used for custom wishlist items. Senders will see these to transfer directly.</p>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="settings-bank-name" className="text-body font-medium text-foreground">Bank name</label>
          <input id="settings-bank-name" type="text" value={bankName} onChange={(e) => setBankName(e.target.value)} maxLength={255} placeholder="e.g. GTBank" className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="settings-acct-number" className="text-body font-medium text-foreground">Account number</label>
          <input id="settings-acct-number" type="text" inputMode="numeric" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))} maxLength={20} placeholder="0123456789" className={inputClass} />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="settings-acct-name" className="text-body font-medium text-foreground">Account name</label>
          <input id="settings-acct-name" type="text" value={accountName} onChange={(e) => setAccountName(e.target.value)} maxLength={255} placeholder="John Doe" className={inputClass} />
        </div>

        {bankError && <p className="text-caption text-destructive">{bankError}</p>}
        <Button
          variant="brand"
          disabled={!hasBankChanges || !bankName.trim() || !accountNumber.trim() || !accountName.trim() || savingBank}
          onClick={handleSaveBank}
          className="gap-2"
        >
          {savingBank ? <Spinner size="sm" /> : savedBank ? <Check className="size-4" /> : null}
          {savedBank ? 'Saved' : 'Save bank details'}
        </Button>
      </div>
    </div>
  )
}

/* ─── Privacy Tab ──────────────────────────────────────────────────────────── */

const PRIVACY_TOGGLES: {
  field: 'profileVisibility' | 'receivedNodsVisibility' | 'sentNodsVisibility' | 'winsVisibility' | 'sendMeNodEnabled' | 'wishlistEnabled'
  label: string
  description: string
  isBoolean?: boolean
}[] = [
  {
    field: 'profileVisibility',
    label: 'Public profile',
    description: 'Make your profile visible at your public URL',
  },
  {
    field: 'receivedNodsVisibility',
    label: 'Received nods wall',
    description: 'Show nods you\'ve received on your public profile',
  },
  {
    field: 'sentNodsVisibility',
    label: 'Sent nods wall',
    description: 'Show nods you\'ve sent on your public profile',
  },
  {
    field: 'winsVisibility',
    label: 'Wins feed',
    description: 'Show your wins on your public profile',
  },
  {
    field: 'sendMeNodEnabled',
    label: '"Send me a nod" button',
    description: 'Allow others to send you a nod from your profile',
    isBoolean: true,
  },
  {
    field: 'wishlistEnabled',
    label: 'Wishlist',
    description: 'Show your wishlist on your public profile',
    isBoolean: true,
  },
]

function PrivacyTab({ data }: { data: SettingsData }) {
  const [privacy, setPrivacy] = useState(data.privacy)

  async function handleToggle(
    field: (typeof PRIVACY_TOGGLES)[number]['field'],
    isBoolean?: boolean,
  ) {
    const currentValue = privacy[field]
    const newValue = isBoolean
      ? !currentValue
      : currentValue === 'public'
        ? 'private'
        : 'public'

    setPrivacy((prev) => ({ ...prev, [field]: newValue }))

    try {
      await updatePrivacySetting({
        data: { field, value: newValue as string | boolean },
      })
    } catch {
      setPrivacy((prev) => ({ ...prev, [field]: currentValue }))
    }
  }

  return (
    <div className="max-w-lg space-y-1">
      {PRIVACY_TOGGLES.map((toggle) => {
        const isOn = toggle.isBoolean
          ? privacy[toggle.field] === true
          : privacy[toggle.field] === 'public'

        return (
          <div
            key={toggle.field}
            className="flex items-center justify-between rounded-lg px-1 py-3"
          >
            <div className="mr-4">
              <p className="text-body font-medium text-foreground">
                {toggle.label}
              </p>
              <p className="text-caption text-muted-foreground">
                {toggle.description}
              </p>
            </div>
            <Toggle
              checked={isOn}
              onChange={() => handleToggle(toggle.field, toggle.isBoolean)}
            />
          </div>
        )
      })}
    </div>
  )
}

/* ─── Notifications Tab ────────────────────────────────────────────────────── */

const NOTIFICATION_EVENT_LABELS: Record<
  string,
  { label: string; description: string }
> = {
  nod_received: {
    label: 'Nod received',
    description: 'When someone sends you a nod',
  },
  reaction: {
    label: 'Reactions',
    description: 'When someone reacts to your nod',
  },
  response: {
    label: 'Responses',
    description: 'When someone responds to your nod',
  },
  group_invite: {
    label: 'Group invite',
    description: "When you're invited to sign a group card",
  },
  group_published: {
    label: 'Group published',
    description: 'When a group card you signed is sent',
  },
  schedule_sent: {
    label: 'Scheduled send',
    description: 'When your scheduled nod is sent',
  },
  delivery_update: {
    label: 'Delivery update',
    description: 'Updates on physical nod delivery',
  },
  gift_delivered: {
    label: 'Gift delivered',
    description: 'When a gift is delivered',
  },
  win_reaction: {
    label: 'Win reaction',
    description: 'When someone reacts to your win',
  },
  recognition_received: {
    label: 'Recognition received',
    description: 'When someone recognizes you on the feed',
  },
  points_received: {
    label: 'Points received',
    description: 'When you receive points from a recognition',
  },
  points_voted: {
    label: 'Boost received',
    description: 'When someone boosts your recognition',
  },
  nomination_feedback_shared: {
    label: 'Nomination feedback',
    description: 'When an admin shares nomination feedback with you',
  },
}

function NotificationsTab({ data }: { data: SettingsData }) {
  const [notifications, setNotifications] = useState(data.notifications)

  async function handleToggle(
    eventType: string,
    channel: 'inApp' | 'email',
  ) {
    const idx = notifications.findIndex((n) => n.eventType === eventType)
    if (idx === -1) return

    const current = notifications[idx]
    const key = channel === 'inApp' ? 'inAppEnabled' : 'emailEnabled'
    const newValue = !current[key]

    setNotifications((prev) => {
      const next = [...prev]
      next[idx] = { ...current, [key]: newValue }
      return next
    })

    try {
      await updateNotificationPreference({
        data: { eventType, channel, enabled: newValue },
      })
    } catch {
      setNotifications((prev) => {
        const next = [...prev]
        next[idx] = current
        return next
      })
    }
  }

  return (
    <div className="max-w-2xl">
      <div className="mb-3 flex items-center gap-4 px-1">
        <div className="flex-1" />
        <span className="w-16 text-center text-caption font-medium text-muted-foreground">
          In-app
        </span>
        <span className="w-16 text-center text-caption font-medium text-muted-foreground">
          Email
        </span>
      </div>
      <div className="space-y-1">
        {notifications.map((notif) => {
          const meta = NOTIFICATION_EVENT_LABELS[notif.eventType]
          if (!meta) return null
          return (
            <div
              key={notif.eventType}
              className="flex items-center gap-4 rounded-lg px-1 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-body font-medium text-foreground">
                  {meta.label}
                </p>
                <p className="text-caption text-muted-foreground">
                  {meta.description}
                </p>
              </div>
              <div className="flex w-16 justify-center">
                <Toggle
                  checked={notif.inAppEnabled ?? true}
                  onChange={() => handleToggle(notif.eventType, 'inApp')}
                />
              </div>
              <div className="flex w-16 justify-center">
                <Toggle
                  checked={notif.emailEnabled ?? true}
                  onChange={() => handleToggle(notif.eventType, 'email')}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ─── Account Tab ──────────────────────────────────────────────────────────── */

function AccountTab({ data }: { data: SettingsData }) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteInput, setDeleteInput] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')

  async function handleDelete() {
    setDeleting(true)
    setDeleteError('')
    try {
      await deleteAccount({ data: { confirmation: 'DELETE' } })
      await signOut()
      window.location.href = '/login'
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete account')
      setDeleting(false)
    }
  }

  return (
    <div className="max-w-lg space-y-8">
      {data.connectedAccounts.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-body font-semibold text-foreground">
            Connected accounts
          </h3>
          <div className="space-y-2">
            {data.connectedAccounts.map((account) => (
              <div
                key={account.providerId}
                className="flex items-center gap-3 rounded-lg border border-border px-4 py-3"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                  {account.providerId === 'google' ? (
                    <GoogleIcon />
                  ) : (
                    <span className="text-caption font-medium capitalize">
                      {account.providerId[0]}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-body font-medium capitalize text-foreground">
                    {account.providerId}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {account.accountId}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-lg border border-destructive/30 p-4">
        <h3 className="text-body font-semibold text-destructive-strong">
          Danger zone
        </h3>
        <p className="text-caption leading-relaxed text-muted-foreground">
          Deleting your account is permanent. Your sent nods will remain
          visible but will be attributed to &ldquo;A Thirdnod User&rdquo;.
        </p>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => setShowDeleteConfirm(true)}
        >
          <Trash2 className="size-3.5" />
          Delete account
        </Button>
      </div>

      <Dialog
        open={showDeleteConfirm}
        onOpenChange={(v) => {
          if (!v) {
            setShowDeleteConfirm(false)
            setDeleteInput('')
          }
        }}
      >
        <DialogContent className="max-w-sm rounded-xl bg-background">
          <DialogHeader>
            <DialogTitle className="text-body-lg">
              Delete your account?
            </DialogTitle>
            <DialogDescription>
              This action cannot be undone. Type{' '}
              <span className="font-mono font-semibold text-foreground">
                DELETE
              </span>{' '}
              to confirm.
            </DialogDescription>
          </DialogHeader>
          <input
            type="text"
            value={deleteInput}
            onChange={(e) => setDeleteInput(e.target.value)}
            placeholder="Type DELETE"
            className={cn(inputClass, 'mt-4')}
            autoFocus
          />
          <DialogFooter>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setShowDeleteConfirm(false)
                setDeleteInput('')
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={deleteInput !== 'DELETE' || deleting}
              onClick={handleDelete}
            >
              {deleting ? (
                <Spinner size="sm" />
              ) : (
                <Trash2 className="size-3.5" />
              )}
              Delete forever
            </Button>
          </DialogFooter>
          {deleteError && (
            <p className="text-caption text-destructive">{deleteError}</p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

/* ─── Shared Components ────────────────────────────────────────────────────── */

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean
  onChange: () => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors',
        checked ? 'bg-foreground' : 'bg-muted-foreground/30',
      )}
      style={checked ? { backgroundColor: 'var(--brand)' } : undefined}
    >
      <span
        className={cn(
          'pointer-events-none block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-[3px]',
        )}
      />
    </button>
  )
}

function GoogleIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  )
}

function countryFlag(code: string): string {
  return String.fromCodePoint(
    ...code
      .toUpperCase()
      .split('')
      .map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  )
}
