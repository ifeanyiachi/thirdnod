import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Check,
  Gift,
  Heart,
  Lock,
  MapPin,
  Calendar,
  Send,
  ShoppingBag,
  ArrowLeft,
  Share2,
} from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { getPublicProfile } from '@/lib/profile.functions'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
import { getRecipientBankDetails, initializeWishlistPurchase } from '@/lib/wishlist.functions'
import { formatPrice } from '@/lib/utils'
import { cn } from '@/lib/utils'
import { FALLBACK_BG_COLOR } from '@/lib/constants'

export const Route = createFileRoute('/u/$username')({
  loader: async ({ params }) => {
    const [profileData, defaults] = await Promise.all([
      getPublicProfile({ data: params.username }),
      getDesignDefaults(),
    ])
    return { profileData, defaults }
  },
  head: ({ loaderData, params }) => {
    const data = loaderData?.profileData
    const name = data?.profile?.displayName ?? params.username
    const title = `${name} — Thirdnod`
    const bio =
      data && !data.private && 'bio' in data.profile
        ? data.profile.bio
        : null
    const description = bio
      ? bio.slice(0, 160)
      : `${name}'s profile on Thirdnod`

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'profile' },
        ...(data?.profile?.image
          ? [{ property: 'og:image', content: data.profile.image }]
          : []),
        { name: 'twitter:card', content: 'summary' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
    }
  },
  component: ProfilePage,
})

type ProfileData = NonNullable<Awaited<ReturnType<typeof getPublicProfile>>>

function ProfilePage() {
  const { profileData: data, defaults } = Route.useLoaderData()

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <h1 className="font-heading text-2xl font-normal text-foreground">
          Profile not found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This user doesn't exist or may have been removed.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-full bg-foreground px-6 py-2 text-sm font-medium text-background hover:opacity-90"
        >
          Go home
        </Link>
      </div>
    )
  }

  if (data.private) {
    return <PrivateProfile data={data} />
  }

  return <PublicProfile data={data} defaults={defaults} />
}

/* ─── Private Profile ───────────────────────────────────────────────────── */

function PrivateProfile({ data }: { data: ProfileData }) {
  return (
    <div className="min-h-screen bg-muted/30">
      <ProfileHeader />
      <div className="mx-auto max-w-3xl px-6 py-8">
        <CoverHero data={data} />
        <div className="mt-12 flex flex-col items-center text-center">
          <div className="flex size-12 items-center justify-center rounded-full bg-muted">
            <Lock className="size-5 text-muted-foreground" />
          </div>
          <h2 className="mt-4 font-heading text-lg font-normal text-foreground">
            This profile is private
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {data.profile.displayName} has chosen to keep their profile private.
          </p>
        </div>
      </div>
    </div>
  )
}

/* ─── Public Profile ────────────────────────────────────────────────────── */

type ProfileTab = 'sent' | 'received' | 'wishlists'

function PublicProfile({ data, defaults }: { data: ProfileData; defaults: ResolvedDefaults }) {
  const hasSent = data.sentNods && data.sentNods.length > 0
  const hasReceived = data.receivedNods && data.receivedNods.length > 0
  const hasWishlist = data.wishlist && data.wishlist.items.length > 0

  const defaultTab: ProfileTab =
    hasSent ? 'sent' : hasReceived ? 'received' : hasWishlist ? 'wishlists' : 'sent'

  const showTabs =
    data.sentNods !== null || data.receivedNods !== null || hasWishlist

  return (
    <div className="min-h-screen bg-muted/30">
      <ProfileHeader />
      <div className="mx-auto max-w-3xl px-6 py-8">
        <CoverHero data={data} />

        {showTabs && (
          <Tabs defaultValue={defaultTab} className="mt-6">
            <TabsList variant="line">
              {data.sentNods !== null && (
                <TabsTrigger value="sent" className="data-active:bg-transparent data-active:shadow-none">
                  Sent ({data.sentNods.length})
                </TabsTrigger>
              )}
              {data.receivedNods !== null && (
                <TabsTrigger value="received" className="data-active:bg-transparent data-active:shadow-none">
                  Received ({data.receivedNods.length})
                </TabsTrigger>
              )}
              {hasWishlist && (
                <TabsTrigger value="wishlists" className="data-active:bg-transparent data-active:shadow-none">
                  Wishlists
                </TabsTrigger>
              )}
            </TabsList>

            {data.sentNods !== null && (
              <TabsContent value="sent" className="mt-6">
                {data.sentNods.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {data.sentNods.map((nod) => (
                      <ProfileNodCard
                        key={nod.id}
                        nod={nod}
                        label={nod.recipientName ? `For ${nod.recipientName}` : 'For someone special'}
                        defaults={defaults}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyNods message="No sent nods yet." />
                )}
              </TabsContent>
            )}

            {data.receivedNods !== null && (
              <TabsContent value="received" className="mt-6">
                {data.receivedNods.length > 0 ? (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {data.receivedNods.map((nod) => (
                      <ProfileNodCard
                        key={nod.id}
                        nod={nod}
                        label={`From ${nod.senderName}`}
                        defaults={defaults}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyNods message="No received nods yet." />
                )}
              </TabsContent>
            )}

            {hasWishlist && (
              <TabsContent value="wishlists" className="mt-6">
                <WishlistTab
                  wishlist={data.wishlist!}
                  ownerName={data.profile.displayName ?? 'this user'}
                  isOwner={data.isOwner}
                />
              </TabsContent>
            )}
          </Tabs>
        )}

        {!showTabs && (
          <div className="mt-8">
            <EmptyNods message="No public nods yet." />
          </div>
        )}
      </div>
    </div>
  )
}

/* ─── Profile Header (nav bar) ──────────────────────────────────────────── */

function ProfileHeader() {
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-4">
          <Link
            to="/"
            className="flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-foreground"
          >
            thirdnod
          </Link>
        </div>
        <Link
          to="/signup"
          className="rounded-full px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90"
          style={{ backgroundColor: 'var(--brand)' }}
        >
          Get started
        </Link>
      </div>
    </header>
  )
}

/* ─── Cover Hero ──────────────────────────────────────────────────────────── */

const COUNTRY_FLAGS: Record<string, string> = {
  NG: '\u{1F1F3}\u{1F1EC}',
  US: '\u{1F1FA}\u{1F1F8}',
  GB: '\u{1F1EC}\u{1F1E7}',
  CA: '\u{1F1E8}\u{1F1E6}',
  GH: '\u{1F1EC}\u{1F1ED}',
  KE: '\u{1F1F0}\u{1F1EA}',
  ZA: '\u{1F1FF}\u{1F1E6}',
  IN: '\u{1F1EE}\u{1F1F3}',
  DE: '\u{1F1E9}\u{1F1EA}',
  FR: '\u{1F1EB}\u{1F1F7}',
}

function getFlag(code: string | null | undefined): string | null {
  if (!code) return null
  if (COUNTRY_FLAGS[code.toUpperCase()]) return COUNTRY_FLAGS[code.toUpperCase()]
  const upper = code.toUpperCase()
  if (upper.length === 2) {
    return String.fromCodePoint(
      ...Array.from(upper).map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
    )
  }
  return null
}

function CoverHero({ data }: { data: ProfileData }) {
  const profile = data.profile
  const flag = 'countryCode' in profile ? getFlag(profile.countryCode) : null
  const joinDate =
    'createdAt' in profile && profile.createdAt
      ? new Date(profile.createdAt).toLocaleDateString('en-US', {
          month: 'long',
          year: 'numeric',
        })
      : null

  const [copied, setCopied] = useState(false)

  function handleShare() {
    const url = window.location.href
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-white">
      {/* Cover gradient */}
      <div
        className="h-28 sm:h-36"
        style={{
          background: 'linear-gradient(135deg, #c2553a 0%, #e8714e 40%, #f4a261 100%)',
        }}
      />

      {/* Profile info */}
      <div className="relative px-6 pb-6">
        {/* Avatar overlapping the cover */}
        <div className="-mt-10 mb-3">
          <Avatar
            src={profile.image}
            name={profile.displayName}
            size="xl"
            ring
            className="ring-[3px] ring-white"
          />
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="font-heading text-xl font-normal tracking-tight text-foreground">
              {profile.displayName}
            </h1>
            {profile.username && (
              <p className="text-sm text-muted-foreground">
                @{profile.username}
              </p>
            )}

            {'bio' in profile && profile.bio && (
              <p className="mt-2 text-sm leading-relaxed text-foreground/80">
                {profile.bio}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {flag && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="size-3" />
                  {flag}
                </span>
              )}
              {joinDate && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Calendar className="size-3" />
                  Joined {joinDate}
                </span>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleShare}
              className="flex size-9 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              title="Share profile"
            >
              {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
            </button>

            {data.sendMeNodEnabled && !data.isOwner && (
              <Link
                to="/nods/new"
                search={{
                  draftId: undefined,
                  fromCart: undefined,
                  recipientName: data.profile.displayName ?? undefined,
                  recipientEmail: undefined,
                }}
              >
                <button
                  type="button"
                  className="flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: 'var(--brand)' }}
                >
                  <Send className="size-4" />
                  Send a nod
                </button>
              </Link>
            )}

            {data.isOwner && (
              <Link
                to="/settings"
                search={{ tab: 'profile' }}
                className="rounded-full border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted"
              >
                Edit profile
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ─── Profile Nod Card (WallCard-style) ──────────────────────────────────── */

type ProfileNod = {
  id: string
  slug: string | null
  summary: string
  messagePreview?: string | null
  backgroundColorHex?: string | null
  backgroundFileUrl?: string | null
  swatchPreviewUrl?: string | null
  hasGiftCard?: boolean
  reactionCount: number
}

function getNodBackgroundStyle(
  nod: ProfileNod,
  defaults: ResolvedDefaults,
): React.CSSProperties {
  if (nod.backgroundColorHex) return { backgroundColor: nod.backgroundColorHex }
  if (nod.backgroundFileUrl)
    return {
      backgroundImage: `url(${nod.backgroundFileUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  if (defaults.background?.colorHex)
    return { backgroundColor: defaults.background.colorHex }
  if (defaults.background?.fileUrl)
    return {
      backgroundImage: `url(${defaults.background.fileUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    }
  return { backgroundColor: FALLBACK_BG_COLOR }
}

function getNodSwatchStyle(
  nod: ProfileNod,
  defaults: ResolvedDefaults,
): React.CSSProperties | undefined {
  const url = nod.swatchPreviewUrl ?? defaults.swatch?.previewUrl
  if (!url) return undefined
  return {
    backgroundImage: `url(${url})`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  }
}

function ProfileNodCard({
  nod,
  label,
  defaults,
}: {
  nod: ProfileNod
  label: string
  defaults: ResolvedDefaults
}) {
  const bgStyle = getNodBackgroundStyle(nod, defaults)
  const swatchStyle = getNodSwatchStyle(nod, defaults)
  const hasSwatch = !!swatchStyle

  return (
    <Link
      to="/n/$nodId"
      params={{ nodId: nod.slug || nod.id }}
      className="block"
    >
      <div
        className="group overflow-hidden rounded-2xl p-2.5 transition-shadow hover:shadow-lg"
        style={bgStyle}
      >
        <div
          className={cn(
            'relative flex min-h-[200px] flex-col rounded-xl px-5 pb-4 pt-5',
            !hasSwatch && 'bg-white',
          )}
          style={hasSwatch ? swatchStyle : undefined}
        >
          {/* Gift badge */}
          {nod.hasGiftCard && (
            <div className="mb-3 flex items-center">
              <span className="flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-xs font-medium text-foreground/70 backdrop-blur-sm">
                <Gift className="size-3" />
                Gift
              </span>
            </div>
          )}

          {/* Centered message */}
          <div className="flex flex-1 items-center justify-center px-1">
            <p className="line-clamp-6 text-center text-sm font-medium leading-relaxed text-foreground">
              {nod.summary || nod.messagePreview || 'A nod of appreciation'}
            </p>
          </div>

          {/* Bottom: label + reactions */}
          <div className="mt-4 flex items-center justify-between rounded-lg bg-muted/60 px-3 py-2">
            <span className="truncate text-xs text-muted-foreground">
              {label}
            </span>
            {nod.reactionCount > 0 && (
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                <Heart className="size-3" />
                {nod.reactionCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  )
}

/* ─── Wishlist Tab ────────────────────────────────────────────────────────── */

type WishlistData = NonNullable<ProfileData['wishlist']>
type WishlistItemData = WishlistData['items'][number]

function WishlistTab({
  wishlist,
  ownerName,
  isOwner,
}: {
  wishlist: WishlistData
  ownerName: string
  isOwner: boolean
}) {
  const [selectedItem, setSelectedItem] = useState<WishlistItemData | null>(null)
  const unfulfilled = wishlist.items.filter((i) => !i.isFulfilled)
  const fulfilled = wishlist.items.filter((i) => i.isFulfilled)

  return (
    <div>
      {unfulfilled.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {unfulfilled.map((item) => (
            <WishlistCard
              key={item.id}
              item={item}
              isOwner={isOwner}
              onSelect={() => setSelectedItem(item)}
            />
          ))}
        </div>
      )}

      {fulfilled.length > 0 && (
        <div className="mt-6">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Fulfilled
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {fulfilled.map((item) => (
              <WishlistCard
                key={item.id}
                item={item}
                isOwner={isOwner}
                onSelect={() => {}}
                fulfilled
              />
            ))}
          </div>
        </div>
      )}

      {selectedItem && (
        <FulfillItemDialog
          item={selectedItem}
          ownerName={ownerName}
          open={!!selectedItem}
          onOpenChange={(open) => { if (!open) setSelectedItem(null) }}
        />
      )}
    </div>
  )
}

function WishlistCard({
  item,
  isOwner,
  onSelect,
  fulfilled,
}: {
  item: WishlistItemData
  isOwner: boolean
  onSelect: () => void
  fulfilled?: boolean
}) {
  return (
    <div
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border border-border bg-white text-left transition-shadow',
        fulfilled && 'opacity-50',
      )}
    >
      <div className="aspect-square overflow-hidden bg-muted/30">
        {item.imageUrl ? (
          <img
            src={item.imageUrl}
            alt={item.name ?? ''}
            loading="lazy"
            className={cn(
              'h-full w-full object-cover transition-transform',
              !fulfilled && !isOwner && 'group-hover:scale-[1.03]',
            )}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            {item.itemType === 'store' ? (
              <ShoppingBag className="size-8 text-muted-foreground/20" />
            ) : (
              <Gift className="size-8 text-muted-foreground/20" />
            )}
          </div>
        )}
      </div>
      <div className="p-3">
        <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
        <div className="mt-1 flex items-center justify-between">
          {item.price && (
            <span className="text-sm font-bold text-brand">
              {formatPrice(item.price, item.currencyCode ?? 'NGN')}
            </span>
          )}
          {fulfilled && (
            <span className="flex items-center gap-0.5 text-[10px] font-medium text-emerald-600">
              <Check className="size-3" />
              Fulfilled
            </span>
          )}
        </div>
        {!fulfilled && !isOwner && (
          <button
            type="button"
            onClick={onSelect}
            className="mt-2 w-full rounded-lg py-2 text-xs font-semibold transition-colors"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--brand) 12%, transparent)',
              color: 'var(--brand)',
            }}
          >
            Fulfill this wish
          </button>
        )}
      </div>
    </div>
  )
}

/* ─── Fulfill Item Dialog ──────────────────────────────────────────────── */

function FulfillItemDialog({
  item,
  ownerName,
  open,
  onOpenChange,
}: {
  item: WishlistItemData
  ownerName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  if (item.itemType === 'custom') {
    return (
      <CustomFulfillDialog
        item={item}
        ownerName={ownerName}
        open={open}
        onOpenChange={onOpenChange}
      />
    )
  }

  return (
    <StoreFulfillDialog
      item={item}
      ownerName={ownerName}
      open={open}
      onOpenChange={onOpenChange}
    />
  )
}

function CustomFulfillDialog({
  item,
  ownerName,
  open,
  onOpenChange,
}: {
  item: WishlistItemData
  ownerName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [step, setStep] = useState<'confirm' | 'details'>('confirm')
  const [bankDetails, setBankDetails] = useState<{
    bankName: string
    accountNumber: string | null
    accountName: string
  } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleConfirmIntent() {
    setLoading(true)
    setError('')
    try {
      const details = await getRecipientBankDetails({ data: { itemId: item.id } })
      setBankDetails(details)
      setStep('details')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bank details')
    } finally {
      setLoading(false)
    }
  }

  function handleClose() {
    setStep('confirm')
    setBankDetails(null)
    setError('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose() }}>
      <DialogContent className="max-w-sm rounded-xl bg-background" onClose={handleClose}>
        {step === 'confirm' ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-base">
                Fulfill &ldquo;{item.name}&rdquo;
              </DialogTitle>
              <DialogDescription>
                You&apos;re about to see {ownerName}&apos;s bank details so you can
                transfer {item.price ? formatPrice(item.price, item.currencyCode ?? 'NGN') : ''} directly.
              </DialogDescription>
            </DialogHeader>

            {item.description && (
              <p className="mt-3 text-sm text-muted-foreground">{item.description}</p>
            )}

            {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

            <DialogFooter className="mt-4">
              <Button variant="outline" size="sm" onClick={handleClose}>
                Cancel
              </Button>
              <Button variant="brand" size="sm" disabled={loading} onClick={handleConfirmIntent}>
                {loading ? <Spinner size="sm" /> : <Heart className="size-3.5" />}
                I want to fulfill this
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-base">Bank details</DialogTitle>
              <DialogDescription>
                Transfer {item.price ? formatPrice(item.price, item.currencyCode ?? 'NGN') : ''} to
                the account below. {ownerName} will mark this item as fulfilled once received.
              </DialogDescription>
            </DialogHeader>

            {bankDetails && (
              <div className="mt-4 space-y-3 rounded-lg border border-border p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Bank</p>
                  <p className="text-sm font-medium text-foreground">{bankDetails.bankName}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Account number</p>
                  <p className="text-sm font-mono font-medium text-foreground">{bankDetails.accountNumber}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Account name</p>
                  <p className="text-sm font-medium text-foreground">{bankDetails.accountName}</p>
                </div>
              </div>
            )}

            <DialogFooter className="mt-4">
              <Button variant="outline" size="sm" onClick={handleClose}>
                Done
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function StoreFulfillDialog({
  item,
  ownerName,
  open,
  onOpenChange,
}: {
  item: WishlistItemData
  ownerName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handlePurchase() {
    setLoading(true)
    setError('')
    try {
      const callbackUrl = `${window.location.origin}/u/${window.location.pathname.split('/').pop()}?fulfilled=${item.id}`
      const result = await initializeWishlistPurchase({
        data: { itemId: item.id, callbackUrl },
      })
      window.location.href = result.authorizationUrl
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start payment')
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-xl bg-background" onClose={() => onOpenChange(false)}>
        <DialogHeader>
          <DialogTitle className="text-base">
            Purchase &ldquo;{item.name}&rdquo; for {ownerName}
          </DialogTitle>
          <DialogDescription>
            This item will be purchased and shipped directly to {ownerName}.
            You&apos;ll be redirected to Paystack to complete the payment.
          </DialogDescription>
        </DialogHeader>

        {item.imageUrl && (
          <img
            src={item.imageUrl}
            alt={item.name ?? ''}
            className="mt-3 aspect-square w-full rounded-lg object-cover"
          />
        )}

        <div className="mt-3 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{item.name}</span>
          {item.price && (
            <span className="text-lg font-bold text-brand">
              {formatPrice(item.price, item.currencyCode ?? 'NGN')}
            </span>
          )}
        </div>

        {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

        <DialogFooter className="mt-4">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="brand" size="sm" disabled={loading} onClick={handlePurchase}>
            {loading ? <Spinner size="sm" /> : <ShoppingBag className="size-3.5" />}
            Pay {item.price ? formatPrice(item.price, item.currencyCode ?? 'NGN') : ''}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/* ─── Empty Nods ───────────────────────────────────────────────────────── */

function EmptyNods({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-muted/40 px-8 py-16 text-center">
      <Heart className="size-8 text-muted-foreground/40" />
      <p className="mt-3 text-sm text-muted-foreground">{message}</p>
    </div>
  )
}
