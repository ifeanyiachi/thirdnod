import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy, MessageSquare } from 'lucide-react'
import { getGroupNod } from '@/lib/group-nods.functions'
import { groupShareMessage, whatsappShareUrl } from '@/lib/group-invite-links'
import { resolveOccasionKey } from '@/lib/occasions'
import { cn } from '@/lib/utils'
import { Button, buttonVariants } from '@/components/ui/button'
import { GroupCover } from '@/components/nods/group-cover'
import { InvitePanel } from '@/components/nods/invite-panel'

// Where a new group card lands: share the link with everyone, or invite people
// by name. Nothing here is required — "I'll do this later" goes to the card.
export const Route = createFileRoute('/_protected/groups/$groupId/invite')({
  loader: ({ params }) => getGroupNod({ data: params.groupId }),
  component: InviteStepPage,
})

function InviteStepPage() {
  const data = Route.useLoaderData()
  const { groupId } = Route.useParams()
  const navigate = useNavigate()

  const { group, recipient, isOrganizer, inviteUrl, cover } = data
  const occasion = resolveOccasionKey(group.occasion)
  const name = recipient?.recipientName?.trim() || null
  const canInvite = isOrganizer && group.status === 'draft' && !!inviteUrl

  const [copied, setCopied] = useState(false)
  const [invitedCount, setInvitedCount] = useState(0)

  // Only the organizer of a card that's still collecting can invite.
  useEffect(() => {
    if (!canInvite) navigate({ to: '/groups/$groupId', params: { groupId }, replace: true })
  }, [canInvite, groupId, navigate])
  if (!canInvite) return null

  const message = groupShareMessage({
    recipientName: name,
    line: group.description,
    inviteUrl,
  })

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

  return (
    <div
      className="gathering-surface min-h-screen"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        <Link
          to="/groups/$groupId"
          params={{ groupId }}
          aria-label="Go to the card"
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]')}
        >
          <ArrowLeft className="size-3.5" />
          <span className="hidden sm:inline">Go to the card</span>
        </Link>
        <p className="text-sm font-medium text-[var(--gather-ink-soft)]">Group card · Invite</p>
      </header>

      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 pb-16 pt-6 md:pt-12 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* --- Left pane: share, then invite by name --- */}
        <div className="order-2 min-w-0 space-y-8 lg:order-1">
          <div>
            <span className="flex size-10 items-center justify-center rounded-full bg-[var(--gather-accent)]/12 text-[var(--gather-accent)]">
              <Check className="size-5" />
            </span>
            <h1 className="mt-4 font-heading text-3xl tracking-tight text-[var(--gather-ink)]">
              {name ? `${name}’s card is ready` : 'Your card is ready'}
            </h1>
            <p className="mt-1.5 text-sm text-[var(--gather-ink-soft)]">
              Now invite the people who should sign it. Nothing goes to {name ?? 'them'} until you send it.
            </p>
          </div>

          <section className="space-y-3">
            <a
              href={whatsappShareUrl(message)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white transition-opacity hover:opacity-90"
            >
              <MessageSquare className="size-4" />
              Share on WhatsApp
            </a>
            <div className="flex items-center gap-2">
              <div
                data-testid="invite-link"
                className="min-w-0 flex-1 truncate rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-2.5 text-sm text-[var(--gather-ink-soft)]"
              >
                {inviteUrl}
              </div>
              <Button
                variant="outline"
                onClick={handleCopy}
                className="h-10 shrink-0 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-4 text-sm font-medium text-[var(--gather-ink)]"
              >
                {copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy link</>}
              </Button>
            </div>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-medium text-[var(--gather-ink)]">Invite by name</h2>
              <p className="mt-0.5 text-xs text-[var(--gather-ink-soft)]">
                Each person gets their own link, so you can see who has opened it and remind just them.
              </p>
            </div>
            <div className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/70 p-4">
              <InvitePanel groupId={groupId} onInvited={(invited) => setInvitedCount((n) => n + invited.filter((r) => !r.alreadyInvited).length)} />
            </div>
          </section>

          <button
            type="button"
            onClick={() => navigate({ to: '/groups/$groupId', params: { groupId } })}
            className="w-full text-center text-sm font-medium text-[var(--gather-ink-soft)] underline-offset-4 hover:text-[var(--gather-ink)] hover:underline"
          >
            {invitedCount > 0 ? `Done, go to ${name ? `${name}’s` : 'the'} card` : 'I’ll do this later'}
          </button>
        </div>

        {/* --- Right pane: the cover stays in view --- */}
        <div className="order-1 lg:order-2">
          <div className="lg:sticky lg:top-20">
            <GroupCover
              occasion={occasion}
              cover={cover}
              recipientName={name ?? ''}
              title={group.title}
              line={group.description}
              className="py-6 lg:py-8"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
