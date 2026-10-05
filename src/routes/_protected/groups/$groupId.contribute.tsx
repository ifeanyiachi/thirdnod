import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, ImagePlus, X, Gift } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import {
  getGroupNodForContribute,
  contributeToGroupNod,
} from '@/lib/group-contributions.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadContributionPhoto, uploadContributionAudio } from '@/lib/upload.functions'
import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { AudioRecorder, AudioUploadingIndicator } from '@/components/nods/audio-recorder'
import { CardPreview } from '@/components/nods/card-preview'
import { WritingPrompts } from '@/components/nods/writing-prompts'
import type { Background, Swatch, AppFont } from '@/components/nods/nod-editor.types'
import { Button } from '@/components/ui/button'
import { cn, formatPrice } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute(
  '/_protected/groups/$groupId/contribute',
)({
  // `rewrite` reopens the caller's existing card for editing; the old card is
  // only replaced once the new one saves.
  validateSearch: (search: Record<string, unknown>): { rewrite?: boolean } =>
    search.rewrite === true || search.rewrite === 'true' ? { rewrite: true } : {},
  loaderDeps: ({ search }) => ({ rewrite: search.rewrite }),
  loader: async ({ params, deps }) => {
    const [groupData, assets] = await Promise.all([
      getGroupNodForContribute({
        data: deps.rewrite ? { groupId: params.groupId, rewrite: true } : params.groupId,
      }),
      getActiveAssets(),
    ])
    return { ...groupData, ...assets }
  },
  component: ContributePage,
})

function ContributePage() {
  const { group, occasion, recipientName, collectiveGift, totalPledged, lockedBackground, lockedSwatch: lockedSwatchData, existingCard, backgrounds, swatches, fonts: fontList } =
    Route.useLoaderData()
  const navigate = useNavigate()

  const themeLocked = group.themeLocked ?? false
  const rewriting = !!existingCard

  const [message, setMessage] = useState(existingCard?.messageBody ?? '')
  const [summary, setSummary] = useState(existingCard?.summary ?? '')
  const [selectedBg, setSelectedBg] = useState<Background | null>(
    themeLocked && lockedBackground
      ? lockedBackground as Background
      : (backgrounds.find((b) => b.id === existingCard?.backgroundId) ?? null),
  )
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(
    themeLocked && lockedSwatchData
      ? lockedSwatchData as Swatch
      : (swatches.find((s) => s.id === existingCard?.swatchId) ?? null),
  )
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(
    fontList.find((f) => f.id === existingCard?.fontId) ?? null,
  )

  const [photoUrl, setPhotoUrl] = useState<string | null>(existingCard?.photoUrl ?? null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const [audioUrl, setAudioUrl] = useState<string | null>(existingCard?.audioUrl ?? null)
  const [audioDuration, setAudioDuration] = useState<number | null>(existingCard?.audioDurationSecs ?? null)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [selectedGift, setSelectedGift] = useState<{ id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null>(existingCard?.gift ?? null)
  const [giftPickerOpen, setGiftPickerOpen] = useState(false)
  const [giftProducts, setGiftProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loadingGifts, setLoadingGifts] = useState(false)
  const [chipInAmount, setChipInAmount] = useState(existingCard?.chipInAmount ? String(existingCard.chipInAmount) : '')
  const [showName, setShowName] = useState(!(existingCard?.isAnonymous ?? false))

  useLoadFonts(fontList)

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingPhoto(true)
    setError(null)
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

  const handleSubmit = async () => {
    if (!message.trim() || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      await contributeToGroupNod({
        data: {
          groupId: group.id,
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
          replaceExisting: rewriting || undefined,
        },
      })
      navigate({ to: '/groups/$groupId', params: { groupId: group.id } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit contribution')
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit = message.trim().length > 0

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
        <Link to="/groups/$groupId" params={{ groupId: group.id }}>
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
            {rewriting ? 'Rewrite your card' : 'Take your seat'}
          </h1>
          {recipientName && (
            <p className="truncate text-xs text-[var(--gather-ink-soft)]">
              For {recipientName}
            </p>
          )}
        </div>
      </div>

      {/* Single focus: the card, then what goes on it */}
      <div className="mx-auto w-full max-w-xl flex-1 px-4 pb-28 pt-6 md:pb-8">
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

          {group.giftMode === 'individual' && (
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

          {group.giftMode === 'collective' && collectiveGift && (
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

              {group.collectiveGiftTarget && group.collectiveGiftTarget > 0 && (
                <div className="mt-2">
                  <div className="flex items-baseline justify-between text-xs text-muted-foreground">
                    <span>{formatPrice(String(totalPledged), 'NGN')} pledged</span>
                    <span>of {formatPrice(String(group.collectiveGiftTarget), 'NGN')}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-brand transition-all"
                      style={{ width: `${Math.min(100, (totalPledged / group.collectiveGiftTarget) * 100)}%` }}
                    />
                  </div>
                </div>
              )}
              {!group.collectiveGiftTarget && totalPledged > 0 && (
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

      {/* Sticky submit */}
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
