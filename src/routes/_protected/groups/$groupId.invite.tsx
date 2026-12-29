import { createFileRoute, Link, useLocation, useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy, MessageCircle } from 'lucide-react'
import { NodCover } from '@/components/nods/group-cover'
import { flow, flowBackClass, FlowPage, PersonForm, Signers } from '@/components/nods/group-flow'
import { giftLabel } from '@/lib/group-gift-payload'
import { groupShareMessage, personError, whatsappShareUrl, type Person } from '@/lib/group-invite-links'
import { getGroupNod, inviteContributors } from '@/lib/group-nods.functions'
import { resolveOccasionKey } from '@/lib/occasions'
import { cn } from '@/lib/utils'

type Invited = Awaited<ReturnType<typeof inviteContributors>>['invited'][number]

/** How the create flow's invites went, handed over in the history entry so a refresh keeps it. */
export type GroupInvitesState = { invited: Invited[]; unsent: Person[] }

declare module '@tanstack/react-router' {
  interface HistoryState {
    groupInvites?: GroupInvitesState
  }
}

// The last screen of creating a Group Nod: share the link with everyone, or
// send someone their own. Nothing here is required.
export const Route = createFileRoute('/_protected/groups/$groupId/invite')({
  loader: ({ params }) => getGroupNod({ data: params.groupId }),
  component: InviteStepPage,
})

function InviteStepPage() {
  const data = Route.useLoaderData()
  const { groupId } = Route.useParams()
  const navigate = useNavigate()
  const router = useRouter()

  const { group, contributors, recipient, isOrganizer, inviteUrl, cover, collectiveGift } = data
  const name = recipient?.recipientName?.trim() || null
  const whose = name ? `${name}’s` : 'the'
  const canInvite = isOrganizer && group.status === 'draft' && !!inviteUrl

  const [copied, setCopied] = useState(false)
  const [person, setPerson] = useState<Person>({ name: '', contact: '' })
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [invited, setInvited] = useState<Invited[]>([])
  const [unsent, setUnsent] = useState<Person[]>([])

  // Read after mount: the server can't see history state, so it renders without it.
  const handedOver = useLocation({ select: (l) => l.state.groupInvites })
  useEffect(() => {
    if (!handedOver) return
    setInvited(handedOver.invited)
    setUnsent(handedOver.unsent)
  }, [])

  // Only the organizer of a nod that's still collecting can invite.
  useEffect(() => {
    if (!canInvite) navigate({ to: '/groups/$groupId', params: { groupId }, replace: true })
  }, [canInvite, groupId, navigate])
  if (!canInvite) return null

  const message = groupShareMessage({
    recipientName: name,
    line: group.description,
    deadline: group.submissionDeadline,
    inviteUrl,
  })
  const others = contributors.filter((c) => c.userId !== group.organizerId)
  const rows = others.filter((c) => c.inviteChannel === 'email' || c.inviteChannel === 'whatsapp')
  const resultFor = new Map(invited.map((r) => [r.id, r]))

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl)
    } catch {
      const input = document.createElement('input')
      input.value = inviteUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const send = async (people: Person[]) => {
    setError(null)
    setSending(true)
    try {
      const res = await inviteContributors({ data: { groupId, people } })
      // Someone invited before keeps the result they already have.
      const fresh = res.invited.filter((r) => !r.alreadyInvited)
      const all = [...invited, ...fresh]
      setInvited(all)
      setUnsent([])
      await navigate({
        to: '.',
        replace: true,
        resetScroll: false,
        state: (prev) => ({ ...prev, groupInvites: { invited: all, unsent: [] } }),
      })
      await router.invalidate()
      if (fresh.length === 0) setError('They’re already on the list.')
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send the invite')
      return false
    } finally {
      setSending(false)
    }
  }

  const invitePerson = async () => {
    const problem = personError(person, invited)
    setError(problem)
    if (problem) return
    if (await send([person])) setPerson({ name: '', contact: '' })
  }

  return (
    <FlowPage
      wide
      occasion={resolveOccasionKey(group.occasion)}
      back={
        <Link to="/dashboard" className={flowBackClass}>
          <ArrowLeft aria-hidden="true" className="size-4.5" />
          Back to dashboard
        </Link>
      }
      aside={
        <>
          <div className="w-80 max-w-full">
            <NodCover
              occasion={resolveOccasionKey(group.occasion)}
              cover={cover}
              recipientName={name ?? ''}
              title={group.title}
              line={group.description}
              giftTag={group.giftMode === 'collective' ? (collectiveGift?.name ?? giftLabel(group.customGiftItems)) : null}
            />
          </div>
          <Signers names={others.map((c) => c.contributorName)} />
        </>
      }
    >
      <h1 className="text-balance text-title-lg sm:text-headline">Send this to everyone who should sign</h1>
      <div className="break-words rounded-3xl rounded-bl-md bg-gather-surface-2 px-6 py-6 text-title font-medium text-gather-ink sm:px-8 sm:py-7">
        {message.slice(0, -inviteUrl.length)}
        <span data-testid="invite-link" className="font-bold">
          {inviteUrl.replace(/^https?:\/\//, '')}
        </span>
      </div>
      <div className="flex flex-wrap gap-3">
        <a href={whatsappShareUrl(message)} target="_blank" rel="noopener noreferrer" className={flow.primary}>
          <MessageCircle aria-hidden="true" className="size-5" />
          Share on WhatsApp
        </a>
        <button type="button" onClick={handleCopy} className={flow.neutral}>
          {copied ? <Check aria-hidden="true" className="size-5" /> : <Copy aria-hidden="true" className="size-5" />}
          {copied ? 'Copied' : 'Copy link'}
        </button>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-title-sm">Or send someone their own link</h2>
        {unsent.length > 0 && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive-soft px-4 py-3">
            <p className="text-body-lg">
              The nod is created, but the invites didn’t go out to {unsent.map((p) => p.name).join(', ')}.
            </p>
            <button type="button" disabled={sending} onClick={() => send(unsent)} className={flow.outline}>
              Try again
            </button>
          </div>
        )}
        {rows.length > 0 && (
          <ul className="grid gap-x-8 sm:grid-cols-2">
            {rows.map((c) => (
              <li key={c.id} className="flex min-h-14 items-center gap-3 border-b border-border">
                <span className="min-w-0 flex-1 truncate text-body-lg font-semibold">{c.contributorName}</span>
                <InviteStatus result={resultFor.get(c.id)} />
              </li>
            ))}
          </ul>
        )}
        <PersonForm
          draft={person}
          onDraft={(next) => {
            setPerson(next)
            setError(null)
          }}
          onAdd={invitePerson}
          error={error}
          busy={sending}
          label="Invite"
        />
      </section>

      <Link
        to="/groups/$groupId"
        params={{ groupId }}
        className="inline-flex min-h-11 items-center self-start text-body-lg font-semibold text-gather-accent underline-offset-4 hover:underline"
      >
        Go to {whose} nod
      </Link>
    </FlowPage>
  )
}

/** `result` is missing for people invited in an earlier visit. */
function InviteStatus({ result }: { result: Invited | undefined }) {
  const text = 'shrink-0 text-body-lg font-semibold'
  if (result?.whatsappUrl) {
    return (
      <a
        href={result.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Open WhatsApp for ${result.name}`}
        className={cn(text, 'inline-flex min-h-11 items-center text-gather-accent')}
      >
        Open WhatsApp
      </a>
    )
  }
  if (result?.channel === 'email') {
    return result.emailSent ? (
      <span className={cn(text, 'inline-flex items-center gap-2 text-success-strong')}>
        <Check aria-hidden="true" className="size-4" />
        Email sent
      </span>
    ) : (
      <span className={cn(text, 'text-destructive-strong')}>{result.emailLimited ? 'Daily email limit reached' : 'Email failed'}</span>
    )
  }
  return <span className={cn(text, 'text-muted-foreground')}>Invited</span>
}
