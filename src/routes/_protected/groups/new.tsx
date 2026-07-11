import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  PartyPopper,
  Heart,
  Award,
  Briefcase,
  Star,
  Gift,
  Calendar,
  Check,
  Lock,
  Unlock,
  ImagePlus,
  X,
} from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { createGroupNod } from '@/lib/group-nods.functions'
import { getShopProducts } from '@/lib/shop.functions'
import { contributeToGroupNod } from '@/lib/group-contributions.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { uploadContributionPhoto, uploadContributionAudio } from '@/lib/upload.functions'
import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { AssetCategoryGrid } from '@/components/nods/asset-category-grid'
import { SwatchGrid } from '@/components/nods/swatch-grid'
import { CardPreview } from '@/components/nods/card-preview'
import { WritingPrompts } from '@/components/nods/writing-prompts'
import { AudioRecorder, AudioUploadingIndicator } from '@/components/nods/audio-recorder'
import type { Background, Swatch, AppFont, AssetCategory } from '@/components/nods/nod-editor.types'
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/_protected/groups/new')({
  loader: () => getActiveAssets(),
  component: CreateGroupNotePage,
})

const OCCASIONS = [
  { label: 'Birthday', icon: PartyPopper, title: (name: string) => `Happy Birthday, ${name}!` },
  { label: 'Farewell', icon: Heart, title: (name: string) => `Farewell, ${name}` },
  { label: 'Thank You', icon: Award, title: (name: string) => `Thank you, ${name}` },
  { label: 'Work Anniversary', icon: Briefcase, title: (name: string) => `Congratulations, ${name}!` },
  { label: 'Congratulations', icon: Star, title: (name: string) => `Congratulations, ${name}!` },
  { label: 'Just Because', icon: Gift, title: (_name: string) => '' },
] as const

function CreateGroupNotePage() {
  const { backgrounds, swatches, fonts: fontList } = Route.useLoaderData()
  const navigate = useNavigate()

  const [step, setStep] = useState(0)
  const [occasion, setOccasion] = useState<string | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [title, setTitle] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [deadline, setDeadline] = useState('')
  const [openMode, setOpenMode] = useState(true)

  // Theme lock
  const [themeLocked, setThemeLocked] = useState(false)
  // Gift mode
  const [giftMode, setGiftMode] = useState<'none' | 'individual' | 'collective'>('none')
  const [collectiveGift, setCollectiveGift] = useState<{ id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null>(null)
  const [collectiveGiftTarget, setCollectiveGiftTarget] = useState('')
  const [collectivePickerOpen, setCollectivePickerOpen] = useState(false)
  const [collectiveProducts, setCollectiveProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loadingCollectiveProducts, setLoadingCollectiveProducts] = useState(false)
  const [lockedBg, setLockedBg] = useState<Background | null>(null)
  const [lockedSwatch, setLockedSwatch] = useState<Swatch | null>(null)
  const [bgCategory, setBgCategory] = useState<AssetCategory>('solid_color')

  // Step 2: Personal message editor
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState('')
  const [selectedBg, setSelectedBg] = useState<Background | null>(null)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(null)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioDuration, setAudioDuration] = useState<number | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useLoadFonts(fontList)

  const canProceedStep0 = recipientName.trim().length > 0

  const handleOccasionSelect = (label: string) => {
    setOccasion(label)
    const occ = OCCASIONS.find((o) => o.label === label)
    if (occ && recipientName.trim()) {
      const suggested = occ.title(recipientName.trim())
      if (suggested && !title) setTitle(suggested)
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

  const handleCreate = async (skipMessage: boolean) => {
    if (!recipientName.trim() || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const result = await createGroupNod({
        data: {
          title: title.trim() || undefined,
          recipientName: recipientName.trim(),
          recipientEmail: recipientEmail.trim() || undefined,
          submissionDeadline: deadline || undefined,
          isOpen: openMode,
          themeLocked,
          lockedBackgroundId: themeLocked ? lockedBg?.id : undefined,
          lockedSwatchId: themeLocked ? lockedSwatch?.id : undefined,
          giftMode,
          collectiveGiftId: giftMode === 'collective' ? collectiveGift?.id : undefined,
          collectiveGiftTarget: giftMode === 'collective' && collectiveGiftTarget ? Number(collectiveGiftTarget) : undefined,
        },
      })

      if (!skipMessage && message.trim()) {
        await contributeToGroupNod({
          data: {
            groupId: result.groupId,
            messageBody: message.trim(),
            summary: summary.trim() || undefined,
            photoUrl: photoUrl || undefined,
            audioUrl: audioUrl || undefined,
            audioDurationSecs: audioDuration || undefined,
            customization: {
              backgroundId: selectedBg?.id,
              swatchId: selectedSwatch?.id,
              fontId: selectedFont?.id,
            },
          },
        })
      }

      navigate({ to: '/groups/$groupId', params: { groupId: result.groupId } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group nod')
    } finally {
      setSubmitting(false)
    }
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingPhoto(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadContributionPhoto({ data: formData })
      setPhotoUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleAudioRecorded = async (blob: Blob, durationSecs: number) => {
    setUploadingAudio(true)
    setAudioDuration(durationSecs)
    try {
      const formData = new FormData()
      formData.append('file', blob, 'recording.webm')
      const result = await uploadContributionAudio({ data: formData })
      setAudioUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload audio')
      setAudioDuration(null)
    } finally {
      setUploadingAudio(false)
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
        // silently fail — picker will show empty state
      } finally {
        setLoadingCollectiveProducts(false)
      }
    }
  }

  // On Step 2, if theme is locked, pre-apply locked bg/swatch
  const handleGoToStep2 = () => {
    if (themeLocked) {
      if (lockedBg) setSelectedBg(lockedBg)
      if (lockedSwatch) setSelectedSwatch(lockedSwatch)
    }
    setStep(2)
  }

  const previewBg = selectedBg ?? (themeLocked ? lockedBg : null)
  const previewSwatch = selectedSwatch ?? (themeLocked ? lockedSwatch : null)

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 md:px-6">
        <div className="flex items-center gap-3 md:gap-4">
          {step === 0 ? (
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
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setStep(step - 1)}
              className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">Back</span>
            </Button>
          )}

          <h1 className="font-heading text-lg font-normal tracking-tight text-foreground md:text-2xl">
            {step === 2 ? 'Your message' : 'Create group nod'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          {/* Step indicator */}
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((s) => (
              <div
                key={s}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  s === step ? 'w-6 bg-brand' : s < step ? 'w-1.5 bg-brand/40' : 'w-1.5 bg-muted-foreground/20',
                )}
              />
            ))}
          </div>

          {/* Step 2 skip/save actions */}
          {step === 2 && (
            <div className="ml-3 hidden items-center gap-2 md:flex">
              <button
                type="button"
                onClick={() => handleCreate(true)}
                disabled={submitting}
                className="text-sm font-medium text-brand hover:underline"
              >
                Skip
              </button>
              <Button
                variant="brand"
                size="sm"
                onClick={() => handleCreate(false)}
                disabled={submitting || !message.trim()}
                className={cn(
                  'h-9 rounded-full px-5 text-sm font-medium',
                  (submitting || !message.trim()) && 'cursor-default opacity-60',
                )}
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" className="mr-1.5" />
                    Creating...
                  </>
                ) : (
                  'Save & create'
                )}
              </Button>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-center text-xs text-destructive">
          {error}
        </div>
      )}

      {/* Content */}
      {step < 2 ? (
        <div className="flex-1 overflow-y-auto px-4 py-6 md:py-10">
          <div className="mx-auto max-w-lg">
            {/* Step 0: Occasion & Recipient */}
            {step === 0 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-heading text-lg font-normal text-foreground">What's the occasion?</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Pick one to auto-generate a title, or skip it.</p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {OCCASIONS.map((occ) => (
                    <button
                      key={occ.label}
                      type="button"
                      onClick={() => handleOccasionSelect(occ.label)}
                      className={cn(
                        'flex flex-col items-center gap-2 rounded-xl border-2 px-4 py-4 text-sm font-medium transition-all',
                        occasion === occ.label
                          ? 'border-brand bg-brand/5 text-brand'
                          : 'border-border text-foreground hover:border-foreground/30',
                      )}
                    >
                      <occ.icon className="size-5" />
                      {occ.label}
                    </button>
                  ))}
                </div>

                <div className="rounded-2xl border border-border bg-card p-5">
                  <label className="text-sm font-medium text-foreground">
                    Who is this for? <span className="text-destructive">*</span>
                  </label>
                  <input
                    type="text"
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    onBlur={handleRecipientBlur}
                    placeholder="Enter their name"
                    className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                  />

                  <div className="mt-4">
                    <label className="text-sm font-medium text-foreground">Title</label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Birthday card for Sarah"
                      className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                    />
                  </div>
                </div>

                <Button
                  variant="brand"
                  onClick={() => setStep(1)}
                  disabled={!canProceedStep0}
                  className={cn(
                    'h-11 w-full gap-2 rounded-full text-sm font-medium',
                    !canProceedStep0 && 'cursor-default opacity-60',
                  )}
                >
                  Continue
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            )}

            {/* Step 1: Details + Theme Lock */}
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-heading text-lg font-normal text-foreground">A few more details</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    These are all optional — you can set them later too.
                  </p>
                </div>

                <div className="space-y-5 rounded-2xl border border-border bg-card p-5">
                  <div>
                    <label className="text-sm font-medium text-foreground">
                      Recipient email
                    </label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      We'll email them the group nod when you publish
                    </p>
                    <input
                      type="email"
                      value={recipientEmail}
                      onChange={(e) => setRecipientEmail(e.target.value)}
                      placeholder="their@email.com"
                      className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                    />
                  </div>

                  <div className="border-t border-border pt-5">
                    <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <Calendar className="size-4 text-muted-foreground" />
                      Submission deadline
                    </label>
                    <input
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                    />
                  </div>

                  <div className="border-t border-border pt-5">
                    <label className="text-sm font-medium text-foreground">
                      Contribution mode
                    </label>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenMode(true)}
                        className={cn(
                          'flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all',
                          openMode
                            ? 'border-brand bg-brand/10 text-brand'
                            : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                        )}
                      >
                        Open
                        <p className="mt-0.5 text-xs font-normal opacity-70">
                          Anyone with link can contribute
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenMode(false)}
                        className={cn(
                          'flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all',
                          !openMode
                            ? 'border-brand bg-brand/10 text-brand'
                            : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                        )}
                      >
                        Closed
                        <p className="mt-0.5 text-xs font-normal opacity-70">
                          Approval required to join
                        </p>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Theme lock */}
                <div className="rounded-2xl border-2 border-dashed border-brand/30 bg-card p-5">
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-foreground">Card theme</label>
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">New</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Lock a background for everyone, or let contributors pick their own
                  </p>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setThemeLocked(false)}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all',
                        !themeLocked
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      <Unlock className="size-3.5" />
                      Free choice
                    </button>
                    <button
                      type="button"
                      onClick={() => setThemeLocked(true)}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-sm font-medium transition-all',
                        themeLocked
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      <Lock className="size-3.5" />
                      Locked theme
                    </button>
                  </div>

                  {/* Background/swatch picker when theme is locked */}
                  {themeLocked && (
                    <div className="mt-4 space-y-3 rounded-xl border border-border bg-muted/30 p-4">
                      <p className="text-xs font-medium text-muted-foreground">
                        Choose the background everyone will use
                      </p>
                      <AssetCategoryGrid
                        category={bgCategory}
                        onCategoryChange={setBgCategory}
                        items={backgrounds.filter((b) => b.type === bgCategory)}
                        selectedId={lockedBg?.id ?? null}
                        onSelect={(bg) => setLockedBg(bg as Background)}
                        renderItem={(bg) =>
                          (bg as Background).colorHex ? (
                            <span className="block h-full w-full rounded-full" style={{ backgroundColor: (bg as Background).colorHex! }} />
                          ) : (
                            <img src={(bg as Background).fileUrl ?? ''} alt={(bg as Background).name} className="h-full w-full rounded-lg object-cover" />
                          )
                        }
                        isCircle={(bg) => !!(bg as Background).colorHex}
                      />

                      <p className="text-xs font-medium text-muted-foreground">Paper design (optional)</p>
                      <SwatchGrid
                        swatches={swatches}
                        selectedId={lockedSwatch?.id ?? null}
                        onSelect={setLockedSwatch}
                      />
                    </div>
                  )}
                </div>

                {/* Gift mode */}
                <div className="rounded-2xl border-2 border-dashed border-brand/30 bg-card p-5">
                  <div className="flex items-center gap-2">
                    <label className="text-sm font-medium text-foreground">Gifts</label>
                    <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[10px] font-semibold text-brand">New</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    How should gifts work for this group nod?
                  </p>

                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setGiftMode('none')}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all',
                        giftMode === 'none'
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      None
                    </button>
                    <button
                      type="button"
                      onClick={() => setGiftMode('individual')}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all',
                        giftMode === 'individual'
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      <Gift className="size-3.5" />
                      Individual
                    </button>
                    <button
                      type="button"
                      onClick={() => setGiftMode('collective')}
                      className={cn(
                        'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition-all',
                        giftMode === 'collective'
                          ? 'border-brand bg-brand/10 text-brand'
                          : 'border-border text-muted-foreground hover:border-foreground/30 hover:text-foreground',
                      )}
                    >
                      Collective
                    </button>
                  </div>

                  {giftMode === 'individual' && (
                    <p className="mt-3 text-xs text-muted-foreground">
                      Each contributor can optionally attach their own gift from the shop.
                    </p>
                  )}
                  {giftMode === 'collective' && (
                    <div className="mt-3 space-y-3">
                      <p className="text-xs text-muted-foreground">
                        Choose a shared gift. Contributors can chip in towards it.
                      </p>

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
                            onClick={() => setCollectiveGift(null)}
                            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                          >
                            <X className="size-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={openCollectivePicker}
                          className="w-full rounded-lg border border-dashed border-border px-4 py-2.5 text-sm text-muted-foreground hover:border-brand hover:text-brand transition-colors"
                        >
                          Select a gift from the shop
                        </button>
                      )}

                      {collectivePickerOpen && !collectiveGift && (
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
                                  onClick={() => {
                                    setCollectiveGift({
                                      id: product.id,
                                      name: product.name,
                                      primaryImageUrl: product.primaryImageUrl,
                                      basePrice: product.basePrice,
                                      salePrice: product.salePrice,
                                      currencyCode: product.currencyCode,
                                    })
                                    setCollectivePickerOpen(false)
                                  }}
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
                      )}

                      <div>
                        <label className="text-xs font-medium text-foreground">
                          Funding target (optional)
                        </label>
                        <div className="relative mt-1">
                          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground">
                            {collectiveGift?.currencyCode ?? 'NGN'}
                          </span>
                          <input
                            type="number"
                            value={collectiveGiftTarget}
                            onChange={(e) => setCollectiveGiftTarget(e.target.value)}
                            placeholder="0.00"
                            min="0"
                            step="0.01"
                            className="w-full rounded-lg border border-border bg-transparent py-2 pl-12 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                          />
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          Leave blank to let contributors chip in any amount.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  variant="brand"
                  onClick={handleGoToStep2}
                  className="h-11 w-full gap-2 rounded-full text-sm font-medium"
                >
                  Continue
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Step 2: Personal message editor — two-column layout */
        <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
          {/* Left pane — form */}
          <div className="flex shrink-0 flex-col overflow-y-auto px-4 py-5 md:w-[44%] md:px-8 md:py-7">
            <div className="mb-4">
              <p className="text-center text-sm text-muted-foreground md:text-left">
                Write a personal message for{' '}
                <span className="font-semibold text-foreground">{recipientName}</span>
              </p>
              <p className="mt-1 text-center text-xs text-muted-foreground/70 md:text-left">
                This will be displayed as the first card. You can skip and add it later.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-white p-5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-foreground">Your message</label>
                <span className="text-xs tabular-nums text-muted-foreground">
                  {message.length}/3000
                </span>
              </div>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={3000}
                placeholder={`Write your message for ${recipientName}...`}
                rows={8}
                className="mt-3 w-full resize-none rounded-lg border border-border bg-transparent p-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />

              {message.length === 0 && (
                <WritingPrompts
                  recipientName={recipientName}
                  onSelect={(prompt) => setMessage(prompt)}
                />
              )}

              {/* Photo upload */}
              <div className="mt-4 border-t border-border pt-4">
                <label className="text-sm font-medium text-foreground">
                  Add a photo{' '}
                  <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                </label>
                {photoUrl ? (
                  <div className="group relative mt-2 inline-block">
                    <img src={photoUrl} alt="" className="h-24 w-auto rounded-lg object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrl(null)}
                      className="absolute -right-2 -top-2 flex size-5 items-center justify-center rounded-full bg-foreground text-background opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                ) : (
                  <label className="mt-2 flex h-20 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border text-sm text-muted-foreground transition-colors hover:border-brand/40 hover:text-brand">
                    {uploadingPhoto ? (
                      <Spinner size="sm" />
                    ) : (
                      <>
                        <ImagePlus className="size-4" />
                        <span>Upload photo</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      disabled={uploadingPhoto}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {/* Audio recording */}
              <div className="mt-4 border-t border-border pt-4">
                <label className="mb-2 block text-sm font-medium text-foreground">
                  Voice message{' '}
                  <span className="text-xs font-normal text-muted-foreground">(optional)</span>
                </label>
                {uploadingAudio ? (
                  <AudioUploadingIndicator />
                ) : (
                  <AudioRecorder
                    audioUrl={audioUrl}
                    audioDuration={audioDuration}
                    onRecorded={handleAudioRecorded}
                    onClear={() => { setAudioUrl(null); setAudioDuration(null) }}
                  />
                )}
              </div>

              <div className="mt-4 border-t border-border pt-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-foreground">Short summary</label>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {summary.length}/70
                  </span>
                </div>
                <input
                  type="text"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  maxLength={70}
                  placeholder="e.g. You are an amazing person!"
                  className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                />
              </div>
            </div>
          </div>

          {/* Right pane — live preview */}
          <div className="hidden flex-1 flex-col items-center justify-center overflow-hidden bg-muted/40 p-5 md:flex">
            <CardPreview
              message={message}
              backgrounds={backgrounds}
              swatches={swatches}
              fonts={fontList}
              selectedBg={previewBg}
              selectedSwatch={previewSwatch}
              selectedFont={selectedFont}
              onBgChange={setSelectedBg}
              onSwatchChange={setSelectedSwatch}
              onFontChange={setSelectedFont}
              themeLocked={themeLocked}
            />
          </div>

          {/* Mobile submit bar for Step 2 */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-white px-4 py-3 md:hidden">
            <button
              type="button"
              onClick={() => handleCreate(true)}
              disabled={submitting}
              className="text-sm font-medium text-brand hover:underline"
            >
              Skip
            </button>
            <Button
              variant="brand"
              onClick={() => handleCreate(false)}
              disabled={submitting || !message.trim()}
              className={cn(
                'h-11 flex-1 rounded-full text-sm font-medium',
                (submitting || !message.trim()) && 'cursor-default opacity-60',
              )}
            >
              {submitting ? (
                <>
                  <Spinner size="sm" className="mr-1.5" />
                  Creating...
                </>
              ) : (
                <>
                  <Check className="mr-1.5 size-4" />
                  Save & create
                </>
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
