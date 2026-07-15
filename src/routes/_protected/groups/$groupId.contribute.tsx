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

export const Route = createFileRoute(
  '/_protected/groups/$groupId/contribute',
)({
  loader: async ({ params }) => {
    const [groupData, assets] = await Promise.all([
      getGroupNodForContribute({ data: params.groupId }),
      getActiveAssets(),
    ])
    return { ...groupData, ...assets }
  },
  component: ContributePage,
})

function ContributePage() {
  const { group, recipientName, collectiveGift, totalPledged, lockedBackground, lockedSwatch: lockedSwatchData, backgrounds, swatches, fonts: fontList } =
    Route.useLoaderData()
  const navigate = useNavigate()

  const themeLocked = group.themeLocked ?? false

  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState('')
  const [selectedBg, setSelectedBg] = useState<Background | null>(themeLocked && lockedBackground ? lockedBackground as Background : null)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(themeLocked && lockedSwatchData ? lockedSwatchData as Swatch : null)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(null)

  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const [audioDuration, setAudioDuration] = useState<number | null>(null)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showPreview, setShowPreview] = useState(false)

  const [selectedGift, setSelectedGift] = useState<{ id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string } | null>(null)
  const [giftPickerOpen, setGiftPickerOpen] = useState(false)
  const [giftProducts, setGiftProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loadingGifts, setLoadingGifts] = useState(false)
  const [chipInAmount, setChipInAmount] = useState('')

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
          customization: {
            backgroundId: selectedBg?.id,
            swatchId: selectedSwatch?.id,
            fontId: selectedFont?.id,
          },
        },
      })
      navigate({ to: '/groups/$groupId', params: { groupId: group.id } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit contribution')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4 md:px-6">
        <div className="flex items-center gap-3 md:gap-4">
          <Link to="/groups/$groupId" params={{ groupId: group.id }}>
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <ArrowLeft className="size-3.5" />
              <span className="hidden sm:inline">Go back</span>
            </Button>
          </Link>

          <div>
            <h1 className="font-heading text-base font-normal tracking-tight text-foreground md:text-lg">
              Contribute to group nod
            </h1>
            {recipientName && (
              <p className="text-xs text-muted-foreground">
                For {recipientName}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {error && (
            <span className="hidden text-xs text-destructive md:inline">{error}</span>
          )}
          <Button
            variant={message.trim() ? 'brand' : 'outline'}
            size="sm"
            onClick={handleSubmit}
            disabled={!message.trim() || submitting}
            className={cn(
              'hidden h-9 rounded-full px-5 text-sm font-medium md:flex',
              (!message.trim() || submitting) && 'cursor-default opacity-60',
            )}
          >
            {submitting ? (
              <>
                <Spinner size="sm" className="mr-1.5" />
                Submitting...
              </>
            ) : (
              'Submit contribution'
            )}
          </Button>
        </div>
      </div>

      {/* Mobile error */}
      {error && (
        <div className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-xs text-destructive md:hidden">
          {error}
        </div>
      )}

      {/* Two-column layout (stacks on mobile) */}
      <div className="flex flex-1 flex-col overflow-hidden md:flex-row">
        {/* Left pane — form */}
        <div
          className={cn(
            'flex shrink-0 flex-col overflow-y-auto px-4 py-5 md:w-[44%] md:px-8 md:py-7',
            showPreview && 'hidden md:flex',
          )}
        >
          <div className="rounded-2xl border border-border bg-white p-5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-foreground">
                Write your message
              </label>
              <span className="text-xs tabular-nums text-muted-foreground">
                {message.length}/3000
              </span>
            </div>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={3000}
              placeholder={
                recipientName
                  ? `Write your message for ${recipientName}...`
                  : 'Enter your message'
              }
              rows={8}
              className="mt-3 w-full resize-none rounded-lg border border-border bg-transparent p-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
            />

            {/* Writing prompts */}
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
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="mt-4 text-center text-sm font-medium text-brand underline-offset-2 hover:underline md:hidden"
          >
            Preview your card
          </button>
        </div>

        {/* Right pane — live preview */}
        <div
          className={cn(
            'flex flex-1 flex-col items-center justify-center overflow-hidden bg-muted/40 p-4 md:p-5',
            !showPreview && 'hidden md:flex',
          )}
        >
          {showPreview && (
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              className="mb-3 self-start text-sm font-medium text-brand underline-offset-2 hover:underline md:hidden"
            >
              Back to form
            </button>
          )}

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
          />
        </div>
      </div>

      {/* Mobile fixed submit bar */}
      <div className="flex shrink-0 items-center justify-between border-t border-border bg-white px-4 py-3 md:hidden">
        <Button
          variant={message.trim() ? 'brand' : 'outline'}
          onClick={handleSubmit}
          disabled={!message.trim() || submitting}
          className={cn(
            'h-11 w-full rounded-full text-sm font-medium',
            (!message.trim() || submitting) && 'cursor-default opacity-60',
          )}
        >
          {submitting ? (
            <>
              <Spinner size="sm" className="mr-1.5" />
              Submitting...
            </>
          ) : (
            'Submit contribution'
          )}
        </Button>
      </div>
    </div>
  )
}
