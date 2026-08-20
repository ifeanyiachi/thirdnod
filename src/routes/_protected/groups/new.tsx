import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Gift,
  Heart,
  ImagePlus,
  X,
  Plus,
  Phone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { createGroupNod } from '@/lib/group-nods.functions'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadCustomGiftImage } from '@/lib/upload.functions'
import { OCCASIONS, getOccasion, type OccasionKey } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute('/_protected/groups/new')({
  component: CreateGroupNotePage,
})

type CustomItem = {
  id: string
  name: string
  description: string
  price: string
  imageUrl: string | null
  uploading: boolean
}

function CreateGroupNotePage() {
  const navigate = useNavigate()

  // Occasion + recipient (the hero)
  const [occasion, setOccasion] = useState<OccasionKey | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [title, setTitle] = useState('')

  // Contact details
  const [recipientEmail, setRecipientEmail] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [showSocials, setShowSocials] = useState(false)
  const [recipientInstagram, setRecipientInstagram] = useState('')
  const [recipientTwitter, setRecipientTwitter] = useState('')
  const [recipientFacebook, setRecipientFacebook] = useState('')

  // Gifts
  const [giftMode, setGiftMode] = useState<'none' | 'individual' | 'collective'>('none')
  const [collectiveType, setCollectiveType] = useState<'shop' | 'custom' | null>(null)
  const [collectiveGift, setCollectiveGift] = useState<{ id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null>(null)
  const [collectivePickerOpen, setCollectivePickerOpen] = useState(false)
  const [collectiveProducts, setCollectiveProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loadingCollectiveProducts, setLoadingCollectiveProducts] = useState(false)
  const [customItems, setCustomItems] = useState<CustomItem[]>([])
  const [collectiveGiftTarget, setCollectiveGiftTarget] = useState('')
  const [fundingAccountDetails, setFundingAccountDetails] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const name = recipientName.trim()
  const canCreate = name.length > 0

  const handleOccasionSelect = (key: OccasionKey) => {
    setOccasion(key)
    const occ = getOccasion(key)
    if (occ && recipientName.trim()) {
      const suggested = occ.title(recipientName.trim())
      setTitle(suggested)
    }
  }

  const handleRecipientBlur = () => {
    if (occasion && recipientName.trim() && !title) {
      const occ = getOccasion(occasion)
      if (occ) {
        const suggested = occ.title(recipientName.trim())
        if (suggested) setTitle(suggested)
      }
    }
  }

  const openCollectivePicker = async () => {
    setCollectivePickerOpen(true)
    if (!collectiveProducts) {
      setLoadingCollectiveProducts(true)
      try {
        const products = await getShopProducts({ data: {} })
        setCollectiveProducts(products)
      } catch {
        // picker will show empty state
      } finally {
        setLoadingCollectiveProducts(false)
      }
    }
  }

  const addCustomItem = () => {
    setCustomItems((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: '', description: '', price: '', imageUrl: null, uploading: false },
    ])
  }

  const updateCustomItem = (id: string, updates: Partial<CustomItem>) => {
    setCustomItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)))
  }

  const removeCustomItem = (id: string) => {
    setCustomItems((prev) => prev.filter((item) => item.id !== id))
  }

  const handleCustomItemImageUpload = async (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    updateCustomItem(itemId, { uploading: true })
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadCustomGiftImage({ data: formData })
      updateCustomItem(itemId, { imageUrl: result.publicUrl, uploading: false })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image')
      updateCustomItem(itemId, { uploading: false })
    }
  }

  const handleCreate = async () => {
    if (!recipientName.trim() || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const validCustomItems = customItems
        .filter((item) => item.name.trim() && item.price)
        .map((item) => ({
          name: item.name.trim(),
          description: item.description.trim() || undefined,
          price: Number(item.price),
          imageUrl: item.imageUrl || undefined,
        }))

      const result = await createGroupNod({
        data: {
          title: title.trim() || recipientName.trim(),
          occasion: occasion ?? undefined,
          recipientName: recipientName.trim(),
          recipientEmail: recipientEmail.trim() || undefined,
          recipientPhone: recipientPhone.trim() || undefined,
          recipientInstagram: recipientInstagram.trim() || undefined,
          recipientTwitter: recipientTwitter.trim() || undefined,
          recipientFacebook: recipientFacebook.trim() || undefined,
          giftMode,
          collectiveGiftId: giftMode === 'collective' && collectiveType === 'shop' ? collectiveGift?.id : undefined,
          collectiveGiftTarget: giftMode === 'collective' && collectiveGiftTarget ? Number(collectiveGiftTarget) : undefined,
          customGiftItems: giftMode === 'collective' && collectiveType === 'custom' && validCustomItems.length > 0 ? validCustomItems : undefined,
          fundingAccountDetails: giftMode === 'collective' && fundingAccountDetails.trim() ? fundingAccountDetails.trim() : undefined,
        },
      })

      navigate({ to: '/groups/$groupId', params: { groupId: result.groupId } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group nod')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="gathering-surface min-h-screen"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      {/* Header */}
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        <Link to="/groups">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Go back</span>
          </Button>
        </Link>
        <h1 className="font-heading text-lg font-normal tracking-tight text-[var(--gather-ink)] md:text-xl">
          Start a gathering
        </h1>
      </header>

      {error && (
        <div className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-center text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-8 md:pt-12">
        <div className="space-y-9">
          {/* --- Occasion: lights the room --- */}
          <section className="space-y-4">
            <div>
              <h2 className="font-heading text-2xl tracking-tight text-[var(--gather-ink)]">
                What are we getting together for?
              </h2>
              <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
                Pick an occasion. It sets the mood of the room.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {OCCASIONS.map((occ) => (
                <button
                  key={occ.key}
                  type="button"
                  onClick={() => handleOccasionSelect(occ.key)}
                  className={cn(
                    'group flex flex-col items-center gap-2 rounded-2xl border px-4 py-4 text-xs font-medium transition-all',
                    occasion === occ.key
                      ? 'border-[var(--gather-accent)] bg-[var(--gather-card)] text-[var(--gather-ink)] shadow-[0_4px_16px_rgba(30,26,23,0.08)] ring-1 ring-[var(--gather-accent)]/40'
                      : 'border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 text-[var(--gather-ink-soft)] hover:border-[var(--gather-accent)]/50 hover:bg-[var(--gather-card)]/80',
                  )}
                >
                  <span className="text-xl transition-transform group-hover:scale-110">{occ.emoji}</span>
                  {occ.label}
                </button>
              ))}
            </div>
          </section>

          {/* --- Recipient: who the room is for --- */}
          <section className="space-y-4">
            <div>
              <h2 className="font-heading text-2xl tracking-tight text-[var(--gather-ink)]">
                Who&rsquo;s this for?
              </h2>
              <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
                Everyone will be gathering around their name.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-[var(--gather-ink)]">
                  Their name <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  onBlur={handleRecipientBlur}
                  placeholder="Enter their name"
                  className="mt-2 w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-3 text-base text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--gather-ink)]">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Happy Birthday, Sarah!"
                  className="mt-2 w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-2.5 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40"
                />
                <p className="mt-1.5 text-xs text-[var(--gather-ink-soft)]">
                  This is the headline {name || 'they'} will see when they open it.
                </p>
              </div>
            </div>
          </section>

          {/* --- Destination preview: the payoff being built --- */}
          <DestinationPreview occasion={occasion} recipientName={name} title={title.trim()} />

          {/* --- Contact (secondary, progressive) --- */}
          <Disclosure
            title="How do we reach them?"
            subtitle={`Where ${name || 'they'}'ll get the finished gathering. You can add this later.`}
          >
            <ContactSection
              recipientEmail={recipientEmail}
              onEmailChange={setRecipientEmail}
              recipientPhone={recipientPhone}
              onPhoneChange={setRecipientPhone}
              showSocials={showSocials}
              onToggleSocials={() => setShowSocials(!showSocials)}
              recipientInstagram={recipientInstagram}
              onInstagramChange={setRecipientInstagram}
              recipientTwitter={recipientTwitter}
              onTwitterChange={setRecipientTwitter}
              recipientFacebook={recipientFacebook}
              onFacebookChange={setRecipientFacebook}
            />
          </Disclosure>

          {/* --- Gift (secondary, progressive) --- */}
          <Disclosure
            title="Are we chipping in on a gift?"
            subtitle="Optional. Skip it and it stays a card-only gathering."
          >
            <GiftSection
              giftMode={giftMode}
              onGiftModeChange={setGiftMode}
              collectiveType={collectiveType}
              onCollectiveTypeChange={setCollectiveType}
              collectiveGift={collectiveGift}
              onCollectiveGiftSelect={setCollectiveGift}
              collectivePickerOpen={collectivePickerOpen}
              onOpenCollectivePicker={openCollectivePicker}
              collectiveProducts={collectiveProducts}
              loadingCollectiveProducts={loadingCollectiveProducts}
              customItems={customItems}
              onAddCustomItem={addCustomItem}
              onUpdateCustomItem={updateCustomItem}
              onRemoveCustomItem={removeCustomItem}
              onCustomItemImageUpload={handleCustomItemImageUpload}
              collectiveGiftTarget={collectiveGiftTarget}
              onTargetChange={setCollectiveGiftTarget}
              fundingAccountDetails={fundingAccountDetails}
              onAccountDetailsChange={setFundingAccountDetails}
            />
          </Disclosure>

          {/* --- Set the table --- */}
          <div className="space-y-3 border-t border-[var(--gather-seat-dim)] pt-6">
            <p className="text-sm text-[var(--gather-ink-soft)]">
              Next, you&rsquo;ll write the first card.{' '}
              {name ? `Yours goes at the front of ${name}'s table.` : 'Yours goes at the front.'}
            </p>
            <Button
              onClick={handleCreate}
              disabled={!canCreate || submitting}
              className={cn(
                'h-12 w-full rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white hover:bg-[var(--gather-accent)]/90',
                (!canCreate || submitting) && 'cursor-default opacity-60',
              )}
            >
              {submitting ? (
                <>
                  <Spinner size="sm" className="mr-1.5" />
                  Setting the table&hellip;
                </>
              ) : name && name.length <= 24 ? (
                `Set the table for ${name}`
              ) : (
                'Set the table'
              )}
            </Button>
            {!canCreate && (
              <p className="text-center text-xs text-[var(--gather-ink-soft)]">
                Add a name above to get started.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Destination preview: a dim look at the sealed envelope the recipient opens ---

function DestinationPreview({
  occasion,
  recipientName,
  title,
}: {
  occasion: OccasionKey | null
  recipientName: string
  title: string
}) {
  const occ = getOccasion(occasion)
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--gather-ink-soft)]">
        What {recipientName || 'they'}&rsquo;ll open
      </p>
      <div
        className="relative overflow-hidden rounded-2xl border border-[var(--gather-seat-dim)] px-6 py-8 text-center"
        style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 left-1/2 h-40 w-[130%] -translate-x-1/2 opacity-70 blur-2xl"
          style={{ background: 'radial-gradient(closest-side, var(--gather-glow), transparent)' }}
        />
        <div className="relative flex flex-col items-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-[var(--gather-accent)]/12">
            <Heart className="size-5 fill-[var(--gather-accent)] text-[var(--gather-accent)]" />
          </span>
          <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-[var(--gather-accent)]">
            {occ ? `${occ.emoji} ${occ.label}` : 'A gathering for'}
          </p>
          <p className="mt-1 font-heading text-xl tracking-tight text-[var(--gather-ink)]">
            {recipientName || 'Someone special'}
          </p>
          {title && <p className="mt-1 line-clamp-1 text-sm text-[var(--gather-ink-soft)]">{title}</p>}
          <span className="mt-4 rounded-full bg-[var(--gather-ink)]/8 px-3 py-1 text-[11px] font-medium text-[var(--gather-ink-soft)]">
            Sealed until you send it
          </span>
        </div>
      </div>
    </div>
  )
}

// --- Progressive disclosure for secondary setup ---

function Disclosure({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <section className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium text-[var(--gather-ink)]">{title}</span>
          {subtitle && (
            <span className="mt-0.5 block truncate text-xs text-[var(--gather-ink-soft)]">{subtitle}</span>
          )}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-[var(--gather-ink-soft)] transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && <div className="px-4 pb-5">{children}</div>}
    </section>
  )
}

// --- Contact details ---

function ContactSection({
  recipientEmail,
  onEmailChange,
  recipientPhone,
  onPhoneChange,
  showSocials,
  onToggleSocials,
  recipientInstagram,
  onInstagramChange,
  recipientTwitter,
  onTwitterChange,
  recipientFacebook,
  onFacebookChange,
}: {
  recipientEmail: string
  onEmailChange: (v: string) => void
  recipientPhone: string
  onPhoneChange: (v: string) => void
  showSocials: boolean
  onToggleSocials: () => void
  recipientInstagram: string
  onInstagramChange: (v: string) => void
  recipientTwitter: string
  onTwitterChange: (v: string) => void
  recipientFacebook: string
  onFacebookChange: (v: string) => void
}) {
  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm font-medium text-foreground">Email</label>
        <input
          type="email"
          value={recipientEmail}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="their@email.com"
          className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      <div>
        <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <Phone className="size-3.5 text-muted-foreground" />
          WhatsApp number
        </label>
        <input
          type="tel"
          value={recipientPhone}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="+234 800 000 0000"
          className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      <div className="border-t border-border pt-4">
        <button
          type="button"
          onClick={onToggleSocials}
          className="flex w-full items-center justify-between text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>Social media</span>
          {showSocials ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>

        {showSocials && (
          <div className="mt-3 space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Instagram</label>
              <input
                type="text"
                value={recipientInstagram}
                onChange={(e) => onInstagramChange(e.target.value)}
                placeholder="@username"
                className="mt-1 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Twitter / X</label>
              <input
                type="text"
                value={recipientTwitter}
                onChange={(e) => onTwitterChange(e.target.value)}
                placeholder="@username"
                className="mt-1 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Facebook</label>
              <input
                type="text"
                value={recipientFacebook}
                onChange={(e) => onFacebookChange(e.target.value)}
                placeholder="Profile URL or name"
                className="mt-1 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// --- Gifts ---

function GiftSection({
  giftMode,
  onGiftModeChange,
  collectiveType,
  onCollectiveTypeChange,
  collectiveGift,
  onCollectiveGiftSelect,
  collectivePickerOpen,
  onOpenCollectivePicker,
  collectiveProducts,
  loadingCollectiveProducts,
  customItems,
  onAddCustomItem,
  onUpdateCustomItem,
  onRemoveCustomItem,
  onCustomItemImageUpload,
  collectiveGiftTarget,
  onTargetChange,
  fundingAccountDetails,
  onAccountDetailsChange,
}: {
  giftMode: 'none' | 'individual' | 'collective'
  onGiftModeChange: (mode: 'none' | 'individual' | 'collective') => void
  collectiveType: 'shop' | 'custom' | null
  onCollectiveTypeChange: (type: 'shop' | 'custom' | null) => void
  collectiveGift: { id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null
  onCollectiveGiftSelect: (gift: { id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null) => void
  collectivePickerOpen: boolean
  onOpenCollectivePicker: () => void
  collectiveProducts: Awaited<ReturnType<typeof getShopProducts>> | null
  loadingCollectiveProducts: boolean
  customItems: CustomItem[]
  onAddCustomItem: () => void
  onUpdateCustomItem: (id: string, updates: Partial<CustomItem>) => void
  onRemoveCustomItem: (id: string) => void
  onCustomItemImageUpload: (itemId: string, e: React.ChangeEvent<HTMLInputElement>) => void
  collectiveGiftTarget: string
  onTargetChange: (v: string) => void
  fundingAccountDetails: string
  onAccountDetailsChange: (v: string) => void
}) {
  return (
    <div className="space-y-4">
      {/* Gift mode selector */}
      <div className="flex gap-2">
        {(['none', 'individual', 'collective'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => {
              onGiftModeChange(mode)
              if (mode !== 'collective') onCollectiveTypeChange(null)
            }}
            className={cn(
              'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all',
              giftMode === mode
                ? 'border-brand bg-brand/10 text-brand'
                : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
            )}
          >
            {mode === 'individual' && <Gift className="size-3.5" />}
            {mode.charAt(0).toUpperCase() + mode.slice(1)}
          </button>
        ))}
      </div>

      {giftMode === 'individual' && (
        <p className="text-xs text-muted-foreground rounded-lg border border-border bg-muted/30 p-3">
          Each contributor can optionally attach their own gift from the shop.
        </p>
      )}

      {giftMode === 'collective' && (
        <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
          {/* Collective action options */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onCollectiveTypeChange('shop')
                onOpenCollectivePicker()
              }}
              className={cn(
                'flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 text-xs font-medium transition-all',
                collectiveType === 'shop'
                  ? 'border-brand bg-brand/5 text-brand'
                  : 'border-border text-foreground hover:border-foreground/30',
              )}
            >
              <Gift className="size-5" />
              Select from shop
            </button>
            <button
              type="button"
              onClick={() => onCollectiveTypeChange('custom')}
              className={cn(
                'flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 text-xs font-medium transition-all',
                collectiveType === 'custom'
                  ? 'border-brand bg-brand/5 text-brand'
                  : 'border-border text-foreground hover:border-foreground/30',
              )}
            >
              <Plus className="size-5" />
              Add custom items
            </button>
          </div>

          {/* Shop picker */}
          {collectiveType === 'shop' && (
            <div className="space-y-3">
              {collectiveGift ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                  {collectiveGift.primaryImageUrl && (
                    <img
                      src={collectiveGift.primaryImageUrl}
                      alt={collectiveGift.name}
                      className="size-10 rounded-md object-cover"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{collectiveGift.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatPrice(collectiveGift.salePrice ?? collectiveGift.basePrice, collectiveGift.currencyCode)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCollectiveGiftSelect(null)}
                    aria-label="Remove gift"
                    className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : collectivePickerOpen ? (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-background p-2">
                  {loadingCollectiveProducts ? (
                    <div className="flex items-center justify-center py-4">
                      <Spinner className="size-5" />
                    </div>
                  ) : collectiveProducts && collectiveProducts.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {collectiveProducts.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => onCollectiveGiftSelect({
                            id: product.id,
                            name: product.name,
                            primaryImageUrl: product.primaryImageUrl,
                            basePrice: product.basePrice,
                            salePrice: product.salePrice,
                            currencyCode: product.currencyCode,
                          })}
                          className="flex flex-col items-center gap-1 rounded-lg border border-border p-2 hover:border-brand hover:bg-muted/40 transition-colors"
                        >
                          {product.primaryImageUrl ? (
                            <img
                              src={product.primaryImageUrl}
                              alt={product.name}
                              className="aspect-square w-full rounded-md object-cover"
                            />
                          ) : (
                            <div className="flex aspect-square w-full items-center justify-center rounded-md bg-muted">
                              <Gift className="size-5 text-muted-foreground" />
                            </div>
                          )}
                          <p className="w-full truncate text-[11px] font-medium text-foreground">{product.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatPrice(product.salePrice ?? product.basePrice, product.currencyCode)}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-3 text-center text-xs text-muted-foreground">No products available</p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenCollectivePicker}
                  className="w-full rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground hover:border-brand hover:text-brand transition-colors"
                >
                  Select a gift from the shop
                </button>
              )}
            </div>
          )}

          {/* Custom items */}
          {collectiveType === 'custom' && (
            <div className="space-y-3">
              {customItems.map((item) => (
                <div key={item.id} className="rounded-lg border border-border bg-muted/20 p-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => onUpdateCustomItem(item.id, { name: e.target.value })}
                      placeholder="Item name"
                      className="flex-1 rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                    />
                    <button
                      type="button"
                      onClick={() => onRemoveCustomItem(item.id)}
                      aria-label="Remove item"
                      className="mt-1 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <Textarea
                    value={item.description}
                    onChange={(e) => onUpdateCustomItem(item.id, { description: e.target.value })}
                    placeholder="Description (optional)"
                    rows={2}
                    className="resize-none"
                  />
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground">
                        NGN
                      </span>
                      <input
                        type="number"
                        value={item.price}
                        onChange={(e) => onUpdateCustomItem(item.id, { price: e.target.value })}
                        placeholder="0"
                        min="0"
                        className="w-full rounded-lg border border-border bg-transparent py-2 pl-12 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                      />
                    </div>
                    {/* Image upload */}
                    {item.imageUrl ? (
                      <div className="group relative">
                        <img src={item.imageUrl} alt="" className="size-10 rounded-md object-cover" />
                        <button
                          type="button"
                          onClick={() => onUpdateCustomItem(item.id, { imageUrl: null })}
                          aria-label="Remove image"
                          className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-foreground text-background opacity-0 transition-opacity group-hover:opacity-100"
                        >
                          <X className="size-2.5" />
                        </button>
                      </div>
                    ) : (
                      <label className="flex size-10 cursor-pointer items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground hover:border-brand hover:text-brand transition-colors">
                        {item.uploading ? (
                          <Spinner size="sm" />
                        ) : (
                          <ImagePlus className="size-4" />
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => onCustomItemImageUpload(item.id, e)}
                          disabled={item.uploading}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={onAddCustomItem}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground hover:border-brand hover:text-brand transition-colors"
              >
                <Plus className="size-4" />
                Add item
              </button>
            </div>
          )}

          {/* Funding target */}
          {(collectiveType === 'shop' || collectiveType === 'custom') && (
            <div className="border-t border-border pt-4 space-y-3">
              <div>
                <label className="text-sm font-medium text-foreground">
                  Funding target
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground">
                    NGN
                  </span>
                  <input
                    type="number"
                    value={collectiveGiftTarget}
                    onChange={(e) => onTargetChange(e.target.value)}
                    placeholder="0"
                    min="0"
                    step="1"
                    className="w-full rounded-lg border border-border bg-transparent py-2.5 pl-12 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium text-foreground">
                  Account details
                </label>
                <Textarea
                  value={fundingAccountDetails}
                  onChange={(e) => onAccountDetailsChange(e.target.value)}
                  placeholder="Enter bank account details or payment instructions for contributors (e.g. Bank name, Account number, Account name, or payment link)"
                  rows={3}
                  className="mt-2 resize-none py-2.5"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
