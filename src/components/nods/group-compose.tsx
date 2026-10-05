import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Copy, Gift, Heart, ImagePlus, MessageSquare, Mic, Palette, X } from 'lucide-react'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadContributionAudio, uploadContributionPhoto } from '@/lib/upload.functions'
import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { getOccasion, type OccasionKey } from '@/lib/occasions'
import { formatDuration } from '@/lib/group-checklist'
import { signedLine } from '@/lib/group-invite-public'
import { groupShareMessage, whatsappShareUrl } from '@/lib/group-invite-links'
import { cn, formatPrice } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { AudioRecorder, AudioUploadingIndicator } from './audio-recorder'
import { CardPreview } from './card-preview'
import { cardBackgroundStyle } from './card-styles'
import { CustomizationToolbar } from './customization-toolbar'
import { WritingPrompts } from './writing-prompts'
import type { AppFont, Background, Swatch } from './nod-editor.types'

type ShopGift = { id: string; name: string; primaryImageUrl: string | null; basePrice: string; salePrice: string | null; currencyCode: string }

/** A card already on file, reopened for editing (B9 / decision 7). */
export type ComposeExistingCard = {
  messageBody: string
  audioUrl: string | null
  audioDurationSecs: number | null
  backgroundId: string | null
  swatchId: string | null
  fontId: string | null
  photoUrl: string | null
  chipInAmount: number | null
  isAnonymous: boolean
  ownGiftNote: string | null
  gift: ShopGift | null
}

export type ComposeGroup = {
  occasion: OccasionKey | null
  recipientName: string | null
  inviteCode: string
  themeLocked: boolean
  lockedBackground: Background | null
  lockedSwatch: Swatch | null
  giftMode: string
  /** Shop product the group chips in on. */
  collectiveGift: { name: string; basePrice: string; salePrice: string | null; imageUrl: string | null } | null
  /** "Your own idea" gifts (B4). */
  customGiftItems: { name: string; price: number; imageUrl?: string }[] | null
  fundingAccountDetails: string | null
  collectiveGiftTarget: number | null
  totalPledged: number
}

export type ComposePayload = {
  contributorName?: string
  contributorEmail?: string
  messageBody: string
  photoUrl?: string
  audioUrl?: string
  audioDurationSecs?: number
  giftProductId?: string
  chipInAmount?: number
  isAnonymous: boolean
  ownGiftNote?: string
  customization: { backgroundId?: string; swatchId?: string; fontId?: string }
}

export type ComposeRoom = { signerNames: string[]; signedCount: number }

type Extra = 'voice' | 'photo' | 'style' | 'gift'

const QUICK_AMOUNTS = [2000, 5000, 10000]

const inputClass =
  'w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-2.5 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40'

/**
 * The one compose form for signing a group card (F5), used by the guest route
 * (`/group/$inviteCode/contribute`) and the signed-in route
 * (`/groups/$groupId/contribute`). Routes pass their loader data, how to
 * submit, and the links for after signing; everything else lives here.
 */
export function GroupCompose({
  group,
  backgrounds,
  swatches,
  fonts,
  guest,
  signerName,
  existingCard,
  backLink,
  submit,
  onSigned,
  afterSign,
}: {
  group: ComposeGroup
  backgrounds: Background[]
  swatches: Swatch[]
  fonts: AppFont[]
  /** Guests type their name (prefilled from their invite) and may leave an email. */
  guest?: { name: string; email: string }
  /** Signed-in people sign as themselves. */
  signerName?: string
  existingCard: ComposeExistingCard | null
  backLink: React.ReactNode
  submit: (payload: ComposePayload) => Promise<{ room: ComposeRoom }>
  /** Skip the after-signing screen (the organizer goes straight back to the dashboard). */
  onSigned?: () => void
  /** "Edit my card" / "Go to the card" actions on the after-signing screen. */
  afterSign: (signed: { email: string | null }) => React.ReactNode
}) {
  const editing = !!existingCard
  const name = group.recipientName
  const [contributorName, setContributorName] = useState(guest?.name ?? '')
  const [contributorEmail, setContributorEmail] = useState(guest?.email ?? '')
  const [showEmail, setShowEmail] = useState(!!guest?.email)
  const [message, setMessage] = useState(existingCard?.messageBody ?? '')

  const [selectedBg, setSelectedBg] = useState<Background | null>(
    group.themeLocked && group.lockedBackground
      ? group.lockedBackground
      : (backgrounds.find((b) => b.id === existingCard?.backgroundId) ?? null),
  )
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(
    group.themeLocked && group.lockedSwatch
      ? group.lockedSwatch
      : (swatches.find((s) => s.id === existingCard?.swatchId) ?? null),
  )
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(fonts.find((f) => f.id === existingCard?.fontId) ?? null)

  const [photoUrl, setPhotoUrl] = useState<string | null>(existingCard?.photoUrl ?? null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(existingCard?.audioUrl ?? null)
  const [audioDuration, setAudioDuration] = useState<number | null>(existingCard?.audioDurationSecs ?? null)
  const [uploadingAudio, setUploadingAudio] = useState(false)

  const [chipIn, setChipIn] = useState(existingCard?.chipInAmount ? String(existingCard.chipInAmount) : '')
  const [showName, setShowName] = useState(!(existingCard?.isAnonymous ?? false))
  const [selectedGift, setSelectedGift] = useState<ShopGift | null>(existingCard?.gift ?? null)
  const [ownGiftNote, setOwnGiftNote] = useState(existingCard?.ownGiftNote ?? '')

  const [open, setOpen] = useState<Extra | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [room, setRoom] = useState<ComposeRoom | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useLoadFonts(fonts)

  // The sign button is pinned to the bottom of the screen. Keep scrolled-to and
  // focused controls clear of it (WCAG 2.4.11), and bring an opened extra into view.
  useEffect(() => {
    const root = document.documentElement
    const before = root.style.scrollPaddingBottom
    root.style.scrollPaddingBottom = '96px'
    return () => {
      root.style.scrollPaddingBottom = before
    }
  }, [])
  useEffect(() => {
    if (open) panelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [open])

  const collective = group.giftMode === 'collective' && (!!group.collectiveGift || !!group.customGiftItems?.length)
  const individual = group.giftMode === 'individual'
  const canSubmit = message.trim().length > 0 && (!guest || contributorName.trim().length > 0) && !uploadingAudio && !uploadingPhoto

  const upload = async (file: Blob, filename: string, fn: typeof uploadContributionPhoto) => {
    const formData = new FormData()
    formData.append('file', file, filename)
    if (guest) formData.append('inviteCode', group.inviteCode)
    return fn({ data: formData })
  }

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setUploadingPhoto(true)
    try {
      setPhotoUrl((await upload(file, file.name, uploadContributionPhoto)).publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload the photo')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleAudio = async (blob: Blob, durationSecs: number) => {
    setError(null)
    setUploadingAudio(true)
    setAudioDuration(durationSecs)
    try {
      setAudioUrl((await upload(blob, 'recording.webm', uploadContributionAudio)).publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload the voice note')
      setAudioDuration(null)
    } finally {
      setUploadingAudio(false)
    }
  }

  const handleSubmit = async () => {
    if (!canSubmit || submitting) return
    setError(null)
    setSubmitting(true)
    const amount = Math.round(Number(chipIn))
    try {
      const result = await submit({
        ...(guest
          ? { contributorName: contributorName.trim(), contributorEmail: contributorEmail.trim() || undefined }
          : {}),
        messageBody: message,
        photoUrl: photoUrl ?? undefined,
        audioUrl: audioUrl ?? undefined,
        audioDurationSecs: audioDuration ?? undefined,
        giftProductId: individual ? selectedGift?.id : undefined,
        ownGiftNote: individual && !selectedGift ? ownGiftNote.trim() || undefined : undefined,
        chipInAmount: collective && amount > 0 ? amount : undefined,
        isAnonymous: !showName,
        customization: { backgroundId: selectedBg?.id, swatchId: selectedSwatch?.id, fontId: selectedFont?.id },
      })
      if (onSigned) onSigned()
      else setRoom(result.room)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign the card')
      setSubmitting(false)
    }
  }

  if (room) {
    return (
      <SignedScreen
        group={group}
        message={message}
        bgStyle={cardBackgroundStyle(selectedBg)}
        font={selectedFont}
        room={room}
        edited={editing}
        afterSign={afterSign({ email: guest ? contributorEmail.trim() || null : null })}
      />
    )
  }

  // What each extra shows on its chip once it's filled in.
  const chipNote: Partial<Record<Extra, string>> = {
    voice: audioDuration ? formatDuration(audioDuration) : undefined,
    photo: photoUrl ? 'Added' : undefined,
    style: selectedBg || selectedSwatch || selectedFont ? 'Set' : undefined,
    gift: collective
      ? Number(chipIn) > 0
        ? formatPrice(String(Math.round(Number(chipIn))), 'NGN')
        : undefined
      : selectedGift
        ? selectedGift.name
        : ownGiftNote.trim()
          ? 'Added'
          : undefined,
  }
  const extras: { key: Extra; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'voice', label: 'Voice', icon: Mic },
    { key: 'photo', label: 'Photo', icon: ImagePlus },
    ...(group.themeLocked ? [] : [{ key: 'style' as const, label: 'Style', icon: Palette }]),
    ...(collective ? [{ key: 'gift' as const, label: 'Chip in', icon: Gift }] : []),
    ...(individual ? [{ key: 'gift' as const, label: 'Gift', icon: Gift }] : []),
  ]

  return (
    <div
      className="gathering-surface flex min-h-screen flex-col"
      data-occasion={group.occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        {backLink}
        <h1 className="min-w-0 truncate font-heading text-base font-normal tracking-tight text-[var(--gather-ink)] md:text-lg">
          {editing ? 'Edit your card' : name ? `Sign ${name}’s card` : 'Sign the card'}
        </h1>
      </header>

      <main className="mx-auto w-full max-w-xl flex-1 space-y-5 px-4 pb-28 pt-6 md:pb-10">
        <div className="h-[260px] w-full sm:h-[300px]">
          <CardPreview
            message={message}
            backgrounds={backgrounds}
            swatches={swatches}
            fonts={fonts}
            selectedBg={selectedBg}
            selectedSwatch={selectedSwatch}
            selectedFont={selectedFont}
            onBgChange={setSelectedBg}
            onSwatchChange={setSelectedSwatch}
            onFontChange={setSelectedFont}
            themeLocked={group.themeLocked}
            audioUrl={audioUrl}
            audioDuration={audioDuration}
            hideToolbar
          />
        </div>

        {/* Name first (F4) */}
        {guest ? (
          <section>
            <label htmlFor="compose-name" className="text-sm font-medium text-[var(--gather-ink)]">
              Your name
            </label>
            <input
              id="compose-name"
              type="text"
              value={contributorName}
              onChange={(e) => setContributorName(e.target.value)}
              placeholder="Enter your name"
              maxLength={255}
              className={cn(inputClass, 'mt-2')}
            />
            {showEmail ? (
              <input
                type="email"
                aria-label="Your email (optional)"
                value={contributorEmail}
                onChange={(e) => setContributorEmail(e.target.value)}
                placeholder="Get notified when they read your message"
                className={cn(inputClass, 'mt-2')}
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowEmail(true)}
                className="mt-2 text-xs font-medium text-[var(--gather-ink-soft)] underline-offset-2 hover:text-[var(--gather-ink)] hover:underline"
              >
                Add your email to hear when {name ?? 'they'} opens it
              </button>
            )}
          </section>
        ) : (
          signerName && <p className="text-sm text-[var(--gather-ink-soft)]">Signing as {signerName}</p>
        )}

        {/* The message */}
        <section>
          <div className="flex items-baseline justify-between">
            <label htmlFor="compose-message" className="text-sm font-medium text-[var(--gather-ink)]">
              Your message
            </label>
            <span className="text-xs tabular-nums text-[var(--gather-ink-soft)]">{message.length}/3000</span>
          </div>
          <Textarea
            id="compose-message"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={3000}
            placeholder={name ? `Write your message for ${name}...` : 'Write your message...'}
            rows={6}
            className="mt-2 resize-none border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-3 text-[var(--gather-ink)]"
          />
          {message.length === 0 && <WritingPrompts recipientName={name} onSelect={setMessage} />}
        </section>

        {/* Extras as chips that open in place */}
        <section aria-label="Add to your card">
          <div className="flex flex-wrap gap-2">
            {extras.map(({ key, label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                aria-expanded={open === key}
                onClick={() => setOpen((o) => (o === key ? null : key))}
                className={cn(
                  'flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors',
                  open === key
                    ? 'border-[var(--gather-accent)] bg-[var(--gather-accent)]/10 text-[var(--gather-ink)]'
                    : 'border-[var(--gather-seat-dim)] bg-[var(--gather-card)] text-[var(--gather-ink-soft)] hover:border-[var(--gather-accent)]/50',
                )}
              >
                <Icon className="size-4" />
                {label}
                {chipNote[key] && (
                  <span className="flex max-w-28 items-center gap-1 truncate text-xs font-medium text-[var(--gather-accent)]">
                    <Check className="size-3 shrink-0" />
                    {chipNote[key]}
                  </span>
                )}
              </button>
            ))}
          </div>

          {open && (
            <div ref={panelRef} className="mt-3 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-4">
              {open === 'voice' &&
                (uploadingAudio ? (
                  <AudioUploadingIndicator />
                ) : (
                  <AudioRecorder
                    audioUrl={audioUrl}
                    audioDuration={audioDuration}
                    onRecorded={handleAudio}
                    onClear={() => {
                      setAudioUrl(null)
                      setAudioDuration(null)
                    }}
                  />
                ))}

              {open === 'photo' &&
                (photoUrl ? (
                  <div className="relative inline-block">
                    <img src={photoUrl} alt="Your photo" className="h-28 w-auto rounded-lg object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotoUrl(null)}
                      aria-label="Remove photo"
                      className="absolute -right-2 -top-2 flex size-6 items-center justify-center rounded-full bg-[var(--gather-ink)] text-white"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <label className="flex h-20 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[var(--gather-seat-dim)] text-sm text-[var(--gather-ink-soft)] transition-colors hover:border-[var(--gather-accent)]/50">
                    {uploadingPhoto ? <Spinner size="sm" /> : <><ImagePlus className="size-4" />Upload a photo</>}
                    <input type="file" accept="image/*" onChange={handlePhoto} disabled={uploadingPhoto} className="sr-only" />
                  </label>
                ))}

              {open === 'style' && (
                <div className="rounded-xl" style={cardBackgroundStyle(selectedBg)}>
                  <CustomizationToolbar
                    backgrounds={backgrounds}
                    swatches={swatches}
                    fonts={fonts}
                    selectedBg={selectedBg}
                    selectedSwatch={selectedSwatch}
                    selectedFont={selectedFont}
                    onBgChange={setSelectedBg}
                    onSwatchChange={setSelectedSwatch}
                    onFontChange={setSelectedFont}
                    themeLocked={group.themeLocked}
                  />
                </div>
              )}

              {open === 'gift' && collective && (
                <ChipInPanel group={group} amount={chipIn} onAmount={setChipIn} showName={showName} onShowName={setShowName} />
              )}

              {open === 'gift' && individual && (
                <OwnGiftPanel
                  selected={selectedGift}
                  onSelect={setSelectedGift}
                  note={ownGiftNote}
                  onNote={setOwnGiftNote}
                  onError={setError}
                />
              )}
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="text-center text-sm text-destructive">
            {error}
          </p>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/90 px-4 py-3 backdrop-blur-sm md:sticky">
        <div className="mx-auto max-w-xl">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit || submitting}
            className="flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--gather-accent)] text-sm font-semibold text-white shadow-[0_8px_24px_-6px_var(--gather-glow)] transition-all hover:brightness-105 disabled:cursor-default disabled:opacity-60"
          >
            {submitting ? <Spinner size="sm" /> : editing ? 'Save my card' : 'Sign the card'}
          </button>
        </div>
      </div>
    </div>
  )
}

// --- Chip in (B4): shop gifts and "your own idea" alike ---------------------------

function ChipInPanel({
  group,
  amount,
  onAmount,
  showName,
  onShowName,
}: {
  group: ComposeGroup
  amount: string
  onAmount: (v: string) => void
  showName: boolean
  onShowName: (v: boolean) => void
}) {
  const [other, setOther] = useState(!!amount && !QUICK_AMOUNTS.includes(Number(amount)))
  const [copied, setCopied] = useState(false)
  const shop = group.collectiveGift
  const items = group.customGiftItems ?? []
  const itemName = shop?.name ?? items[0]?.name ?? 'The gift'
  const more = !shop && items.length > 1 ? ` + ${items.length - 1} more` : ''
  const image = shop?.imageUrl ?? items[0]?.imageUrl ?? null
  const target = group.collectiveGiftTarget
  const account = group.fundingAccountDetails?.trim() || null

  const copyAccount = async () => {
    if (!account) return
    try {
      await navigator.clipboard.writeText(account)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the details stay on screen to copy by hand.
    }
  }

  const amountButton = (selected: boolean) =>
    cn(
      'h-9 rounded-full border px-3.5 text-sm font-medium transition-colors',
      selected
        ? 'border-[var(--gather-accent)] bg-[var(--gather-accent)] text-white'
        : 'border-[var(--gather-seat-dim)] text-[var(--gather-ink)] hover:border-[var(--gather-accent)]/50',
    )

  return (
    <div className="space-y-4" data-testid="chip-in">
      <div className="flex items-center gap-3">
        {image ? (
          <img src={image} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[var(--gather-accent)]/10 text-[var(--gather-accent)]">
            <Gift className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-[var(--gather-ink)]">
            {itemName}
            {more}
          </p>
          <p className="text-xs text-[var(--gather-ink-soft)]">
            {formatPrice(String(group.totalPledged), 'NGN')}
            {target ? ` of ${formatPrice(String(target), 'NGN')}` : ''} pledged
          </p>
        </div>
      </div>
      {target && target > 0 ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--gather-seat-dim)]">
          <div
            className="h-full rounded-full bg-[var(--gather-accent)]"
            style={{ width: `${Math.min(100, (group.totalPledged / target) * 100)}%` }}
          />
        </div>
      ) : null}

      <fieldset>
        <legend className="text-sm font-medium text-[var(--gather-ink)]">How much will you put in?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {QUICK_AMOUNTS.map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={!other && Number(amount) === a}
              onClick={() => {
                setOther(false)
                onAmount(Number(amount) === a && !other ? '' : String(a))
              }}
              className={amountButton(!other && Number(amount) === a)}
            >
              {formatPrice(String(a), 'NGN')}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={other}
            onClick={() => {
              setOther(true)
              onAmount('')
            }}
            className={amountButton(other)}
          >
            Other
          </button>
        </div>
        {other && (
          <input
            type="number"
            inputMode="numeric"
            min="1"
            step="1"
            aria-label="Amount in naira"
            value={amount}
            onChange={(e) => onAmount(e.target.value)}
            placeholder="Amount"
            autoFocus
            className={cn(inputClass, 'mt-2')}
          />
        )}
      </fieldset>

      {account && (
        <div className="rounded-xl border border-[var(--gather-seat-dim)] p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-[var(--gather-ink)]">Where to send your pledge</p>
            <button
              type="button"
              onClick={copyAccount}
              className="flex items-center gap-1 text-xs font-medium text-[var(--gather-accent)] hover:underline"
            >
              {copied ? <><Check className="size-3.5" />Copied</> : <><Copy className="size-3.5" />Copy</>}
            </button>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-[var(--gather-ink)]" data-testid="funding-account">
            {account}
          </p>
        </div>
      )}
      <p className="text-xs text-[var(--gather-ink-soft)]">
        Pledges, not payments: nothing is charged here.{account ? ' Send it yourself using the details above.' : ''}
      </p>

      <label className="flex items-start justify-between gap-3">
        <span>
          <span className="block text-xs font-medium text-[var(--gather-ink)]">Show my name with my pledge</span>
          <span className="block text-[11px] text-[var(--gather-ink-soft)]">Off shows it as “Anonymous”. The organizer still sees it was you.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={showName}
          onChange={(e) => onShowName(e.target.checked)}
          className="mt-0.5 size-4 accent-[var(--gather-accent)]"
        />
      </label>
    </div>
  )
}

// --- Everyone brings their own: a shop gift or "something else" (decision 2) -----

function OwnGiftPanel({
  selected,
  onSelect,
  note,
  onNote,
  onError,
}: {
  selected: ShopGift | null
  onSelect: (g: ShopGift | null) => void
  note: string
  onNote: (v: string) => void
  onError: (e: string) => void
}) {
  const [tab, setTab] = useState<'shop' | 'other'>(note && !selected ? 'other' : 'shop')
  const [products, setProducts] = useState<Awaited<ReturnType<typeof getShopProducts>> | null>(null)
  const [loading, setLoading] = useState(false)

  const loadProducts = async () => {
    if (products || loading) return
    setLoading(true)
    try {
      setProducts(await getShopProducts({ data: {} }))
    } catch {
      onError('Failed to load gifts')
    } finally {
      setLoading(false)
    }
  }

  const tabClass = (on: boolean) =>
    cn(
      'flex-1 rounded-full py-1.5 text-sm font-medium transition-colors',
      on ? 'bg-[var(--gather-card)] text-[var(--gather-ink)] shadow-sm' : 'text-[var(--gather-ink-soft)]',
    )

  return (
    <div className="space-y-3">
      <div role="tablist" className="flex rounded-full bg-[var(--gather-ink)]/5 p-1">
        <button type="button" role="tab" aria-selected={tab === 'shop'} className={tabClass(tab === 'shop')} onClick={() => setTab('shop')}>
          From the shop
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'other'}
          className={tabClass(tab === 'other')}
          onClick={() => {
            setTab('other')
            onSelect(null)
          }}
        >
          Something else
        </button>
      </div>

      {tab === 'other' ? (
        <div>
          <Textarea
            aria-label="Your gift"
            value={note}
            onChange={(e) => onNote(e.target.value.slice(0, 280))}
            placeholder="e.g. I’m taking her to lunch on Friday"
            rows={3}
            className="resize-none border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-3 text-[var(--gather-ink)]"
          />
          <p className="mt-1 text-right text-xs tabular-nums text-[var(--gather-ink-soft)]">{note.length}/280</p>
        </div>
      ) : selected ? (
        <div className="flex items-center gap-3 rounded-xl border border-[var(--gather-seat-dim)] p-3">
          {selected.primaryImageUrl && <img src={selected.primaryImageUrl} alt="" className="size-12 rounded-md object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--gather-ink)]">{selected.name}</p>
            <p className="text-xs text-[var(--gather-ink-soft)]">
              {formatPrice(selected.salePrice ?? selected.basePrice, selected.currencyCode)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label="Remove gift"
            className="rounded-full p-1 text-[var(--gather-ink-soft)] hover:text-[var(--gather-ink)]"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : products === null ? (
        <button
          type="button"
          onClick={loadProducts}
          className="w-full rounded-xl border border-dashed border-[var(--gather-seat-dim)] px-4 py-3 text-sm text-[var(--gather-ink-soft)] transition-colors hover:border-[var(--gather-accent)]/50"
        >
          {loading ? <Spinner size="sm" /> : 'Browse gifts'}
        </button>
      ) : products.length === 0 ? (
        <p className="py-3 text-center text-sm text-[var(--gather-ink-soft)]">No gifts available right now.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                onSelect({
                  id: p.id,
                  name: p.name,
                  primaryImageUrl: p.primaryImageUrl,
                  basePrice: p.basePrice,
                  salePrice: p.salePrice,
                  currencyCode: p.currencyCode,
                })
              }
              className="flex flex-col gap-1.5 rounded-xl border border-[var(--gather-seat-dim)] p-2 text-left transition-colors hover:border-[var(--gather-accent)]/50"
            >
              {p.primaryImageUrl ? (
                <img src={p.primaryImageUrl} alt="" className="aspect-square w-full rounded-lg object-cover" />
              ) : (
                <span className="flex aspect-square w-full items-center justify-center rounded-lg bg-[var(--gather-ink)]/5">
                  <Gift className="size-6 text-[var(--gather-ink-soft)]" />
                </span>
              )}
              <span className="truncate text-xs font-medium text-[var(--gather-ink)]">{p.name}</span>
              <span className="text-xs text-[var(--gather-ink-soft)]">{formatPrice(p.salePrice ?? p.basePrice, p.currencyCode)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// --- After signing: not a dead end (F8) ---------------------------------------------

function SignedScreen({
  group,
  message,
  bgStyle,
  font,
  room,
  edited,
  afterSign,
}: {
  group: ComposeGroup
  message: string
  bgStyle: React.CSSProperties
  font: AppFont | null
  room: ComposeRoom
  edited: boolean
  afterSign: React.ReactNode
}) {
  const [copied, setCopied] = useState(false)
  const occ = getOccasion(group.occasion)
  const name = group.recipientName
  const inviteUrl = typeof window === 'undefined' ? '' : `${window.location.origin}/group/${group.inviteCode}`
  const message_ = groupShareMessage({ recipientName: name, inviteUrl })
  const line = signedLine(room.signerNames, room.signedCount)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the WhatsApp button still shares the link.
    }
  }

  return (
    <div
      className="gathering-surface flex min-h-screen flex-col items-center px-4 py-12"
      data-occasion={group.occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <div className="flex w-full max-w-md flex-col items-center text-center">
        {/* Your card, in the room */}
        <div
          className="gather-animate-card relative flex aspect-[4/5] w-44 flex-col justify-end overflow-hidden rounded-2xl p-2 shadow-[0_16px_40px_rgba(30,26,23,0.14)]"
          style={bgStyle}
          data-testid="signed-card"
        >
          <div className="rounded-lg bg-[var(--gather-card)]/92 p-2.5 text-left">
            <p
              className="line-clamp-4 text-xs leading-snug text-[var(--gather-ink)]"
              style={font ? { fontFamily: font.familyName } : undefined}
            >
              {message}
            </p>
          </div>
        </div>

        <h1 className="mt-8 font-heading text-3xl font-normal tracking-tight text-[var(--gather-ink)]">
          {edited ? 'Your card is updated' : 'Your card is in'}
        </h1>
        <p className="mt-2 text-sm text-[var(--gather-ink-soft)]">
          {line ? `${line}. ` : ''}
          {name ? `${name} sees every card when it’s sent.` : 'Everyone’s cards are sent together.'}
        </p>

        <section className="mt-8 w-full rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] p-5 text-left">
          <p className="text-sm font-medium text-[var(--gather-ink)]">Know someone who should sign?</p>
          <p className="mt-0.5 text-xs text-[var(--gather-ink-soft)]">Share the link. No account needed.</p>
          <div className="mt-3 flex gap-2">
            <a
              href={whatsappShareUrl(message_)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white hover:opacity-90"
            >
              <MessageSquare className="size-4" />
              WhatsApp
            </a>
            <button
              type="button"
              onClick={copy}
              className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--gather-seat-dim)] text-sm font-medium text-[var(--gather-ink)]"
            >
              {copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy link</>}
            </button>
          </div>
        </section>

        <div className="mt-6 flex flex-col items-center gap-3">{afterSign}</div>

        <p className="mt-10 flex items-center gap-1.5 text-xs text-[var(--gather-ink-soft)]">
          {occ ? `${occ.emoji} ` : ''}Made with <Heart className="size-3 fill-current text-[var(--gather-accent)]" /> on Thirdnod
        </p>
      </div>
    </div>
  )
}

/** The header's back link, styled the same on both routes. */
export function ComposeBackLabel() {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--gather-seat-dim)] px-3.5 text-xs font-medium text-[var(--gather-ink)]">
      <ArrowLeft className="size-3.5" />
      <span className="hidden sm:inline">Go back</span>
    </span>
  )
}
