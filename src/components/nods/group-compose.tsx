import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Copy, Gift, ImagePlus, MessageCircle, Mic, Palette, X } from 'lucide-react'
import { getShopProducts } from '@/lib/shop.functions'
import { uploadContributionAudio, uploadContributionPhoto } from '@/lib/upload.functions'
import { useEarlyTyping } from '@/lib/hooks/use-early-typing'
import { useLoadFonts } from '@/lib/hooks/use-load-fonts'
import type { GroupCoverData } from '@/lib/group-cover'
import { giftLabel } from '@/lib/group-gift-payload'
import type { OccasionKey } from '@/lib/occasions'
import { formatDuration } from '@/lib/group-checklist'
import { signedLine } from '@/lib/group-invite-public'
import { groupShareMessage, whatsappShareUrl } from '@/lib/group-invite-links'
import { cn, formatPrice } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { AudioRecorder, AudioUploadingIndicator } from './audio-recorder'
import { paperInk } from '@/components/pinboard/design'
import { cardBackgroundStyle, cardPaperStyle } from './card-styles'
import { OptionGroup } from './composer/theme-picker'
import { NodCover } from './group-cover'
import { flow } from './group-flow'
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
  title: string | null
  cover: GroupCoverData | null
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

const STARTERS = ['I’ll never forget when', 'Thank you for', 'What I’ll always remember is']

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
  const messageRef = useRef<HTMLTextAreaElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  useEarlyTyping(messageRef, message, setMessage)
  useEarlyTyping(nameRef, contributorName, setContributorName)

  useLoadFonts(fonts)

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
      setError(err instanceof Error ? err.message : 'Failed to sign the nod')
      setSubmitting(false)
    }
  }

  if (room) {
    return (
      <SignedScreen
        group={group}
        message={message}
        paper={selectedSwatch}
        font={selectedFont}
        signer={(guest ? contributorName : (signerName ?? '')).trim()}
        pledged={collective ? Math.round(Number(chipIn)) || 0 : 0}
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

  const ink = paperInk(selectedSwatch).ink

  return (
    <main className="gathering-surface min-h-screen bg-gather-surface text-foreground" data-occasion={group.occasion ?? undefined}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col gap-4 px-5 pb-6 pt-3">
        <header className="flex items-center gap-3">
          {backLink}
          <h1 className="min-w-0 flex-1 truncate text-title-sm">
            {editing ? 'Edit your card' : name ? `Your card for ${name}` : 'Your card'}
          </h1>
          <span className="text-body tabular-nums text-gather-ink-soft">{message.length}/3000</span>
        </header>

        {/* The card itself: write on it, sign it. A chosen background frames the paper, as on the finished nod. */}
        <div className={cn('rounded-3xl', selectedBg && 'p-4')} style={selectedBg ? cardBackgroundStyle(selectedBg) : undefined}>
          <div
            className="flex min-h-[340px] flex-col gap-3.5 rounded-3xl border border-gather-seat-dim bg-card p-6 shadow-xl"
            style={{ ...cardPaperStyle(selectedSwatch, null), color: ink }}
          >
            {photoUrl && (
              <div className="relative">
                <img src={photoUrl} alt="Your photo" className="max-h-60 w-full rounded-2xl object-cover" />
                <button
                  type="button"
                  onClick={() => setPhotoUrl(null)}
                  aria-label="Remove photo"
                  className="absolute right-2 top-2 grid size-11 cursor-pointer place-items-center rounded-full bg-card text-foreground"
                >
                  <X aria-hidden="true" className="size-4.5" />
                </button>
              </div>
            )}
            <textarea
              ref={messageRef}
              aria-label="Your message"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={3000}
              placeholder={name ? `Write to ${name}…` : 'Write your message…'}
              rows={6}
              className="field-sizing-content min-h-44 w-full flex-1 resize-none bg-transparent text-title font-medium placeholder:text-current placeholder:opacity-75 focus:outline-none"
              style={selectedFont ? cardPaperStyle(null, selectedFont) : undefined}
            />
            {audioUrl && audioDuration != null && (
              <span className="inline-flex items-center gap-2 self-start rounded-full bg-white/90 px-3.5 py-2 text-body font-semibold text-foreground">
                <Mic aria-hidden="true" className="size-4" />
                {formatDuration(audioDuration)}
              </span>
            )}
            {guest ? (
              <label className="flex items-center gap-2 text-body-lg font-semibold">
                <span>From</span>
                <input
                  ref={nameRef}
                  type="text"
                  aria-label="From (your name)"
                  value={contributorName}
                  onChange={(e) => setContributorName(e.target.value)}
                  placeholder="Your name"
                  maxLength={255}
                  className="min-h-11 min-w-0 flex-1 border-b-[1.5px] border-current bg-transparent px-0.5 placeholder:text-current placeholder:opacity-75"
                />
              </label>
            ) : (
              signerName && <p className="text-body-lg font-semibold">From {signerName}</p>
            )}
          </div>
        </div>

        {message.length === 0 && (
          <div role="group" aria-label="Ways to start" className="flex flex-wrap gap-2">
            {STARTERS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setMessage(`${s} `)
                  messageRef.current?.focus()
                }}
                className="min-h-11 cursor-pointer rounded-xl bg-gather-surface-2 px-3.5 py-2 text-left text-body-lg font-semibold text-gather-ink"
              >
                {s}…
              </button>
            ))}
          </div>
        )}

        {/* Extras as chips that open in place */}
        <section aria-label="Add to your card" className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {extras.map(({ key, label, icon: Icon }) => (
              <button
                key={label}
                type="button"
                aria-expanded={open === key}
                onClick={() => setOpen((o) => (o === key ? null : key))}
                className={cn(
                  'inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-3.5 text-body-lg font-semibold text-gather-ink',
                  open === key ? 'border-gather-accent' : 'border-gather-seat-dim',
                  open === key || chipNote[key] ? 'bg-gather-surface-2' : 'bg-card',
                )}
              >
                <Icon aria-hidden="true" className="size-4.5 shrink-0" />
                <span className="truncate">{chipNote[key] ? `${label}: ${chipNote[key]}` : label}</span>
              </button>
            ))}
          </div>

          {open && (
            <div ref={panelRef} className="rounded-3xl border border-gather-seat-dim bg-card p-4.5">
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

              {open === 'photo' && (
                <label className="flex min-h-15 cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-muted-foreground/70 px-4 text-body-lg font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring">
                  {uploadingPhoto ? <Spinner size="sm" /> : <ImagePlus aria-hidden="true" className="size-5" />}
                  {uploadingPhoto ? 'Uploading…' : photoUrl ? 'Change photo' : 'Choose a photo'}
                  <input type="file" accept="image/*" onChange={handlePhoto} disabled={uploadingPhoto} className="sr-only" />
                </label>
              )}

              {open === 'style' && (
                <div className="space-y-5">
                  <OptionGroup
                    label="Paper"
                    options={swatches}
                    selected={selectedSwatch}
                    hasDefault={false}
                    onSelect={setSelectedSwatch}
                    tileStyle={(swatch) => cardPaperStyle(swatch, null)}
                  />
                  <OptionGroup
                    label="Background"
                    options={backgrounds}
                    selected={selectedBg}
                    hasDefault={false}
                    onSelect={setSelectedBg}
                    tileStyle={(bg) => (bg ? cardBackgroundStyle({ colorHex: bg.colorHex, fileUrl: bg.thumbnailUrl ?? bg.fileUrl }) : {})}
                  />
                  <OptionGroup
                    label="Font"
                    options={fonts}
                    selected={selectedFont}
                    hasDefault={false}
                    onSelect={setSelectedFont}
                    tileStyle={(font) => cardPaperStyle(null, font)}
                    sample="Aa"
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

        <div className="mt-auto flex flex-col gap-2">
          {guest &&
            (showEmail ? (
              <label className={flow.label}>
                <span>
                  Your email <span className={flow.optional}>(optional)</span>
                </span>
                <input
                  type="email"
                  value={contributorEmail}
                  onChange={(e) => setContributorEmail(e.target.value)}
                  placeholder={`Hear when ${name ?? 'they'} open${name ? 's' : ''} it`}
                  className={flow.input}
                />
              </label>
            ) : (
              <button
                type="button"
                onClick={() => setShowEmail(true)}
                className="min-h-11 cursor-pointer self-start text-body-lg font-semibold text-gather-accent"
              >
                Email me when {name ?? 'they'} open{name ? 's' : ''} it
              </button>
            ))}
          {error && (
            <p role="alert" className={flow.error}>
              {error}
            </p>
          )}
          <button type="button" onClick={handleSubmit} disabled={!canSubmit || submitting} className={cn(flow.primary, 'w-full')}>
            {submitting && <Spinner size="sm" />}
            {editing ? 'Save my card' : 'Sign the nod'}
          </button>
          {guest && message.trim() && !contributorName.trim() && (
            <p className="text-center text-body text-gather-ink-soft">Add your name to the card to sign it.</p>
          )}
        </div>
      </div>
    </main>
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
  const itemName = shop?.name ?? giftLabel(items) ?? 'The gift'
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
      'min-h-12 cursor-pointer rounded-xl border-[1.5px] text-body-lg font-semibold',
      selected ? 'border-gather-accent bg-gather-accent text-white' : 'border-gather-seat-dim bg-card text-foreground',
    )

  return (
    <div className="space-y-4" data-testid="chip-in">
      <div className="flex items-center gap-3">
        {image ? (
          <img src={image} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-gather-accent/10 text-gather-accent">
            <Gift className="size-5" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-body-lg font-semibold">
            {itemName}
          </p>
          <p className="text-body text-muted-foreground">
            {formatPrice(String(group.totalPledged), 'NGN')}
            {target ? ` of ${formatPrice(String(target), 'NGN')}` : ''} pledged
          </p>
        </div>
      </div>
      {target && target > 0 ? (
        <div className="h-2 overflow-hidden rounded-full bg-gather-seat-dim">
          <div
            className="h-full rounded-full bg-gather-accent"
            style={{ width: `${Math.min(100, (group.totalPledged / target) * 100)}%` }}
          />
        </div>
      ) : null}

      <fieldset>
        <legend className="text-body-lg font-semibold">How much will you put in?</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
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
            placeholder="Amount in ₦"
            autoFocus
            className={cn(flow.input, 'mt-2')}
          />
        )}
      </fieldset>

      {account && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-gather-surface py-2 pl-4 pr-2">
          <div className="min-w-0">
            <p className="text-body font-semibold text-gather-ink">Where to send your pledge</p>
            <p className="whitespace-pre-wrap break-words text-body-lg text-gather-ink" data-testid="funding-account">
              {account}
            </p>
          </div>
          <button type="button" onClick={copyAccount} className="min-h-11 shrink-0 cursor-pointer px-2.5 text-body-lg font-semibold text-gather-accent">
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      <p className="text-body text-muted-foreground">
        Pledges, not payments. Nothing is charged here.{account ? ' Send it yourself using the details above.' : ''}
      </p>

      <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-body-lg font-semibold">Show my name with my pledge</span>
          <span className="block text-body text-muted-foreground">Off shows it as “Anonymous”. The organizer still sees it was you.</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={showName}
          onChange={(e) => onShowName(e.target.checked)}
          className="size-6 shrink-0 accent-gather-accent"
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
      'flex-1 rounded-full py-1.5 text-body font-medium transition-colors',
      on ? 'bg-gather-card text-gather-ink shadow-sm' : 'text-gather-ink-soft',
    )

  return (
    <div className="space-y-3">
      <div role="tablist" className="flex rounded-full bg-gather-ink/5 p-1">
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
            className="resize-none border-gather-seat-dim bg-gather-card p-3 text-gather-ink"
          />
          <p className="mt-1 text-right text-caption tabular-nums text-gather-ink-soft">{note.length}/280</p>
        </div>
      ) : selected ? (
        <div className="flex items-center gap-3 rounded-xl border border-gather-seat-dim p-3">
          {selected.primaryImageUrl && <img src={selected.primaryImageUrl} alt="" className="size-12 rounded-md object-cover" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium text-gather-ink">{selected.name}</p>
            <p className="text-caption text-gather-ink-soft">
              {formatPrice(selected.salePrice ?? selected.basePrice, selected.currencyCode)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label="Remove gift"
            className="rounded-full p-1 text-gather-ink-soft hover:text-gather-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : products === null ? (
        <button
          type="button"
          onClick={loadProducts}
          className="w-full rounded-xl border border-dashed border-gather-seat-dim px-4 py-3 text-body text-gather-ink-soft transition-colors hover:border-gather-accent/50"
        >
          {loading ? <Spinner size="sm" /> : 'Browse gifts'}
        </button>
      ) : products.length === 0 ? (
        <p className="py-3 text-center text-body text-gather-ink-soft">No gifts available right now.</p>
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
              className="flex flex-col gap-1.5 rounded-xl border border-gather-seat-dim p-2 text-left transition-colors hover:border-gather-accent/50"
            >
              {p.primaryImageUrl ? (
                <img src={p.primaryImageUrl} alt="" className="aspect-square w-full rounded-lg object-cover" />
              ) : (
                <span className="flex aspect-square w-full items-center justify-center rounded-lg bg-gather-ink/5">
                  <Gift className="size-6 text-gather-ink-soft" />
                </span>
              )}
              <span className="truncate text-caption font-medium text-gather-ink">{p.name}</span>
              <span className="text-caption text-gather-ink-soft">{formatPrice(p.salePrice ?? p.basePrice, p.currencyCode)}</span>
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
  paper,
  font,
  signer,
  pledged,
  room,
  edited,
  afterSign,
}: {
  group: ComposeGroup
  message: string
  paper: Swatch | null
  font: AppFont | null
  signer: string
  pledged: number
  room: ComposeRoom
  edited: boolean
  afterSign: React.ReactNode
}) {
  const [copied, setCopied] = useState(false)
  const name = group.recipientName
  const inviteUrl = typeof window === 'undefined' ? '' : `${window.location.origin}/group/${group.inviteCode}`
  const shareMessage = groupShareMessage({ recipientName: name, inviteUrl })
  const line = signedLine(room.signerNames, room.signedCount)
  const account = group.fundingAccountDetails?.trim() || null

  useEffect(() => window.scrollTo({ top: 0 }), [])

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
    <main className="gathering-surface min-h-screen bg-gather-surface text-foreground" data-occasion={group.occasion ?? undefined}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col items-center justify-center gap-4 px-5 py-8 text-center">
        {/* Your card, on the nod */}
        <div aria-hidden="true" className="relative h-[270px] w-[300px] max-w-full">
          <div className="absolute left-0 top-0 w-44 -rotate-7">
            <NodCover occasion={group.occasion} cover={group.cover} recipientName={name ?? ''} title={group.title} />
          </div>
          <div
            className="gather-animate-card absolute bottom-0 right-0 h-49 w-[150px]"
            data-testid="signed-card"
          >
            <div
              className="flex size-full rotate-4 flex-col justify-between gap-2 rounded-2xl border border-gather-seat-dim bg-card p-4 text-left shadow-xl"
              style={{ ...cardPaperStyle(paper, null), color: paperInk(paper).ink }}
            >
              <span className="line-clamp-5 break-words text-body" style={font ? cardPaperStyle(null, font) : undefined}>
                {message}
              </span>
              <span className="truncate text-body font-bold">{signer}</span>
            </div>
          </div>
        </div>

        <h1 className="mt-2 text-balance text-headline">{edited ? 'Your card is updated' : 'It’s on the nod'}</h1>
        <p className="text-body-lg text-muted-foreground">
          {line ? `${line}. ` : ''}
          {name ? `${name} sees every card when it’s sent.` : 'Everyone’s cards are sent together.'}
        </p>
        {pledged > 0 && (
          <p className="whitespace-pre-wrap break-words text-body-lg text-gather-ink">
            You pledged {formatPrice(String(pledged), 'NGN')}.{account ? ` Send it to:\n${account}` : ''}
          </p>
        )}

        <section className="flex w-full flex-col gap-3 rounded-3xl bg-card p-5 text-left">
          <h2 className="text-title-sm">Know someone who should sign?</h2>
          <div className="flex flex-wrap gap-2.5">
            <a href={whatsappShareUrl(shareMessage)} target="_blank" rel="noopener noreferrer" className={cn(flow.primary, 'flex-1')}>
              <MessageCircle aria-hidden="true" className="size-5" />
              WhatsApp
            </a>
            <button type="button" onClick={copy} className={cn(flow.neutral, 'flex-1 whitespace-nowrap px-6')}>
              {copied ? <Check aria-hidden="true" className="size-5" /> : <Copy aria-hidden="true" className="size-5" />}
              {copied ? 'Copied' : 'Copy link'}
            </button>
          </div>
        </section>

        <div className="flex flex-col items-center gap-1">{afterSign}</div>
      </div>
    </main>
  )
}

/** Shared by both routes' links under the signed card. */
export const afterSignLink = 'inline-flex min-h-11 items-center text-body-lg font-semibold text-gather-accent underline-offset-4 hover:underline'

/** The header's back link, styled the same on both routes. */
export function ComposeBackLabel() {
  return (
    <span className="grid size-11 place-items-center rounded-full bg-secondary text-foreground">
      <ArrowLeft aria-hidden="true" className="size-4.5" />
    </span>
  )
}
