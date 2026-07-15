import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Gift,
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
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/_protected/groups/new')({
  component: CreateGroupNotePage,
})

const OCCASIONS = [
  { label: 'Birthday', emoji: '🎂', title: (name: string) => `Happy Birthday, ${name}!` },
  { label: 'Farewell', emoji: '✈️', title: (name: string) => `Farewell, ${name}` },
  { label: 'Thank You', emoji: '🙏', title: (name: string) => `Thank you, ${name}` },
  { label: 'Work Anniversary', emoji: '🏆', title: (name: string) => `Congratulations, ${name}!` },
  { label: 'Congratulations', emoji: '✨', title: (name: string) => `Congratulations, ${name}!` },
  { label: 'Just Because', emoji: '💝', title: (_name: string) => '' },
] as const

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

  const [activeStep, setActiveStep] = useState(0)

  // Step 1: Set up
  const [occasion, setOccasion] = useState<string | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [title, setTitle] = useState('')

  // Step 2: Contact details
  const [recipientEmail, setRecipientEmail] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [showSocials, setShowSocials] = useState(false)
  const [recipientInstagram, setRecipientInstagram] = useState('')
  const [recipientTwitter, setRecipientTwitter] = useState('')
  const [recipientFacebook, setRecipientFacebook] = useState('')

  // Step 3: Gifts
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

  const canProceedStep0 = recipientName.trim().length > 0

  const handleOccasionSelect = (label: string) => {
    setOccasion(label)
    const occ = OCCASIONS.find((o) => o.label === label)
    if (occ && recipientName.trim()) {
      const suggested = occ.title(recipientName.trim())
      setTitle(suggested)
    }
  }

  const handleRecipientBlur = () => {
    if (occasion && recipientName.trim() && !title) {
      const occ = OCCASIONS.find((o) => o.label === occasion)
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

  const tabs = [
    { key: 'setup', label: 'Set up' },
    { key: 'contact', label: 'Contact details' },
    { key: 'gifts', label: 'Add gifts' },
  ] as const

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 md:px-6">
        <Link to="/groups">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Go back</span>
          </Button>
        </Link>
        <h1 className="font-heading text-lg font-normal tracking-tight text-foreground md:text-2xl">
          Create group nod
        </h1>
      </div>

      {error && (
        <div className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-center text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col md:flex-row">
          {/* Vertical tab list */}
          <nav className="shrink-0 border-b border-border md:w-48 md:border-b-0 md:border-r md:py-6">
            <div className="flex md:flex-col">
              {tabs.map((tab, idx) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveStep(idx)}
                  className={cn(
                    'relative flex-1 px-4 py-3 text-left text-sm font-medium transition-colors md:flex-none md:py-3',
                    activeStep === idx
                      ? 'text-brand'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {tab.label}
                  {/* Active indicator */}
                  {activeStep === idx && (
                    <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-brand md:bottom-auto md:left-0 md:top-0 md:h-full md:w-0.5 md:right-auto md:rounded-r" />
                  )}
                </button>
              ))}
            </div>
          </nav>

          {/* Tab content */}
          <div className="flex-1 px-4 py-6 md:px-8 md:py-8">
            <div className="mx-auto max-w-md">
              {activeStep === 0 && <StepSetup
                occasion={occasion}
                onOccasionSelect={handleOccasionSelect}
                recipientName={recipientName}
                onRecipientNameChange={setRecipientName}
                onRecipientBlur={handleRecipientBlur}
                title={title}
                onTitleChange={setTitle}
                onContinue={() => setActiveStep(1)}
                canContinue={canProceedStep0}
              />}
              {activeStep === 1 && <StepContactDetails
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
                onContinue={() => setActiveStep(2)}
              />}
              {activeStep === 2 && <StepGifts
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
                onSubmit={handleCreate}
                submitting={submitting}
              />}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Step 1: Set up ---

function StepSetup({
  occasion,
  onOccasionSelect,
  recipientName,
  onRecipientNameChange,
  onRecipientBlur,
  title,
  onTitleChange,
  onContinue,
  canContinue,
}: {
  occasion: string | null
  onOccasionSelect: (label: string) => void
  recipientName: string
  onRecipientNameChange: (v: string) => void
  onRecipientBlur: () => void
  title: string
  onTitleChange: (v: string) => void
  onContinue: () => void
  canContinue: boolean
}) {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">Pick an occasion to auto-generate a title, or skip it.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {OCCASIONS.map((occ) => (
          <button
            key={occ.label}
            type="button"
            onClick={() => onOccasionSelect(occ.label)}
            className={cn(
              'group flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 text-xs font-medium transition-all',
              occasion === occ.label
                ? 'border-brand bg-gradient-to-br from-brand/10 to-brand/5 text-brand shadow-sm'
                : 'border-border bg-gradient-to-br from-muted/50 to-transparent text-foreground hover:border-foreground/30 hover:from-muted/80',
            )}
          >
            <span className="text-xl transition-transform group-hover:scale-110">{occ.emoji}</span>
            {occ.label}
          </button>
        ))}
      </div>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <div>
          <label className="text-sm font-medium text-foreground">
            Who is this for? <span className="text-destructive">*</span>
          </label>
          <input
            type="text"
            value={recipientName}
            onChange={(e) => onRecipientNameChange(e.target.value)}
            onBlur={onRecipientBlur}
            placeholder="Enter their name"
            className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
          />
        </div>

        <div>
          <label className="text-sm font-medium text-foreground">Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g. Birthday card for Sarah"
            className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
          />
        </div>
      </div>

      <Button
        variant="brand"
        onClick={onContinue}
        disabled={!canContinue}
        className={cn(
          'h-10 w-full rounded-full text-sm font-medium',
          !canContinue && 'cursor-default opacity-60',
        )}
      >
        Continue
      </Button>
    </div>
  )
}

// --- Step 2: Contact details ---

function StepContactDetails({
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
  onContinue,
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
  onContinue: () => void
}) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        How should we reach the recipient when the nod is ready?
      </p>

      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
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

      <Button
        variant="brand"
        onClick={onContinue}
        className="h-10 w-full rounded-full text-sm font-medium"
      >
        Continue
      </Button>
    </div>
  )
}

// --- Step 3: Gifts ---

function StepGifts({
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
  onSubmit,
  submitting,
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
  onSubmit: () => void
  submitting: boolean
}) {
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        How should gifts work for this group nod?
      </p>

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
                      className="mt-1 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <textarea
                    value={item.description}
                    onChange={(e) => onUpdateCustomItem(item.id, { description: e.target.value })}
                    placeholder="Description (optional)"
                    rows={2}
                    className="w-full resize-none rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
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
                <textarea
                  value={fundingAccountDetails}
                  onChange={(e) => onAccountDetailsChange(e.target.value)}
                  placeholder="Enter bank account details or payment instructions for contributors (e.g. Bank name, Account number, Account name, or payment link)"
                  rows={3}
                  className="mt-2 w-full resize-none rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Submit */}
      <Button
        variant="brand"
        onClick={onSubmit}
        disabled={submitting}
        className={cn(
          'h-11 w-full rounded-full text-sm font-medium',
          submitting && 'cursor-default opacity-60',
        )}
      >
        {submitting ? (
          <>
            <Spinner size="sm" className="mr-1.5" />
            Creating...
          </>
        ) : (
          'Create group nod'
        )}
      </Button>
    </div>
  )
}
