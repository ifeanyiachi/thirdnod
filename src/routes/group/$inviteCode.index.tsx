import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { getGroupNodByInvite, markInviteOpened } from '@/lib/group-nods.functions'
import { NodCover } from '@/components/nods/group-cover'
import { flow } from '@/components/nods/group-flow'
import { formatSignBy } from '@/lib/group-invite-links'
import { signedLine } from '@/lib/group-invite-public'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/group/$inviteCode/')({
  loader: ({ params }) => getGroupNodByInvite({ data: params.inviteCode }),
  pendingComponent: InviteSkeleton,
  head: ({ loaderData }) => {
    const title = loaderData?.title
      ? `${loaderData.title} — Thirdnod`
      : 'Group Nod — Thirdnod'

    return {
      meta: [
        { title },
        { name: 'description', content: 'You have been invited to sign a Group Nod on Thirdnod' },
      ],
    }
  },
  component: InvitePage,
})

function InviteSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-accent to-background px-4 py-12">
      <div className="w-full max-w-lg">
        <Skeleton className="mx-auto h-3 w-40 rounded-lg bg-black/5" />
        <Skeleton className="mx-auto mt-3 h-9 w-72 rounded-lg bg-black/5" />
        <Skeleton className="mt-8 h-64 w-full rounded-3xl bg-black/5" />
        <Skeleton className="mx-auto mt-8 h-12 w-full max-w-xs rounded-full bg-black/5" />
      </div>
    </div>
  )
}

function InvitePage() {
  const data = Route.useLoaderData()
  const { inviteCode } = Route.useParams()
  const [contributorId, setContributorId] = useState<string | undefined>()

  // Stamp "opened" the first time this invitee lands here. The invite link
  // carries their row id in `?c=`; read it from the URL (client-only) so the
  // route keeps no search schema. Idempotent server-side. The id is passed on
  // to the write screen so their card fills their own seat.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('c')
    if (!id) return
    setContributorId(id)
    markInviteOpened({ data: { inviteCode, contributorId: id } }).catch(() => {})
  }, [inviteCode])

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-6 text-center">
        <h1 className="text-title-lg text-foreground">Nod not found</h1>
        <p className="mt-2 text-body text-muted-foreground">
          This nod may have been deleted, or the invite link is invalid.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-full bg-foreground px-6 py-2 text-body font-medium text-background hover:opacity-90"
        >
          Go home
        </Link>
      </div>
    )
  }

  const occasion = data.occasion
  const recipient = data.recipientName
  const line = signedLine(data.contributorNames ?? [], data.contributedCount ?? 0)
  const signers = (data.seats ?? []).filter((s) => s.filled).slice(0, 5)
  const sent = data.status === 'published'
  // When it goes out: the scheduled send, else the sign-by date.
  const goesOut = data.scheduledPublishAt
    ? formatSignBy(data.scheduledPublishAt, Intl.DateTimeFormat().resolvedOptions().timeZone)
    : data.submissionDeadline
      ? formatSignBy(data.submissionDeadline)
      : null

  return (
    <main className="gathering-surface min-h-screen bg-gather-surface text-foreground" data-occasion={occasion ?? undefined}>
      <div className="mx-auto flex min-h-screen w-full max-w-[520px] flex-col items-center justify-center gap-4.5 px-5 py-8 text-center">
        <p className="text-body-lg font-semibold text-gather-ink">{data.organizerName} invited you to sign</p>
        <h1 className="sr-only">{data.title || (recipient ? `${recipient}’s nod` : 'A Group Nod')}</h1>
        <div className="w-[290px] max-w-full">
          <NodCover occasion={occasion} cover={data.cover} recipientName={recipient ?? ''} title={data.title} line={data.description} />
        </div>

        {!sent && (
          <>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
              {signers.length > 0 && (
                <div aria-hidden="true" className="flex pl-2">
                  {signers.map((s) =>
                    s.photoUrl ? (
                      <img key={s.id} src={s.photoUrl} alt="" className="-ml-2 size-9 rounded-full border-2 border-gather-surface object-cover" />
                    ) : (
                      <span
                        key={s.id}
                        className="-ml-2 grid size-9 place-items-center rounded-full border-2 border-gather-surface bg-gather-accent text-body-sm font-bold text-white"
                      >
                        {s.name.charAt(0).toUpperCase()}
                      </span>
                    ),
                  )}
                </div>
              )}
              <p className="text-body-lg font-semibold">{line ?? 'Be the first to sign.'}</p>
            </div>
            {goesOut && !data.deadlinePassed && (
              // A scheduled send shows in the reader's own timezone, which the server can't know.
              <p className="text-body-lg text-gather-ink-soft" suppressHydrationWarning>
                Goes to {recipient ?? 'them'} on {goesOut}
              </p>
            )}
          </>
        )}

        {sent ? (
          <>
            <p className="text-body-lg text-gather-ink-soft">This nod was sent{recipient ? ` to ${recipient}` : ''}.</p>
            <Link to="/n/group/$groupId" params={{ groupId: data.groupId }} className={cn(flow.primary, 'w-full')}>
              See the nod
            </Link>
          </>
        ) : data.alreadyContributed ? (
          <div className="flex flex-col items-center gap-1">
            <span className="mb-2 grid size-12 place-items-center rounded-full bg-gather-accent text-white">
              <Check aria-hidden="true" className="size-6" />
            </span>
            <p className="text-title-sm">You’ve signed</p>
            <p className="text-body-lg text-gather-ink-soft">Your card goes out with everyone else’s.</p>
          </div>
        ) : (
          <>
            {data.deadlinePassed && (
              <p className="text-body-lg text-gather-ink-soft">The sign-by date has passed, but you can still sign.</p>
            )}
            <Link
              to="/group/$inviteCode/contribute"
              params={{ inviteCode }}
              search={{ c: contributorId }}
              className={cn(flow.primary, 'w-full')}
            >
              {recipient && recipient.length <= 24 ? `Write to ${recipient}` : 'Write your card'}
            </Link>
            <p className="text-body text-gather-ink-soft">
              {data.deadlinePassed ? 'The organizer decides whether to include it.' : 'No account needed. About a minute.'}
            </p>
          </>
        )}
      </div>
    </main>
  )
}
