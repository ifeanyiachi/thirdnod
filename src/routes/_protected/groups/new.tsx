import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'
import { NodCover, OccasionIcon, occasionLabel } from '@/components/nods/group-cover'
import { coverFromChoice, type CoverChoice } from '@/components/nods/group-cover-picker'
import { flow, flowBackClass, FlowPage, NodDesigner, PersonForm, Signers } from '@/components/nods/group-flow'
import { GiftStep } from '@/components/nods/group-gift-step'
import { pickDefaultDesign } from '@/lib/group-cover'
import { buildGiftBoxPayload, giftLabel, type GiftBox, type GiftMode } from '@/lib/group-gift-payload'
import { isEmail, personError, type Person } from '@/lib/group-invite-links'
import { createGroupNod, getGroupCoverOptions, inviteContributors } from '@/lib/group-nods.functions'
import { useEarlyTyping } from '@/lib/hooks/use-early-typing'
import { getOccasion, OCCASIONS, type OccasionKey } from '@/lib/occasions'
import { cn } from '@/lib/utils'
import type { GroupInvitesState } from './$groupId.invite'

export const Route = createFileRoute('/_protected/groups/new')({
  loader: () => getGroupCoverOptions(),
  component: CreateGroupNodPage,
})

const LINE_MAX = 100
const SIGN_BY_DAYS = 14

/** 0: who and words, 1: people, 2: gift. The invite page is the fourth screen. */
type Step = 0 | 1 | 2

const NO_ONE: Person = { name: '', contact: '' }

/** yyyy-mm-dd in the organizer's own timezone, `days` from now. */
function dayFromNow(days: number) {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function CreateGroupNodPage() {
  const navigate = useNavigate()
  const coverOptions = Route.useLoaderData()

  const [step, setStep] = useState<Step>(0)
  const [leaving, setLeaving] = useState(false)

  const [recipientName, setRecipientName] = useState('')
  const [occasion, setOccasion] = useState<OccasionKey | null>(null)
  // Null until the organizer writes their own; it follows the name and occasion until then.
  const [title, setTitle] = useState<string | null>(null)
  const [line, setLine] = useState('')
  const [signBy, setSignBy] = useState('')

  const [people, setPeople] = useState<Person[]>([])
  const [person, setPerson] = useState<Person>(NO_ONE)
  const [personProblem, setPersonProblem] = useState<string | null>(null)

  const [giftMode, setGiftMode] = useState<GiftMode>('none')
  const [giftBox, setGiftBox] = useState<GiftBox>({ items: [], goal: null, fundingAccountDetails: '' })

  const [coverChoice, setCoverChoice] = useState<CoverChoice>({ designId: null, accent: null, fontId: null, photoUrl: null })
  // Until the organizer picks a design or photo, each occasion gets a random
  // design from its set, so two nods for the same occasion needn't look alike.
  const [designPicked, setDesignPicked] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const name = recipientName.trim()
  const whose = name && name.length <= 24 ? `${name}’s` : 'the'
  const headline = title ?? (name ? (getOccasion(occasion)?.title(name) ?? '') : '')
  const chipIn = giftMode === 'collective'
  const pastSignBy = !!signBy && signBy < dayFromNow(0)
  const blocked = !name || pastSignBy || (step === 2 && chipIn && giftBox.items.length === 0)

  const nameRef = useRef<HTMLInputElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const lineRef = useRef<HTMLTextAreaElement>(null)
  useEarlyTyping(nameRef, recipientName, setRecipientName)
  useEarlyTyping(titleRef, headline, setTitle)
  useEarlyTyping(lineRef, line, setLine)

  const rollDefaultDesign = (forOccasion: OccasionKey | null) => {
    const design = pickDefaultDesign(coverOptions.designs, forOccasion)
    setCoverChoice((c) => ({ ...c, designId: design?.id ?? null }))
  }

  // Client only: a random pick, or today's date, during SSR would not match hydration.
  useEffect(() => {
    rollDefaultDesign(null)
    setSignBy(dayFromNow(SIGN_BY_DAYS))
  }, [])

  // Each step starts at its heading, for the eye and for screen readers.
  const headingRef = useRef<HTMLHeadingElement>(null)
  const goToStep = (next: Step) => {
    setError(null)
    setStep(next)
  }
  const shownStep = useRef<Step>(0)
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    window.scrollTo({ top: 0 })
    headingRef.current?.focus({ preventScroll: true })
  }, [step])

  /** Adds the typed person. False when something about them needs fixing. */
  const addPerson = () => {
    const problem = personError(person, people)
    setPersonProblem(problem)
    if (problem) return false
    setPeople([...people, { name: person.name.trim(), contact: person.contact.trim() }])
    setPerson(NO_ONE)
    return true
  }

  const create = async () => {
    setError(null)
    setSubmitting(true)
    let groupId: string
    try {
      const gift = buildGiftBoxPayload(giftMode, giftBox)
      const result = await createGroupNod({
        data: {
          title: headline.trim() || name,
          description: line.trim() || undefined,
          occasion: occasion ?? undefined,
          recipientName: name,
          // The whole sign-by day counts.
          submissionDeadline: signBy ? `${signBy}T23:59:59.000Z` : undefined,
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
      groupId = result.groupId
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create the nod')
      setSubmitting(false)
      return
    }

    // The nod exists now, so a failed invite is retried from the invite page, not by creating again.
    let groupInvites: GroupInvitesState = { invited: [], unsent: [] }
    if (people.length > 0) {
      try {
        const { invited } = await inviteContributors({ data: { groupId, people } })
        groupInvites = { invited, unsent: [] }
      } catch {
        groupInvites = { invited: [], unsent: people }
      }
    }
    navigate({
      to: '/groups/$groupId/invite',
      params: { groupId },
      replace: true,
      state: (prev) => ({ ...prev, groupInvites }),
    })
  }

  const handleNext = () => {
    if (blocked || submitting) return
    if (step === 0) return goToStep(1)
    if (step === 1) {
      // Someone typed but not added yet still counts.
      if ((person.name.trim() || person.contact.trim()) && !addPerson()) return
      return goToStep(2)
    }
    void create()
  }

  const nextLabel =
    step === 0
      ? 'Next: add people'
      : step === 1
        ? 'Next: a gift'
        : people.some((p) => isEmail(p.contact))
          ? 'Create and send invites'
          : `Create ${whose} nod`

  const heading = (text: string, sub: string) => (
    <div className="flex flex-col gap-2">
      <h1 ref={headingRef} tabIndex={-1} className="text-balance text-headline outline-none">
        {text}
      </h1>
      <p className="text-body-lg text-muted-foreground">{sub}</p>
    </div>
  )

  return (
    <FlowPage
      occasion={occasion}
      back={
        <button type="button" onClick={() => setLeaving(true)} className={flowBackClass}>
          <ArrowLeft aria-hidden="true" className="size-4.5" />
          Back to dashboard
        </button>
      }
      aside={
        <>
          <div className="w-80 max-w-full">
            <NodCover
              occasion={occasion}
              cover={coverFromChoice(coverChoice, coverOptions)}
              recipientName={name}
              title={headline.trim()}
              line={line.trim()}
              giftTag={chipIn ? giftLabel(giftBox.items) : null}
            />
          </div>
          <Signers names={people.map((p) => p.name)} />
          <NodDesigner
            options={coverOptions}
            choice={coverChoice}
            onChange={(next) => {
              if ('designId' in next || 'photoUrl' in next) setDesignPicked(true)
              setCoverChoice((c) => ({ ...c, ...next }))
            }}
          />
        </>
      }
    >
      {step === 0 && (
        <>
          {heading('Who’s it for?', 'Everyone signs one nod. You send it when it’s ready.')}
          <label className={flow.label}>
            Their name
            <input
              ref={nameRef}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Their name"
              maxLength={255}
              className={flow.input}
            />
          </label>
          <fieldset>
            <legend className="pb-2.5 text-body-lg font-semibold">Occasion</legend>
            <div className="flex flex-wrap gap-2">
              {OCCASIONS.map((o) => {
                const on = o.key === occasion
                return (
                  <button
                    key={o.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setOccasion(o.key)
                      if (!designPicked) rollDefaultDesign(o.key)
                    }}
                    className={cn(
                      'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-[1.5px] bg-card px-4 text-body-lg font-semibold',
                      on ? 'border-gather-accent text-gather-ink' : 'border-gather-seat-dim text-gather-ink-soft',
                    )}
                  >
                    <OccasionIcon occasion={o.key} className="size-4" />
                    {occasionLabel(o.label)}
                  </button>
                )
              })}
            </div>
          </fieldset>
          <label className={flow.label}>
            Headline
            <input
              ref={titleRef}
              value={headline}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Headline"
              maxLength={255}
              className={flow.input}
            />
          </label>
          <label className={flow.label}>
            <span className="flex justify-between gap-3">
              <span>
                A line underneath <span className={flow.optional}>(optional)</span>
              </span>
              <span className={cn(flow.optional, 'tabular-nums')}>
                {line.length}/{LINE_MAX}
              </span>
            </span>
            <textarea
              ref={lineRef}
              rows={2}
              value={line}
              onChange={(e) => setLine(e.target.value)}
              placeholder="Something warm"
              maxLength={LINE_MAX}
              className={cn(flow.input, 'resize-none py-3')}
            />
          </label>
          <div className="flex flex-col gap-2">
            <label className={flow.label}>
              Sign by
              <input
                type="date"
                value={signBy}
                onChange={(e) => setSignBy(e.target.value)}
                aria-invalid={pastSignBy}
                aria-describedby={pastSignBy ? 'sign-by-error' : undefined}
                className={flow.input}
              />
            </label>
            {pastSignBy && (
              <p id="sign-by-error" role="alert" className={flow.error}>
                Pick today or a later date.
              </p>
            )}
          </div>
        </>
      )}

      {step === 1 && (
        <>
          {heading(`Who should sign ${whose} nod?`, 'Add a few now. You can add more, or share one link, later.')}
          <PersonForm
            draft={person}
            onDraft={(next) => {
              setPerson(next)
              setPersonProblem(null)
            }}
            onAdd={addPerson}
            error={personProblem}
            label="Add"
          />
          {people.length > 0 && (
            <ul>
              {people.map((p) => (
                <li key={p.contact} className="flex min-h-14 items-center gap-3.5 border-b border-border">
                  <span className="w-24 shrink-0 truncate text-body-lg font-semibold">{p.name}</span>
                  <span className="min-w-0 flex-1 truncate text-body-lg text-muted-foreground">{p.contact}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => setPeople(people.filter((q) => q !== p))}
                    className="grid size-11 shrink-0 cursor-pointer place-items-center text-muted-foreground"
                  >
                    <X aria-hidden="true" className="size-4.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {step === 2 && (
        <>
          {heading('Add a gift?', 'It’s up to you. The nod works on its own.')}
          <GiftStep mode={giftMode} onMode={setGiftMode} box={giftBox} onBox={(next) => setGiftBox((b) => ({ ...b, ...next }))} />
        </>
      )}

      {error && (
        <p role="alert" className={flow.error}>
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={handleNext} disabled={blocked || submitting} className={flow.primary}>
          {submitting && <Spinner size="sm" />}
          {submitting ? 'Creating…' : nextLabel}
        </button>
        {step > 0 && (
          <button
            type="button"
            onClick={() => goToStep((step - 1) as Step)}
            disabled={submitting}
            className="min-h-13 cursor-pointer px-4 text-title-sm text-foreground disabled:opacity-45"
          >
            Back
          </button>
        )}
      </div>

      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="flex max-w-[440px] flex-col gap-5 rounded-3xl p-7">
          <div className="flex flex-col gap-2">
            <DialogTitle className="text-title-lg">Cancel this nod?</DialogTitle>
            <DialogDescription className="text-body-lg">
              It hasn’t been created yet. If you go back to your dashboard now, you’ll lose what you’ve added.
            </DialogDescription>
          </div>
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={() => setLeaving(false)} className={flow.primary}>
              Stay on this page
            </button>
            <Link to="/dashboard" className={cn(flow.neutral, 'px-4 text-center')}>
              Cancel and go to dashboard
            </Link>
          </div>
        </DialogContent>
      </Dialog>
    </FlowPage>
  )
}
