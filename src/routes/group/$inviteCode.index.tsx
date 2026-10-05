import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Heart, Check } from 'lucide-react'
import { getGroupNodByInvite, markInviteOpened } from '@/lib/group-nods.functions'
import { GroupCover } from '@/components/nods/group-cover'
import { signedLine } from '@/lib/group-invite-public'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/group/$inviteCode/')({
  loader: ({ params }) => getGroupNodByInvite({ data: params.inviteCode }),
  pendingComponent: InviteSkeleton,
  head: ({ loaderData }) => {
    const title = loaderData?.title
      ? `${loaderData.title} — Thirdnod`
      : 'Group card — Thirdnod'

    return {
      meta: [
        { title },
        { name: 'description', content: 'You have been invited to sign a group card on Thirdnod' },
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
        <h1 className="font-heading text-2xl font-normal text-foreground">Card not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This card may have been deleted, or the invite link is invalid.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-full bg-foreground px-6 py-2 text-sm font-medium text-background hover:opacity-90"
        >
          Go home
        </Link>
      </div>
    )
  }

  const occasion = data.occasion
  const isPublished = data.status === 'published'
  const deadlinePassed = data.deadlinePassed
  const recipient = data.recipientName
  const signers = (data.seats ?? []).filter((s) => s.filled)
  const line = signedLine(data.contributorNames ?? [], data.contributedCount ?? 0)
  // When it goes out: the scheduled send, else the sign-by date.
  const goesOut = data.scheduledPublishAt ?? data.submissionDeadline

  return (
    <div
      className="gathering-surface flex min-h-screen flex-col items-center px-4 py-10 sm:py-14"
      data-occasion={occasion ?? undefined}
      style={{
        backgroundImage:
          'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))',
      }}
    >
      <div className="w-full max-w-md">
        <p className="text-center text-xs font-medium text-[var(--gather-ink-soft)]">
          {data.organizerName} invited you to sign
        </p>
        <h1 className="sr-only">{data.title || (recipient ? `${recipient}'s card` : 'A group card')}</h1>

        <GroupCover
          occasion={occasion}
          cover={data.cover}
          recipientName={recipient ?? ''}
          title={data.title}
          line={data.description}
          className="mt-4"
        />

        {!isPublished && (
          <div className="mt-6 flex flex-col items-center gap-2 text-center">
            {signers.length > 0 && (
              <div className="flex -space-x-2" aria-hidden="true">
                {signers.slice(0, 5).map((s) =>
                  s.photoUrl ? (
                    <img key={s.id} src={s.photoUrl} alt="" className="size-8 rounded-full object-cover ring-2 ring-[var(--gather-surface)]" />
                  ) : (
                    <span
                      key={s.id}
                      className="flex size-8 items-center justify-center rounded-full bg-[var(--gather-accent)] text-xs font-semibold text-white ring-2 ring-[var(--gather-surface)]"
                    >
                      {s.name.charAt(0).toUpperCase()}
                    </span>
                  ),
                )}
              </div>
            )}
            <p className="text-sm text-[var(--gather-ink)]">{line ?? 'Be the first to sign.'}</p>
            {goesOut && !deadlinePassed && (
              <p className="text-xs text-[var(--gather-ink-soft)]">
                Goes to {recipient ?? 'them'} on{' '}
                {new Date(goesOut).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  ...(data.scheduledPublishAt ? {} : { timeZone: 'UTC' }),
                })}
              </p>
            )}
          </div>
        )}

        {/* State-dependent action */}
        <div className="mt-8">
          {isPublished ? (
            <PublishedState groupId={data.groupId} recipient={recipient} />
          ) : data.alreadyContributed ? (
            <AlreadyInState />
          ) : deadlinePassed ? (
            <LateButOpenState inviteCode={inviteCode} contributorId={contributorId} />
          ) : (
            <TakeSeatState inviteCode={inviteCode} contributorId={contributorId} />
          )}
        </div>
      </div>

      {/* Thirdnod branding */}
      <div className="mt-auto pt-12">
        <p className="flex items-center gap-1.5 text-xs text-[var(--gather-ink-soft)]">
          Made with{' '}
          <Heart className="size-3 fill-current text-[var(--gather-accent)]" />{' '}
          on{' '}
          <Link to="/" className="font-semibold text-[var(--gather-ink)] hover:underline">
            Thirdnod
          </Link>
        </p>
      </div>
    </div>
  )
}

/* ─── Action states ─────────────────────────────────────────────────────── */

function TakeSeatState({ inviteCode, contributorId }: { inviteCode: string; contributorId?: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <Link
        to="/group/$inviteCode/contribute"
        params={{ inviteCode }}
        search={{ c: contributorId }}
        className="flex h-12 w-full max-w-xs items-center justify-center rounded-full bg-[var(--gather-accent)] text-sm font-semibold text-white shadow-[0_8px_24px_-6px_var(--gather-glow)] transition-all hover:brightness-105 active:scale-[0.98]"
      >
        Sign the card
      </Link>
      <p className="text-center text-[11px] text-[var(--gather-ink-soft)]">
        No account needed. About a minute.
      </p>
    </div>
  )
}

function LateButOpenState({ inviteCode, contributorId }: { inviteCode: string; contributorId?: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-center text-sm text-[var(--gather-ink-soft)]">
        The sign-by date has passed, but you can still sign.
      </p>
      <Link
        to="/group/$inviteCode/contribute"
        params={{ inviteCode }}
        search={{ c: contributorId }}
        className={cn(
          'flex h-12 w-full max-w-xs items-center justify-center rounded-full text-sm font-semibold text-white shadow-[0_8px_24px_-6px_var(--gather-glow)] transition-all hover:brightness-105 active:scale-[0.98]',
          'bg-[var(--gather-accent)]',
        )}
      >
        Sign the card
      </Link>
      <p className="text-center text-[11px] text-[var(--gather-ink-soft)]">
        The organizer decides whether to include it.
      </p>
    </div>
  )
}

function AlreadyInState() {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex size-11 items-center justify-center rounded-full bg-[var(--gather-accent)] text-white">
        <Check className="size-5" />
      </div>
      <p className="text-center text-sm font-semibold text-[var(--gather-ink)]">
        You&rsquo;ve signed
      </p>
      <p className="text-center text-xs text-[var(--gather-ink-soft)]">
        Your card goes out with everyone else&rsquo;s.
      </p>
    </div>
  )
}

function PublishedState({
  groupId,
  recipient,
}: {
  groupId: string
  recipient: string | null
}) {
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="text-center text-sm text-[var(--gather-ink-soft)]">
        This card was sent{recipient ? ` to ${recipient}` : ''}.
      </p>
      <Link
        to="/n/group/$groupId"
        params={{ groupId }}
        className="inline-flex h-11 items-center justify-center rounded-full bg-[var(--gather-ink)] px-8 text-sm font-medium text-[var(--gather-surface)] transition-opacity hover:opacity-90"
      >
        See the card
      </Link>
    </div>
  )
}
