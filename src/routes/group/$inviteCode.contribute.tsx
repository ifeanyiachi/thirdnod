import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Heart, Check, ImagePlus, X, Gift } from 'lucide-react'
import {
  getGroupNodByInviteForContribute,
  contributeToGroupNodViaInvite,
} from '@/lib/group-contributions.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadContributionPhoto, uploadContributionAudio } from '@/lib/upload.functions'
import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { AudioRecorder, AudioUploadingIndicator } from '@/components/nods/audio-recorder'
import { CardPreview } from '@/components/nods/card-preview'
import { WritingPrompts } from '@/components/nods/writing-prompts'
import type { Background, Swatch, AppFont } from '@/components/nods/nod-editor.types'
import { getOccasion, type OccasionKey } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const Route = createFileRoute('/group/$inviteCode/contribute')({
  // `c` is the invited person's row id from their personal invite link, so the
  // card fills their seat instead of adding a second one.
  validateSearch: (search: Record<string, unknown>): { c?: string } =>
    typeof search.c === 'string' && UUID_RE.test(search.c) ? { c: search.c } : {},
  loaderDeps: ({ search }) => ({ c: search.c }),
  loader: async ({ params, deps }) => {
    const [groupData, assets] = await Promise.all([
      getGroupNodByInviteForContribute({
        data: deps.c ? { inviteCode: params.inviteCode, contributorId: deps.c } : params.inviteCode,
      }),
      getActiveAssets(),
    ])
    return { groupData, ...assets }
  },
  pendingComponent: () => (
    <div className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto max-w-xl">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="mx-auto mt-6 h-[360px] w-full max-w-sm rounded-2xl" />
        <Skeleton className="mt-6 h-64 w-full rounded-2xl" />
      </div>
    </div>
  ),
  head: () => ({
    meta: [
      { title: 'Take your seat — Thirdnod' },
      { name: 'description', content: 'Add your message to a group nod on Thirdnod' },
    ],
  }),
  component: PublicContributePage,
})

function PublicContributePage() {
  const { groupData, backgrounds, swatches, fonts: fontList } =
    Route.useLoaderData()
  const { inviteCode } = Route.useParams()

  if (!groupData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
        <h1 className="font-heading text-2xl font-normal text-foreground">
          Unable to contribute
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          This group nod may have been deleted, already published, or you've
          already contributed.
        </p>
        <Link
          to="/group/$inviteCode"
          params={{ inviteCode }}
          className="mt-6 rounded-full bg-foreground px-6 py-2 text-sm font-medium text-background hover:opacity-90"
        >
          Go back
        </Link>
      </div>
    )
  }

  const themeLocked = groupData.group?.themeLocked ?? false

  return (
    <ContributeForm
      occasion={groupData.occasion}
      recipientName={groupData.recipientName}
      isAuthenticated={groupData.isAuthenticated}
      userName={groupData.userName ?? groupData.invitee?.name ?? null}
      userEmail={groupData.userEmail}
      contributorId={groupData.invitee?.contributorId}
      inviteCode={inviteCode}
      backgrounds={backgrounds}
      swatches={swatches}
      fontList={fontList}
      themeLocked={themeLocked}
      lockedBackground={groupData.lockedBackground ?? null}
      lockedSwatch={groupData.lockedSwatch ?? null}
      giftMode={groupData.group?.giftMode ?? 'none'}
      collectiveGift={groupData.collectiveGift ?? null}
      collectiveGiftTarget={groupData.group?.collectiveGiftTarget ?? null}
      totalPledged={groupData.totalPledged ?? 0}
    />
  )
}

function ContributeForm({
  occasion,
  recipientName,
  isAuthenticated,
  userName,
  userEmail,
  contributorId,
  inviteCode,
  backgrounds,
  swatches,
  fontList,
  themeLocked,
  lockedBackground,
  lockedSwatch: lockedSwatchProp,
  giftMode,
  collectiveGift,
  collectiveGiftTarget,
  totalPledged,
}: {
  occasion: OccasionKey | null
  recipientName: string | null
  isAuthenticated: boolean
  userName: string | null
  userEmail: string | null
  contributorId?: string
  inviteCode: string
  backgrounds: Background[]
  swatches: Swatch[]
  fontList: AppFont[]
  themeLocked: boolean
  lockedBackground: { id: string; name: string; colorHex: string | null; fileUrl: string | null; type: string } | null
  lockedSwatch: { id: string; name: string; previewUrl: string | null } | null
  giftMode: string
  collectiveGift: { id: string; name: string; basePrice: string; salePrice: string | null; imageUrl: string | null } | null
  collectiveGiftTarget: number | null
  totalPledged: number
}) {
  const [contributorName, setContributorName] = useState(userName ?? '')
  const [contributorEmail, setContributorEmail] = useState(userEmail ?? '')
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState('')
  const [selectedBg, setSelectedBg] = useState<Background | null>(themeLocked && lockedBackground ? lockedBackground as Background : null)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(themeLocked && lockedSwatchProp ? lockedSwatchProp as Swatch : null)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(null)

  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioDuration, setAudioDuration] = useState<number | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState<{ recipientName: string | null } | null>(null)

  const [selectedGift, setSelectedGift] = useState<{ id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null>(null)
  const [giftPickerOpen, setGiftPickerOpen] = useState(false)
  const [giftProducts, setGiftProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loadingGifts, setLoadingGifts] = useState(false)
  const [chipInAmount, setChipInAmount] = useState('')
  const [showName, setShowName] = useState(true)

  useLoadFonts(fontList)

  const canSubmit = message.trim().length > 0 && contributorName.trim().length > 0

  const openGiftPicker = async () => {
    setGiftPickerOpen(true)
    if (!giftProducts) {
      setLoadingGifts(true)
      try {
        const products = await getShopProducts({ data: {} })
        setGiftProducts(products)
      } catch {
        setError('Failed to load gift products')
      } finally {
        setLoadingGifts(false)
      }
    }
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingPhoto(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('inviteCode', inviteCode)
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
      formData.append('inviteCode', inviteCode)
      const result = await uploadContributionAudio({ data: formData })
      setAudioUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload audio')
      setAudioDuration(null)
    } finally {
      setUploadingAudio(false)
    }
  }

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const result = await contributeToGroupNodViaInvite({
        data: {
          inviteCode,
          contributorId,
          contributorName: contributorName.trim(),
          contributorEmail: contributorEmail.trim() || undefined,
          messageBody: message,
          summary: summary || undefined,
          photoUrl: photoUrl || undefined,
          audioUrl: audioUrl || undefined,
          audioDurationSecs: audioDuration || undefined,
          giftProductId: selectedGift?.id,
          chipInAmount: chipInAmount ? Math.round(Number(chipInAmount)) : undefined,
          isAnonymous: !showName,
          customization: {
            backgroundId: selectedBg?.id,
            swatchId: selectedSwatch?.id,
            fontId: selectedFont?.id,
          },
        },
      })
      setSubmitted({ recipientName: result.recipientName })
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to submit contribution',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (submitted) {
    return (
      <ArrivedScreen
        occasion={occasion}
        contributorName={contributorName.trim()}
        recipientName={submitted.recipientName}
        isAuthenticated={isAuthenticated}
        inviteCode={inviteCode}
      />
    )
  }

  return (
    <div
      className="gathering-surface flex min-h-screen flex-col"
      data-occasion={occasion ?? undefined}
      style={{
        backgroundImage:
          'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))',
      }}
    >
      {/* Header */}
      <div className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-black/5 bg-[var(--gather-surface)]/80 px-4 backdrop-blur-sm md:px-6">
        <Link to="/group/$inviteCode" params={{ inviteCode }}>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full border-black/10 bg-white/60 px-3.5 text-xs font-medium text-[var(--gather-ink)]"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Go back</span>
          </Button>
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-base font-normal tracking-tight text-[var(--gather-ink)] md:text-lg">
            Take your seat
          </h1>
          {recipientName && (
            <p className="truncate text-xs text-[var(--gather-ink-soft)]">
              For {recipientName}
            </p>
          )}
        </div>
      </div>

      {/* Single focus: the card you're holding, then what goes on it */}
      <div className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-6 md:pb-8">
        {/* The card */}
        <div className="h-[360px] w-full sm:h-[400px]">
          <CardPreview
            message={message}
            backgrounds={backgrounds}
            swatches={swatches}
            fonts={fontList}
            selectedBg={selectedBg}
            selectedSwatch={selectedSwatch}
            selectedFont={selectedFont}
            onBgChange={setSelectedBg}
            onSwatchChange={setSelectedSwatch}
            onFontChange={setSelectedFont}
            themeLocked={themeLocked}
            audioUrl={audioUrl}
            audioDuration={audioDuration}
          />
        </div>

        {/* Guest identity */}
        {!isAuthenticated && (
          <div className="mt-6 rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
            <label className="text-sm font-medium text-foreground">
              Your name <span className="text-destructive">*</span>
            </label>
            <input
              type="text"
              value={contributorName}
              onChange={(e) => setContributorName(e.target.value)}
              placeholder="Enter your name"
              className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
            />
            <div className="mt-4 border-t border-border pt-4">
              <label className="text-sm font-medium text-foreground">
                Your email{' '}
                <span className="text-xs font-normal text-muted-foreground">
                  (optional)
                </span>
              </label>
              <input
                type="email"
                value={contributorEmail}
                onChange={(e) => setContributorEmail(e.target.value)}
                placeholder="Get notified when they read your message"
                className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
          </div>
        )}

        {/* Message + extras */}
        <div className="mt-6 rounded-2xl border border-black/5 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-foreground">
              Your message
            </label>
            <span className="text-xs tabular-nums text-muted-foreground">
              {message.length}/3000
            </span>
          </div>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={3000}
            placeholder={
              recipientName
                ? `Write your message for ${recipientName}...`
                : 'Write your message...'
            }
            rows={8}
            className="mt-3 resize-none p-3"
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
                  aria-label="Remove photo"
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
              <label className="text-sm font-medium text-foreground">
                Short summary
              </label>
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

          {giftMode === 'individual' && (
            <div className="mt-4 border-t border-border pt-4">
              <label className="mb-2 block text-sm font-medium text-foreground">
                <Gift className="mr-1.5 inline-block size-4" />
                Attach a gift{' '}
                <span className="text-xs font-normal text-muted-foreground">(optional)</span>
              </label>

              {selectedGift ? (
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                  {selectedGift.primaryImageUrl && (
                    <img
                      src={selectedGift.primaryImageUrl}
                      alt={selectedGift.name}
                      className="size-12 rounded-md object-cover"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{selectedGift.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatPrice(selectedGift.salePrice ?? selectedGift.basePrice, selectedGift.currencyCode)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedGift(null)}
                    aria-label="Remove gift"
                    className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={openGiftPicker}
                  className="w-full rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground hover:border-brand hover:text-brand transition-colors"
                >
                  Browse gifts from the shop
                </button>
              )}

              {giftPickerOpen && !selectedGift && (
                <div className="mt-3 max-h-60 overflow-y-auto rounded-lg border border-border bg-background p-2">
                  {loadingGifts ? (
                    <div className="flex items-center justify-center py-6">
                      <Spinner className="size-5" />
                    </div>
                  ) : giftProducts && giftProducts.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2">
                      {giftProducts.map((product) => (
                        <button
                          key={product.id}
                          type="button"
                          onClick={() => {
                            setSelectedGift({
                              id: product.id,
                              name: product.name,
                              primaryImageUrl: product.primaryImageUrl,
                              basePrice: product.basePrice,
                              salePrice: product.salePrice,
                              currencyCode: product.currencyCode,
                            })
                            setGiftPickerOpen(false)
                          }}
                          className="flex flex-col items-center gap-1.5 rounded-lg border border-border p-2 text-left hover:border-brand hover:bg-muted/40 transition-colors"
                        >
                          {product.primaryImageUrl ? (
                            <img
                              src={product.primaryImageUrl}
                              alt={product.name}
                              className="aspect-square w-full rounded-md object-cover"
                            />
                          ) : (
                            <div className="flex aspect-square w-full items-center justify-center rounded-md bg-muted">
                              <Gift className="size-6 text-muted-foreground" />
                            </div>
                          )}
                          <p className="w-full truncate text-xs font-medium text-foreground">{product.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatPrice(product.salePrice ?? product.basePrice, product.currencyCode)}
                          </p>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-4 text-center text-sm text-muted-foreground">No gifts available</p>
                  )}
                </div>
              )}
            </div>
          )}

          {giftMode === 'collective' && collectiveGift && (
            <div className="mt-4 border-t border-border pt-4">
              <label className="mb-2 block text-sm font-medium text-foreground">
                <Gift className="mr-1.5 inline-block size-4" />
                Chip in for a group gift
              </label>

              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3">
                {collectiveGift.imageUrl && (
                  <img
                    src={collectiveGift.imageUrl}
                    alt={collectiveGift.name}
                    className="size-12 rounded-md object-cover"
                  />
                )}
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-medium text-foreground">{collectiveGift.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatPrice(collectiveGift.salePrice ?? collectiveGift.basePrice, 'NGN')}
                  </p>
                </div>
              </div>

              {collectiveGiftTarget && collectiveGiftTarget > 0 && (
                <div className="mt-2">
                  <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                    <span>{formatPrice(String(totalPledged), 'NGN')} pledged</span>
                    <span>of {formatPrice(String(collectiveGiftTarget), 'NGN')}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${Math.min(100, (totalPledged / collectiveGiftTarget) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {!collectiveGiftTarget && totalPledged > 0 && (
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatPrice(String(totalPledged), 'NGN')} pledged so far
                </p>
              )}

              <div className="mt-3">
                <label className="text-xs font-medium text-foreground">
                  Your contribution (optional)
                </label>
                <div className="relative mt-1">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted-foreground">
                    NGN
                  </span>
                  <input
                    type="number"
                    value={chipInAmount}
                    onChange={(e) => setChipInAmount(e.target.value)}
                    placeholder="0"
                    min="0"
                    step="1"
                    className="w-full rounded-lg border border-border bg-transparent py-2 pl-12 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                  />
                </div>
              </div>

              {/* Pledge name privacy */}
              <div className="mt-3 flex items-start justify-between gap-3 border-t border-border pt-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">Show my name to the group</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Off means your pledge shows as “Anonymous.” The organizer can always see it was you.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showName}
                  aria-label="Show my name to the group"
                  onClick={() => setShowName((v) => !v)}
                  className={cn(
                    'relative h-5 w-9 shrink-0 rounded-full transition-colors',
                    showName ? 'bg-brand' : 'bg-muted-foreground/30',
                  )}
                >
                  <span
                    className={cn(
                      'absolute top-0.5 block size-4 rounded-full bg-white shadow transition-transform',
                      showName ? 'translate-x-[18px]' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>
            </div>
          )}
        </div>

        {error && (
          <p className="mt-4 text-center text-sm text-destructive">{error}</p>
        )}
      </div>

      {/* Sticky submit — joining the room */}
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-black/5 bg-[var(--gather-surface)]/90 px-4 py-3 backdrop-blur-sm md:sticky">
        <div className="mx-auto max-w-xl">
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit || submitting}
            className={cn(
              'h-12 w-full rounded-full border-0 text-sm font-semibold text-white shadow-[0_8px_24px_-6px_var(--gather-glow)] transition-all hover:brightness-105',
              'bg-[var(--gather-accent)]',
              (!canSubmit || submitting) && 'cursor-default opacity-60',
            )}
          >
            {submitting ? (
              <>
                <Spinner size="sm" className="mr-1.5" />
                Joining the table...
              </>
            ) : (
              'Add my card to the table'
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

/* ─── Arrived screen — your card joins the room ─────────────────────────── */

function ArrivedScreen({
  occasion,
  contributorName,
  recipientName,
  isAuthenticated,
  inviteCode,
}: {
  occasion: OccasionKey | null
  contributorName: string
  recipientName: string | null
  isAuthenticated: boolean
  inviteCode: string
}) {
  const occ = getOccasion(occasion)
  const initials = contributorName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || '?'

  return (
    <div
      className="gathering-surface flex min-h-screen flex-col items-center justify-center px-4 py-12"
      data-occasion={occasion ?? undefined}
      style={{
        backgroundImage:
          'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))',
      }}
    >
      <div className="flex w-full max-w-md flex-col items-center text-center">
        {/* The card that just landed */}
        <div className="relative">
          <span
            aria-hidden="true"
            className="gather-animate-glow pointer-events-none absolute -inset-6 rounded-[40px] blur-2xl"
            style={{ background: 'radial-gradient(closest-side, var(--gather-glow), transparent)' }}
          />
          <div className="gather-animate-card relative flex w-40 flex-col items-center gap-3 rounded-3xl bg-[var(--gather-card)] p-6 shadow-[0_16px_40px_rgba(30,26,23,0.14)] ring-1 ring-black/[0.04]">
            <div className="flex size-14 items-center justify-center rounded-full bg-[var(--gather-accent)] text-lg font-semibold text-white">
              {initials}
            </div>
            <p className="text-sm font-medium text-[var(--gather-ink)]">{contributorName}</p>
            <span className="flex items-center gap-1 rounded-full bg-[var(--gather-accent)]/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--gather-accent)]">
              <Check className="size-3" /> Seated
            </span>
          </div>
        </div>

        <h1 className="mt-9 font-heading text-3xl font-normal tracking-tight text-[var(--gather-ink)]">
          You're at the table.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[var(--gather-ink-soft)]">
          {recipientName
            ? `Your card is waiting with everyone else's. ${recipientName} will see it when the room is handed over.`
            : "Your card is waiting with everyone else's, ready for the moment it's handed over."}
        </p>

        {!isAuthenticated && (
          <div className="mt-8 w-full rounded-2xl border border-black/5 bg-white p-6 shadow-sm">
            <p className="text-sm font-medium text-foreground">
              Want to know when they read your message?
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Create a free Thirdnod account to get notified when the recipient
              reacts to your card.
            </p>
            <a
              href={`/signup?redirect=/group/${inviteCode}`}
              className="mt-4 flex h-10 w-full items-center justify-center rounded-full bg-foreground text-sm font-medium text-background transition-opacity hover:opacity-90"
            >
              Create free account
            </a>
          </div>
        )}

        <Link
          to="/"
          className="mt-6 text-sm font-medium text-[var(--gather-ink-soft)] underline-offset-2 hover:text-[var(--gather-ink)] hover:underline"
        >
          Go to Thirdnod
        </Link>

        <div className="mt-10 flex items-center gap-1.5 text-xs text-[var(--gather-ink-soft)]">
          {occ ? `${occ.emoji} ` : ''}Sent with{' '}
          <Heart className="size-3 fill-current text-[var(--gather-accent)]" /> via{' '}
          <Link to="/" className="font-semibold text-[var(--gather-ink)] hover:underline">
            Thirdnod
          </Link>
        </div>
      </div>
    </div>
  )
}
