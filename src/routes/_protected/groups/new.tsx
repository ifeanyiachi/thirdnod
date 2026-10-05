import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { createGroupNod, getGroupCoverOptions } from '@/lib/group-nods.functions'
import { OCCASIONS, getOccasion, type OccasionKey } from '@/lib/occasions'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'
import {
  GIFT_MODE_LABELS,
  GiftConfigForm,
  GiftModeToggle,
  type GiftMode,
} from '@/components/nods/gift-config-form'
import type { GiftPayload } from '@/lib/group-gift-payload'
import { pickDefaultDesign, sortDesignsForOccasion, type GroupCoverData } from '@/lib/group-cover'
import { GroupCover, CoverBackground } from '@/components/nods/group-cover'
import {
  CoverPicker,
  CoverQuickPicks,
  coverFromChoice,
  type CoverChoice,
} from '@/components/nods/group-cover-picker'

export const Route = createFileRoute('/_protected/groups/new')({
  loader: () => getGroupCoverOptions(),
  component: CreateGroupNotePage,
})

const DESCRIPTION_MAX = 100

/** Left-pane steps; `cover` is a side trip from details. */
type Step = 'details' | 'cover' | 'gift'

const NO_GIFT: GiftPayload = {
  giftMode: 'none',
  collectiveGiftId: null,
  collectiveGiftTarget: null,
  customGiftItems: null,
  fundingAccountDetails: null,
}

const GIFT_MODE_HINTS: Record<GiftMode, string> = {
  none: 'Just the card. You can add a gift later.',
  collective: 'Everyone pledges toward one gift.',
  individual: 'Each person can attach their own gift when they sign.',
}

const inputClass =
  'mt-2 w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-2.5 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40'

function CreateGroupNotePage() {
  const navigate = useNavigate()
  const coverOptions = Route.useLoaderData()

  const [step, setStep] = useState<Step>('details')

  const [occasion, setOccasion] = useState<OccasionKey | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [giftMode, setGiftMode] = useState<GiftMode>('none')
  const [coverChoice, setCoverChoice] = useState<CoverChoice>({
    designId: null,
    accent: null,
    fontId: null,
    photoUrl: null,
  })
  // Until the organizer touches the cover, each occasion gets a random design
  // from its set, so two cards for the same occasion needn't look alike.
  const [coverCustomized, setCoverCustomized] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const name = recipientName.trim()
  const canCreate = name.length > 0
  const createLabel = name && name.length <= 24 ? `Create ${name}'s card` : 'Create the card'

  const rollDefaultCover = (forOccasion: OccasionKey | null) => {
    const design = pickDefaultDesign(coverOptions.designs, forOccasion)
    setCoverChoice((c) => ({ ...c, designId: design?.id ?? null }))
  }

  // First default on the client only: a random pick during SSR would not match hydration.
  useEffect(() => {
    rollDefaultCover(null)
  }, [])

  const changeCover = (next: Partial<CoverChoice>) => {
    setCoverCustomized(true)
    setCoverChoice((c) => ({ ...c, ...next }))
  }

  const designs = sortDesignsForOccasion(coverOptions.designs, occasion)
  const cover: GroupCoverData = coverFromChoice(coverChoice, coverOptions)

  const handleOccasionSelect = (key: OccasionKey) => {
    setOccasion(key)
    if (!coverCustomized) rollDefaultCover(key)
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

  const goToStep = (next: Step) => {
    setError(null)
    setStep(next)
    window.scrollTo({ top: 0 })
  }

  /** One request: details and gift together. Throws so the gift form can show the error. */
  const createCard = async (gift: GiftPayload) => {
    const result = await createGroupNod({
      data: {
        title: title.trim() || name,
        description: description.trim() || undefined,
        occasion: occasion ?? undefined,
        recipientName: name,
        giftMode: gift.giftMode,
        collectiveGiftId: gift.collectiveGiftId ?? undefined,
        collectiveGiftTarget: gift.collectiveGiftTarget ?? undefined,
        customGiftItems: gift.customGiftItems ?? undefined,
        fundingAccountDetails: gift.fundingAccountDetails ?? undefined,
        coverDesignId: coverChoice.designId ?? undefined,
        coverAccent: coverChoice.accent ?? undefined,
        coverFontId: coverChoice.fontId ?? undefined,
        coverPhotoUrl: coverChoice.photoUrl ?? undefined,
      },
    })
    navigate({ to: '/groups/$groupId/invite', params: { groupId: result.groupId } })
  }

  const handleDetailsContinue = async () => {
    if (!canCreate || submitting) return
    if (giftMode !== 'none') {
      goToStep('gift')
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      await createCard(NO_GIFT)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create the card')
      setSubmitting(false)
    }
  }

  return (
    <div
      className="gathering-surface min-h-screen"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        {step === 'details' ? (
          <Link
            to="/groups"
            aria-label="Go back"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]')}
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Go back</span>
          </Link>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => goToStep('details')}
            aria-label={step === 'cover' ? 'Done' : 'Back to details'}
            className="h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">{step === 'cover' ? 'Done' : 'Back to details'}</span>
          </Button>
        )}
        <p className="text-sm font-medium text-[var(--gather-ink-soft)]">
          Group card
          <span className="ml-2 tabular-nums text-[var(--gather-ink-soft)]/70">
            {step === 'cover'
              ? 'Cover'
              : step === 'details'
                ? giftMode === 'none'
                  ? ''
                  : 'Step 1 of 2'
                : 'Step 2 of 2'}
          </span>
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-center text-xs text-destructive"
        >
          {error}
        </div>
      )}

      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 pb-16 pt-6 md:pt-12 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* --- Left pane: details, then gift --- */}
        <div className="order-2 lg:order-1">
          <div hidden={step !== 'details'} className="space-y-8">
            <div>
              <h1 className="font-heading text-3xl tracking-tight text-[var(--gather-ink)]">Create a group card</h1>
              <p className="mt-1.5 text-sm text-[var(--gather-ink-soft)]">
                Everyone signs one card for {name || 'them'}. You send it when it&rsquo;s ready.
              </p>
            </div>

            <div>
              <label htmlFor="recipient-name" className="text-sm font-medium text-[var(--gather-ink)]">
                Who&rsquo;s it for? <span className="text-destructive">*</span>
              </label>
              <input
                id="recipient-name"
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                onBlur={handleRecipientBlur}
                placeholder="Their name"
                maxLength={255}
                className={cn(inputClass, 'py-3 text-base')}
              />
            </div>

            <fieldset>
              <legend className="text-sm font-medium text-[var(--gather-ink)]">Occasion</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {OCCASIONS.map((occ) => (
                  <button
                    key={occ.key}
                    type="button"
                    aria-pressed={occasion === occ.key}
                    onClick={() => handleOccasionSelect(occ.key)}
                    className={cn(
                      'flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition-all',
                      occasion === occ.key
                        ? 'border-[var(--gather-accent)] bg-[var(--gather-card)] font-medium text-[var(--gather-ink)] ring-1 ring-[var(--gather-accent)]/40'
                        : 'border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 text-[var(--gather-ink-soft)] hover:border-[var(--gather-accent)]/50',
                    )}
                  >
                    <span aria-hidden="true">{occ.emoji}</span>
                    {occ.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="card-title" className="text-sm font-medium text-[var(--gather-ink)]">
                Headline
              </label>
              <input
                id="card-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Happy Birthday, Sarah!"
                maxLength={255}
                className={inputClass}
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="card-line" className="text-sm font-medium text-[var(--gather-ink)]">
                  A line for the card <span className="font-normal text-[var(--gather-ink-soft)]">(optional)</span>
                </label>
                <span
                  className={cn(
                    'text-xs tabular-nums',
                    description.length >= DESCRIPTION_MAX
                      ? 'text-[var(--gather-accent)]'
                      : 'text-[var(--gather-ink-soft)]',
                  )}
                >
                  {description.length}/{DESCRIPTION_MAX}
                </span>
              </div>
              <Textarea
                id="card-line"
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, DESCRIPTION_MAX))}
                maxLength={DESCRIPTION_MAX}
                placeholder={`A warm one-liner ${name || 'they'}'ll read under the headline`}
                rows={2}
                className="mt-2 resize-none rounded-xl border-[var(--gather-seat-dim)] bg-[var(--gather-card)] text-sm text-[var(--gather-ink)]"
              />
            </div>

            <div>
              <p id="gift-mode-label" className="text-sm font-medium text-[var(--gather-ink)]">
                Add a gift?
              </p>
              <div className="mt-2">
                <GiftModeToggle value={giftMode} onChange={setGiftMode} labelledBy="gift-mode-label" />
              </div>
              <p className="mt-2 text-xs text-[var(--gather-ink-soft)]">{GIFT_MODE_HINTS[giftMode]}</p>
            </div>

            <div className="space-y-2 border-t border-[var(--gather-seat-dim)] pt-6">
              <Button
                onClick={handleDetailsContinue}
                disabled={!canCreate || submitting}
                className="h-12 w-full rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white hover:bg-[var(--gather-accent)]/90"
              >
                {submitting ? (
                  <>
                    <Spinner size="sm" className="mr-1.5" />
                    Creating&hellip;
                  </>
                ) : giftMode === 'none' ? (
                  createLabel
                ) : (
                  'Continue to set up gift'
                )}
              </Button>
              {!canCreate && (
                <p className="text-center text-xs text-[var(--gather-ink-soft)]">Add their name to get started.</p>
              )}
            </div>
          </div>

          {step === 'cover' && (
            <div className="space-y-6">
              <div className="flex items-baseline justify-between gap-3">
                <h1 className="font-heading text-3xl tracking-tight text-[var(--gather-ink)]">Customize cover</h1>
                <button
                  type="button"
                  onClick={() => goToStep('details')}
                  className="text-sm font-medium text-[var(--gather-accent)] underline-offset-4 hover:underline"
                >
                  Done
                </button>
              </div>
              <CoverPicker
                options={coverOptions}
                designs={designs}
                choice={coverChoice}
                onChange={changeCover}
                recipientName={name}
              />
              <Button
                onClick={() => goToStep('details')}
                className="h-12 w-full rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white hover:bg-[var(--gather-accent)]/90"
              >
                Use this cover
              </Button>
            </div>
          )}

          {/* Kept mounted while hidden so a trip back to details keeps the gift as entered. */}
          <div hidden={step !== 'gift'} className="space-y-6">
            <div>
              <div className="flex items-baseline gap-3">
                <h1 className="font-heading text-3xl tracking-tight text-[var(--gather-ink)]">
                  {GIFT_MODE_LABELS[giftMode]}
                </h1>
                <button
                  type="button"
                  onClick={() => goToStep('details')}
                  className="text-sm font-medium text-[var(--gather-accent)] underline-offset-4 hover:underline"
                >
                  Change
                </button>
              </div>
              <p className="mt-1.5 text-sm text-[var(--gather-ink-soft)]">
                {giftMode === 'collective'
                  ? `Pick one gift everyone pledges toward for ${name}.`
                  : `For ${name}'s card.`}
              </p>
            </div>

            <GiftConfigForm
              mode={giftMode}
              occasion={occasion}
              initial={{
                giftMode: 'none',
                collectiveGift: null,
                collectiveGiftTarget: null,
                customGiftItems: null,
                fundingAccountDetails: null,
              }}
              onSubmit={createCard}
              submitLabel={createLabel}
            />
          </div>
        </div>

        {/* --- Right pane: what they'll open (a strip on mobile during the gift step) --- */}
        <div className="order-1 lg:order-2">
          <div className="lg:sticky lg:top-20">
            <div className={cn('space-y-3', step === 'gift' && 'hidden lg:block')}>
              <DestinationPreview
                occasion={occasion}
                cover={cover}
                recipientName={name}
                title={title.trim()}
                description={description.trim()}
              />
              {step === 'details' && designs.length > 0 && (
                <CoverQuickPicks
                  designs={designs}
                  choice={coverChoice}
                  onPick={(designId) => changeCover({ designId, photoUrl: null })}
                  onCustomize={() => goToStep('cover')}
                />
              )}
            </div>
            {step === 'gift' && (
              <PreviewStrip occasion={occasion} cover={cover} recipientName={name} title={title.trim()} />
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Destination preview: the cover the recipient opens ---

function DestinationPreview({
  occasion,
  cover,
  recipientName,
  title,
  description,
}: {
  occasion: OccasionKey | null
  cover: GroupCoverData
  recipientName: string
  title: string
  description: string
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--gather-ink-soft)]">
        What {recipientName || 'they'}&rsquo;ll open
      </p>
      <GroupCover
        occasion={occasion}
        cover={cover}
        recipientName={recipientName}
        title={title}
        line={description}
        footer={
          <span className="mt-4 rounded-full bg-[var(--gather-ink)]/8 px-3 py-1 text-[11px] font-medium text-[var(--gather-ink-soft)] backdrop-blur-sm">
            Sealed until you send it
          </span>
        }
      />
    </div>
  )
}

/** Mobile gift step: the preview shrinks to one line so the gift picker gets the screen. */
function PreviewStrip({
  occasion,
  cover,
  recipientName,
  title,
}: {
  occasion: OccasionKey | null
  cover: GroupCoverData
  recipientName: string
  title: string
}) {
  const occ = getOccasion(occasion)
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/70 px-4 py-3 lg:hidden">
      <span
        className="relative isolate size-10 shrink-0 overflow-hidden rounded-xl"
        style={cover.accent ? ({ '--cover-accent': cover.accent } as React.CSSProperties) : undefined}
      >
        <CoverBackground cover={cover} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-[var(--gather-ink)]">
          {occ ? `${occ.emoji} ` : ''}
          {recipientName || 'Someone special'}
        </p>
        {title && <p className="truncate text-xs text-[var(--gather-ink-soft)]">{title}</p>}
      </div>
    </div>
  )
}
