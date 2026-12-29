import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Check, ChevronDown, ChevronUp, Copy, MessageCircle, X } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { flow, flowBackClass, PersonForm } from '@/components/nods/group-flow'
import { useAutosave } from '@/components/nods/use-autosave'
import { approveContribution, removeContribution, reorderContributions } from '@/lib/group-contributions.functions'
import { groupShareMessage, personError, whatsappShareUrl, type Person } from '@/lib/group-invite-links'
import { getGroupNod, inviteContributors, sendNudge } from '@/lib/group-nods.functions'
import { resolveOccasionKey } from '@/lib/occasions'
import { cn, formatPrice } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/app-button'

// Everyone on a nod: invite, approve, remind, reorder and remove. The nod's own
// options are in the settings panel on its dashboard.
export const Route = createFileRoute('/_protected/groups/$groupId/people')({
  loader: async ({ params }) => {
    const data = await getGroupNod({ data: params.groupId })
    if (!data.isOrganizer) throw redirect({ to: '/groups/$groupId', params })
    return data
  },
  // Edits here live in component state, so never reopen on a cached copy.
  gcTime: 0,
  component: NodPeoplePage,
})

type Contributor = Awaited<ReturnType<typeof getGroupNod>>['contributors'][number]

const textButton = buttonVariants({ variant: 'ghost', size: 'sm' })
const smallPrimary = cn(buttonVariants({ size: 'sm' }), 'bg-gather-accent text-white hover:bg-gather-accent/90')
const smallOutline = cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'border-gather-accent text-gather-accent')
const danger = 'bg-destructive-strong text-white'

function NodPeoplePage() {
  const { group, recipient, inviteUrl, contributors: loaded } = Route.useLoaderData()
  const { groupId } = Route.useParams()
  const { status, error, save } = useAutosave()
  const [contributors, setContributors] = useState(loaded)
  const name = recipient?.recipientName?.trim() || null

  return (
    <main
      className="gathering-surface min-h-screen bg-card text-foreground"
      data-occasion={resolveOccasionKey(group.occasion) ?? undefined}
    >
      <div className="mx-auto flex max-w-[760px] flex-col gap-6 px-5 pb-12 pt-5">
        <div className="flex items-center justify-between gap-4">
          <Link to="/groups/$groupId" params={{ groupId }} className={flowBackClass}>
            <ArrowLeft aria-hidden="true" className="size-4.5" />
            {name ? `${name}’s nod` : 'Back to the nod'}
          </Link>
          <span aria-live="polite" className="text-body-lg font-semibold text-success-strong">
            {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : ''}
          </span>
        </div>
        {error && (
          <p role="alert" className={flow.error}>
            {error}
          </p>
        )}
        <People
          groupId={groupId}
          organizerId={group.organizerId}
          draft={group.status === 'draft'}
          title={`${contributors.length} ${contributors.length === 1 ? 'person' : 'people'} on ${name ? `${name}’s` : 'this'} nod`}
          contributors={contributors}
          onContributors={setContributors}
          save={save}
          shareMessage={
            inviteUrl
              ? groupShareMessage({
                  recipientName: name,
                  line: group.description,
                  deadline: group.submissionDeadline ? new Date(group.submissionDeadline).toISOString().slice(0, 10) : null,
                  inviteUrl,
                })
              : null
          }
          inviteUrl={inviteUrl}
        />
      </div>
    </main>
  )
}

/** Per-person results of this visit: a WhatsApp link to open, or what just happened. */
type Note = { text?: string; whatsappUrl?: string | null; failed?: boolean }

function People({
  groupId,
  organizerId,
  draft,
  title,
  contributors,
  onContributors,
  save,
  shareMessage,
  inviteUrl,
}: {
  groupId: string
  organizerId: string
  draft: boolean
  title: string
  contributors: Contributor[]
  onContributors: (next: Contributor[]) => void
  save: (fn: () => Promise<unknown>) => Promise<boolean>
  shareMessage: string | null
  inviteUrl: string | null
}) {
  const [person, setPerson] = useState<Person>({ name: '', contact: '' })
  const [problem, setProblem] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, Note>>({})
  const [copied, setCopied] = useState(false)

  const invite = async () => {
    const wrong = personError(person, [])
    setProblem(wrong)
    if (wrong) return
    setInviting(true)
    try {
      const { invited } = await inviteContributors({ data: { groupId, people: [person] } })
      const result = invited[0]!
      if (result.alreadyInvited) return setProblem('They’re already on the list.')
      setNotes((n) => ({
        ...n,
        [result.id]:
          result.channel === 'email'
            ? result.emailSent
              ? { text: 'Email sent' }
              : { text: result.emailLimited ? 'Daily email limit reached' : 'Email failed', failed: true }
            : { whatsappUrl: result.whatsappUrl },
      }))
      setPerson({ name: '', contact: '' })
      onContributors((await getGroupNod({ data: groupId })).contributors)
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Failed to send the invite')
    } finally {
      setInviting(false)
    }
  }

  const act = async (id: string, fn: () => Promise<unknown>, done: () => void) => {
    setBusyId(id)
    if (await save(fn)) done()
    setBusyId(null)
  }

  const move = async (index: number, by: -1 | 1) => {
    const next = [...contributors]
    const [row] = next.splice(index, 1)
    next.splice(index + by, 0, row!)
    onContributors(next)
    const ok = await save(() => reorderContributions({ data: { groupId, orderedIds: next.map((c) => c.id) } }))
    if (!ok) onContributors(contributors)
  }

  const copy = async () => {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: WhatsApp still shares the link.
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-1 flex-col gap-4.5">
      <div className="flex flex-col gap-2">
        <h1 className="text-balance text-title-lg sm:text-headline">{title}</h1>
        {draft && <p className="text-body-lg text-muted-foreground">Approve a card, nudge someone, or invite one more.</p>}
      </div>

      {draft && (
        <PersonForm
          draft={person}
          onDraft={(next) => {
            setPerson(next)
            setProblem(null)
          }}
          onAdd={invite}
          error={problem}
          busy={inviting}
          label="Invite"
        />
      )}

      <ul>
        {contributors.map((c, index) => {
          const you = c.userId === organizerId
          const signed = c.nodId !== null
          const needsOk = signed && !c.isApproved
          const note = notes[c.id]
          const status = needsOk ? 'Needs your OK' : signed ? 'Signed' : c.openedAt ? 'Opened' : 'Invited'
          return (
            <li
              key={c.id}
              data-testid="nod-person"
              className="flex min-h-17 flex-wrap items-center justify-end gap-x-3 gap-y-1 border-b border-border py-2"
            >
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-gather-surface-2 text-body-lg font-bold text-gather-ink">
                {c.contributorName.trim().charAt(0).toUpperCase()}
              </span>
              <span className="min-w-28 flex-1">
                <span className="block break-words text-body-lg font-semibold">
                  {c.contributorName}
                  {you && ' (you)'}
                </span>
                <span
                  className={cn(
                    'block text-body',
                    note?.failed ? 'font-medium text-destructive-strong' : needsOk ? 'font-medium text-gather-accent' : 'text-muted-foreground',
                  )}
                >
                  {note?.text ?? status}
                  {c.chipInAmount ? `, pledged ${formatPrice(String(c.chipInAmount), 'NGN')}` : ''}
                </span>
              </span>

              {busyId === c.id ? (
                <Spinner size="sm" />
              ) : removingId === c.id ? (
                <span className="flex items-center gap-1">
                  <button
                    type="button"
                    className={cn(smallPrimary, danger)}
                    onClick={() =>
                      act(c.id, () => removeContribution({ data: c.id }), () => {
                        onContributors(contributors.filter((r) => r.id !== c.id))
                        setRemovingId(null)
                      })
                    }
                  >
                    Remove
                  </button>
                  <button type="button" className={textButton} onClick={() => setRemovingId(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <span className="flex items-center">
                  {needsOk && (
                    <button
                      type="button"
                      className={cn(smallPrimary, 'mr-1')}
                      onClick={() =>
                        act(c.id, () => approveContribution({ data: c.id }), () =>
                          onContributors(contributors.map((r) => (r.id === c.id ? { ...r, isApproved: true } : r))),
                        )
                      }
                    >
                      Approve
                    </button>
                  )}
                  {draft && !signed && !you && (
                    note?.whatsappUrl ? (
                      <a
                        href={note.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open WhatsApp for ${c.contributorName}`}
                        className={cn(smallOutline, 'mr-1')}
                      >
                        Open WhatsApp
                      </a>
                    ) : (
                      !note && (
                        <button
                          type="button"
                          aria-label={`Remind ${c.contributorName.split(' ')[0]}`}
                          className={cn(smallOutline, 'mr-1')}
                          onClick={() => {
                            let result: Awaited<ReturnType<typeof sendNudge>> | undefined
                            void act(
                              c.id,
                              async () => {
                                result = await sendNudge({ data: { groupId, contributorId: c.id } })
                              },
                              () => {
                                // Nobody to email: hand over a WhatsApp link, or say there's no contact.
                                const manual = result?.needsManual.find((m) => m.id === c.id)
                                setNotes((n) => ({
                                  ...n,
                                  [c.id]: !manual
                                    ? { text: 'Reminded just now' }
                                    : manual.whatsappUrl
                                      ? { whatsappUrl: manual.whatsappUrl }
                                      : { text: 'No contact saved' },
                                }))
                              },
                            )
                          }}
                        >
                          Remind
                        </button>
                      )
                    )
                  )}
                  {(
                    [
                      ['up', -1, ChevronUp, index === 0],
                      ['down', 1, ChevronDown, index === contributors.length - 1],
                    ] as const
                  ).map(([way, by, Icon, atEnd]) => (
                    <button
                      key={way}
                      type="button"
                      aria-label={`Move ${c.contributorName} ${way}`}
                      disabled={atEnd}
                      onClick={() => move(index, by)}
                      className="grid h-11 w-8 cursor-pointer place-items-center text-muted-foreground disabled:cursor-default disabled:opacity-30"
                    >
                      <Icon aria-hidden="true" className="size-4.5" />
                    </button>
                  ))}
                  {/* Keeps the arrows in line on the organizer's own row, which can't be removed. */}
                  {you ? (
                    <span aria-hidden="true" className="w-11" />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Remove ${c.contributorName}`}
                      onClick={() => setRemovingId(c.id)}
                      className="grid size-11 cursor-pointer place-items-center text-muted-foreground"
                    >
                      <X aria-hidden="true" className="size-4.5" />
                    </button>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>

      {draft && shareMessage && (
        <div className="flex flex-wrap gap-2.5">
          <a
            href={whatsappShareUrl(shareMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className={flow.neutral}
          >
            <MessageCircle aria-hidden="true" className="size-4.5" />
            Share on WhatsApp
          </a>
          <button type="button" onClick={copy} className={flow.neutral}>
            {copied ? <Check aria-hidden="true" className="size-4.5" /> : <Copy aria-hidden="true" className="size-4.5" />}
            {copied ? 'Copied' : 'Copy link'}
          </button>
        </div>
      )}
    </div>
  )
}
