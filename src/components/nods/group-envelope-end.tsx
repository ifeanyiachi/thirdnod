import { useId, useState } from 'react'
import { Gift } from 'lucide-react'
import {
  addGroupNodResponse,
  deleteGroupNodResponse,
  getGroupNodInteractions,
  toggleGroupNodReaction,
} from '@/lib/group-interactions.functions'
import { requestAddressChange, saveGiftAddress, thankEveryone } from '@/lib/group-reveal.functions'
import { ADDRESS_LOCKED } from '@/lib/group-reveal'
import { BIG_GROUP } from '@/lib/group-envelope'
import { getGuestKey } from '@/lib/guest-key'
import { fontStyle, paperStyle, tiltFor } from '@/components/pinboard/design'
import { CommentThread, ReactionsPanel, useInteractions } from '@/components/pinboard/interactions'
import { NodTiles, darkButton, lightButton, lineButton, type EnvelopeData, type EnvelopeNod } from './group-envelope-parts'
import { cn } from '@/lib/utils'
import { textareaFieldClass } from '@/components/ui/input'

const noteClass = cn(textareaFieldClass, 'resize-none')

const tooMany = (err: unknown) => err instanceof Error && err.message.startsWith('Too many requests')

/** A saved address is locked: changing it needs the organizer, who allows one change at a time. */
type AddressState = { saved: boolean; changeAllowed: boolean }

/** What the gifts are, and where to send the ones that travel. The recipient only. */
export function GiftScreen({
  data,
  recipientKey,
  address,
  onAddressChange,
  onNext,
  onBack,
}: {
  data: EnvelopeData
  /** Missing in the organizer's preview, where nothing can be saved. */
  recipientKey: string | undefined
  address: AddressState
  onAddressChange: (next: AddressState) => void
  onNext: () => void
  onBack: () => void
}) {
  const { gifts } = data
  const organizer = data.organizerName ?? 'The organizer'
  const shared = gifts.every((g) => !g.from)
  const many = gifts.length > 1

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 pb-10 pt-16 lg:grid lg:grid-cols-[1fr_1.3fr] lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-16 lg:gap-y-9 lg:px-16 lg:py-16">
      <div className="flex flex-col gap-3 lg:row-start-2 lg:gap-6">
        <h1 tabIndex={-1} data-screen-heading className="m-0 text-balance text-display-hero outline-none">
          And they got you something
        </h1>
        <p className="m-0 text-body-lg lg:text-title lg:font-normal">
          {shared ? 'It’s from everyone who signed.' : many ? 'Each one is from someone who signed.' : `It’s from ${gifts[0]?.from}.`}
        </p>
      </div>

      <div className="flex flex-col gap-7 rounded-3xl bg-white p-6 text-foreground lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:self-center lg:p-10">
        <ul className={cn('m-0 flex list-none flex-col gap-4 p-0', many && 'lg:grid lg:grid-cols-2 lg:gap-6')}>
          {gifts.map((gift, i) => (
            <li key={i} className="flex items-center gap-4 lg:flex-col lg:items-stretch">
              {gift.imageUrl ? (
                <img src={gift.imageUrl} alt="" className={cn('size-20 shrink-0 rounded-xl object-cover lg:aspect-square lg:size-auto lg:w-full', !many && 'lg:aspect-[3/2]')} />
              ) : (
                <span className={cn('flex size-20 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-strong lg:aspect-square lg:size-auto lg:w-full', !many && 'lg:aspect-[3/2]')}>
                  <Gift aria-hidden="true" className="size-8 lg:size-14" />
                </span>
              )}
              <div className="flex min-w-0 flex-col gap-1">
                <strong className="break-words text-title-sm lg:text-title">{gift.name}</strong>
                {gift.note && <span className="break-words text-body">{gift.note}</span>}
                <span className="text-body text-ink-soft">
                  {gift.from && many && `From ${gift.from}. `}
                  {gift.delivered ? 'Delivered to you' : `${gift.from ?? organizer} will set this up with you`}
                </span>
              </div>
            </li>
          ))}
        </ul>
        {gifts.some((g) => g.delivered) &&
          (recipientKey ? (
            <AddressForm groupId={data.id} recipientKey={recipientKey} organizer={organizer} state={address} onChange={onAddressChange} />
          ) : (
            <div className="flex flex-col gap-2.5">
              <button type="button" disabled className={darkButton}>
                Add a delivery address
              </button>
              <p className="m-0 text-body-sm text-ink-soft">They can add it once you’ve sent the card. You’ll see it on your dashboard.</p>
            </div>
          ))}
      </div>

      <div className="mt-auto flex gap-2.5 lg:row-start-3 lg:mt-0">
        <button type="button" onClick={onBack} className={lineButton}>
          Back
        </button>
        <button type="button" onClick={onNext} className={cn(lightButton, 'flex-1 whitespace-nowrap px-4 lg:flex-none lg:px-7')}>
          Say something back
        </button>
      </div>
    </main>
  )
}

function AddressForm({
  groupId,
  recipientKey,
  organizer: organizerName,
  state: { saved, changeAllowed },
  onChange,
}: {
  groupId: string
  recipientKey: string
  organizer: string
  state: AddressState
  onChange: (next: AddressState) => void
}) {
  const organizer = organizerName === 'The organizer' ? 'the organizer' : organizerName
  const id = useId()
  const [editing, setEditing] = useState(false)
  const [asked, setAsked] = useState(false)
  const [address, setAddress] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (saving) return
    if (address.trim().length < 5) return setError('Add your full address so it can reach you.')
    setSaving(true)
    setError(null)
    try {
      await saveGiftAddress({ data: { groupId, recipientKey, address: address.trim() } })
      setEditing(false)
      onChange({ saved: true, changeAllowed: false })
    } catch (err) {
      if (err instanceof Error && err.message === ADDRESS_LOCKED) {
        // Saved from another tab or device since this page loaded.
        setEditing(false)
        setAddress('')
        onChange({ saved: true, changeAllowed: false })
        setError(`An address is already saved. Ask ${organizer} if you need to change it.`)
      } else {
        setError(tooMany(err) ? 'That’s a lot of changes. Try again in a few minutes.' : 'Your address wasn’t saved. Try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  const ask = async () => {
    if (saving) return
    setSaving(true)
    setError(null)
    try {
      const { allowed } = await requestAddressChange({ data: { groupId, recipientKey } })
      if (allowed) {
        onChange({ saved, changeAllowed: true })
        setEditing(true)
      } else {
        setAsked(true)
      }
    } catch (err) {
      setError(tooMany(err) ? `You’ve asked a few times today. Try again tomorrow, or message ${organizer}.` : `We couldn’t reach ${organizer}. Try again.`)
    } finally {
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <div className="flex flex-col gap-3">
        {saved && (
          <p role="status" className="m-0 whitespace-pre-wrap break-words rounded-xl bg-success-soft px-4 py-3.5 text-body font-medium text-success-strong">
            {address ? `Address saved. It’s going to ${address.trim()}` : `Address saved. ${organizerName} has it.`}
          </p>
        )}
        {asked ? (
          <p role="status" className="m-0 text-body">
            We’ve asked {organizer}. Once they allow it, open this card again to change the address.
          </p>
        ) : saved && !changeAllowed ? (
          <button type="button" onClick={ask} disabled={saving} className={lineButton}>
            {saving ? 'Asking…' : 'Ask to change the address'}
          </button>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className={saved ? lineButton : darkButton}>
            {saved ? 'Change the address' : 'Add a delivery address'}
          </button>
        )}
        {error && (
          <p role="alert" className="m-0 text-body-sm text-destructive-strong">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-2.5">
      <label htmlFor={id} className="text-body font-semibold">
        Where should it go?
      </label>
      <textarea
        id={id}
        rows={3}
        autoFocus
        maxLength={500}
        autoComplete="street-address"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        aria-describedby={`${id}-help`}
        className={noteClass}
      />
      <p id={`${id}-help`} className="m-0 text-body-sm text-ink-soft">
        Only {organizer} will see it. Check it carefully: you’ll need to ask {organizer} to change it later.
      </p>
      {error && (
        <p role="alert" className="m-0 text-body-sm text-destructive-strong">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className={darkButton}>
        {saving ? 'Saving…' : 'Save address'}
      </button>
    </form>
  )
}

/** The last screen: thank everyone (the recipient), read a nod again, and the public comments. */
export function EndScreen({
  data,
  nods,
  recipientKey,
  thankYouNote,
  onThanked,
  onSeeAll,
}: {
  data: EnvelopeData
  nods: EnvelopeNod[]
  recipientKey: string | undefined
  thankYouNote: string | null
  onThanked: (note: string) => void
  onSeeAll: () => void
}) {
  const people = nods.filter((n) => !n.isCoverCard).length
  const recipient = data.recipientName?.trim()

  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-10 px-6 pb-16 pt-16 lg:gap-16 lg:px-14">
      <div className="flex flex-col gap-10 lg:grid lg:grid-cols-[1fr_1.7fr] lg:items-center lg:gap-16">
        <div className="flex min-w-0 flex-col gap-6 lg:gap-8">
          <h1 tabIndex={-1} data-screen-heading className="m-0 text-balance text-display-hero outline-none">
            {data.isRecipient ? 'Say something back' : 'That’s everyone'}
          </h1>
          {data.isRecipient ? (
            <ThanksForm groupId={data.id} recipientKey={recipientKey} people={people} note={thankYouNote} onThanked={onThanked} />
          ) : thankYouNote ? (
            <div className="flex flex-col gap-2.5 rounded-3xl bg-white p-7 text-foreground">
              <strong className="text-title">{recipient ? `${recipient} says thank you` : 'A thank you'}</strong>
              <p className="m-0 whitespace-pre-wrap break-words text-body-lg">{thankYouNote}</p>
            </div>
          ) : (
            <p className="m-0 text-body-lg lg:text-title lg:font-normal">Leave {recipient ?? 'them'} a comment below.</p>
          )}
        </div>
        <section aria-labelledby="read-again" className="flex min-w-0 flex-col gap-4">
          <h2 id="read-again" className="m-0 text-title-sm">
            {nods.length === 1 ? 'Read it again' : 'Read one again'}
          </h2>
          {nods.length > BIG_GROUP ? (
            <>
              <button type="button" onClick={onSeeAll} className={cn(lineButton, 'lg:hidden')}>
                See all {nods.length} nods
              </button>
              <div className="hidden lg:block">
                <NodTiles nods={nods} />
              </div>
            </>
          ) : (
            <>
              <div className="lg:hidden">
                <NodTiles nods={nods} />
              </div>
              <ul className="m-0 hidden list-none grid-cols-[repeat(auto-fill,minmax(150px,190px))] gap-5 p-0 lg:grid">
                {nods.map((n) => (
                  <li key={n.nodId} style={{ rotate: `${tiltFor(n.nodId).rotate}deg` }}>
                    <button type="button" onClick={n.open} aria-label={`Read ${n.name}’s nod again`} className="h-56 w-full rounded-xl p-2 text-left" style={n.ground}>
                      <span className="flex size-full flex-col justify-between gap-2.5 rounded-md px-3.5 py-4" style={{ ...paperStyle(n.paper), color: n.ink }}>
                        <span className="line-clamp-5 break-words text-body-lg" style={fontStyle(n.font)}>
                          {n.messageBody}
                        </span>
                        <strong className="truncate text-body">{n.name}</strong>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
      {/* A draft has no comments yet, and its preview has no key. */}
      {!(data.isRecipient && !recipientKey) && <Conversation groupId={data.id} name={recipient} isRecipient={data.isRecipient} />}
    </main>
  )
}

function ThanksForm({
  groupId,
  recipientKey,
  people,
  note,
  onThanked,
}: {
  groupId: string
  /** Missing in the organizer's preview, where nothing can be sent. */
  recipientKey: string | undefined
  people: number
  note: string | null
  onThanked: (note: string) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const one = people === 1

  const send = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!recipientKey || !draft.trim() || sending) return
    setSending(true)
    setError(null)
    try {
      const sent = await thankEveryone({ data: { groupId, recipientKey, note: draft.trim() } })
      onThanked(sent.thankYouNote)
    } catch (err) {
      setError(tooMany(err) ? 'Too many tries. Wait a few minutes and send it again.' : 'Your note wasn’t sent. Try again.')
    } finally {
      setSending(false)
    }
  }

  if (note) {
    return (
      <div role="status" className="flex flex-col gap-2.5 rounded-3xl bg-white p-7 text-foreground">
        <strong className="text-title">{one ? 'Sent' : `Sent to all ${people}`}</strong>
        <p className="m-0 whitespace-pre-wrap break-words text-body-lg">{note}</p>
      </div>
    )
  }

  return (
    <form onSubmit={send} className="flex flex-col gap-3 rounded-3xl bg-white p-6 text-foreground lg:p-7">
      <label htmlFor={id} className="text-body font-semibold">
        {one ? 'Your note' : 'Your note to everyone'}
      </label>
      <textarea
        id={id}
        rows={4}
        maxLength={1000}
        disabled={!recipientKey}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={one ? 'I read it twice…' : 'I read every one of these…'}
        className={noteClass}
      />
      {error && (
        <p role="alert" className="m-0 text-body-sm text-destructive-strong">
          {error}
        </p>
      )}
      <button type="submit" disabled={!draft.trim() || sending} className={darkButton}>
        {sending ? 'Sending…' : one ? 'Send thanks' : 'Thank everyone'}
      </button>
      <p className="m-0 text-body-sm text-ink-soft">
        {recipientKey ? 'Everyone who opens this card can see your note. No account needed.' : 'They can write to everyone here once you’ve sent the card.'}
      </p>
    </form>
  )
}

function Conversation({ groupId, name, isRecipient }: { groupId: string; name: string | undefined; isRecipient: boolean }) {
  const [api] = useState(() => ({
    load: () => getGroupNodInteractions({ data: { groupId, guestKey: getGuestKey() } }),
    toggle: (emoji: string) => toggleGroupNodReaction({ data: { groupId, emoji, guestKey: getGuestKey() } }),
    add: (responseBody: string, guestName?: string) =>
      addGroupNodResponse({ data: { groupId, responseBody, guestName, guestKey: getGuestKey() } }),
    remove: (responseId: string) => deleteGroupNodResponse({ data: { responseId, guestKey: getGuestKey() } }),
  }))
  const { reactions, responses, currentUserId, canInteract, loaded, toggleReaction, post, deleteResponse } = useInteractions(api)

  if (!loaded) return <div className="min-h-[200px]" />

  return (
    <div className="flex flex-col gap-6 text-foreground">
      <ReactionsPanel reactions={reactions} canInteract={canInteract} onToggle={toggleReaction} wide />
      <CommentThread
        responses={responses}
        signedIn={!!currentUserId}
        canInteract={canInteract}
        placeholder={!isRecipient && name ? `Congratulate ${name}…` : 'Write a comment…'}
        onPost={post}
        onDelete={deleteResponse}
      />
    </div>
  )
}
