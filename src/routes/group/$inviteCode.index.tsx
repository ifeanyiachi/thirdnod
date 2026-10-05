import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Clock, Heart, Check } from 'lucide-react'
import { getGroupNodByInvite, markInviteOpened } from '@/lib/group-nods.functions'
import { GatheringSurface, type GatheringSeat } from '@/components/nods/gathering-surface'
import { getOccasion } from '@/lib/occasions'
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
        { name: 'description', content: 'You have been invited to contribute to a group nod on Thirdnod' },
      ],
    }
  },
  component: InvitePage,
})

function InviteSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fef0ec] to-[#faf7f4] px-4 py-12">
      <div className="w-full max-w-lg">
        <Skeleton className="mx-auto h-3 w-40 rounded-lg bg-black/5" />
        <Skeleton className="mx-auto mt-3 h-9 w-72 rounded-lg bg-black/5" />
        <Skeleton className="mt-8 h-64 w-full rounded-3xl bg-black/5" />
        <Skeleton className="mx-auto mt-8 h-12 w-full max-w-xs rounded-full bg-black/5" />
      </div>
    </div>
  )
}

function daysUntil(date: Date): number {
  const now = new Date()
  const diff = date.getTime() - now.getTime()
  return Math.ceil(diff / (1000 * 60 * 60 * 24))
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
        <h1 className="font-heading text-2xl font-normal text-foreground">Group nod not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This group nod may have been deleted or the invite link is invalid.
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
  const occ = getOccasion(occasion)
  const isPublished = data.status === 'published'
  const deadlinePassed = data.deadlinePassed
  const daysLeft = data.submissionDeadline
    ? daysUntil(new Date(data.submissionDeadline))
    : null

  const contributedCount = data.contributedCount ?? 0
  const recipient = data.recipientName

  // Real seats already at the table.
  const seats: GatheringSeat[] = (data.seats ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    filled: s.filled,
    photoUrl: s.photoUrl,
    isOrganizer: s.isOrganizer,
  }))

  // On first visit, add the empty chair with the guest's spot so the room reads
  // as "waiting for you." Not shown once they've joined or the nod is closed.
  const canStillJoin = !isPublished
  const showYourSeat = canStillJoin && !data.alreadyContributed
  const surfaceSeats = showYourSeat
    ? [...seats, { id: 'you', name: 'Your seat', filled: false } satisfies GatheringSeat]
    : seats

  // Headline: prefer the organizer's title, else compose from occasion + name.
  const headline =
    data.title ||
    (recipient && occ ? `${recipient}'s ${occ.label}` : recipient ? `A gathering for ${recipient}` : 'A gathering')

  const alreadyHereLabel =
    contributedCount === 0
      ? 'The table is set. Be the first to take your seat.'
      : `${contributedCount} ${contributedCount === 1 ? 'person is' : 'people are'} already here.`

  return (
    <div
      className="gathering-surface flex min-h-screen flex-col items-center px-4 py-12 sm:py-16"
      data-occasion={occasion ?? undefined}
      style={{
        backgroundImage:
          'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))',
      }}
    >
      <div className="w-full max-w-lg">
        {/* Eyebrow */}
        <p className="text-center text-[11px] font-semibold uppercase tracking-widest text-[var(--gather-accent)]">
          {occ ? `${occ.emoji} ${data.organizerName} saved you a seat` : `${data.organizerName} saved you a seat`}
        </p>

        {/* Headline */}
        <h1 className="mt-2 text-balance text-center font-heading text-3xl font-normal leading-tight text-[var(--gather-ink)] sm:text-4xl">
          {headline}
        </h1>

        {!isPublished && (
          <p className="mt-3 text-center text-sm text-[var(--gather-ink-soft)]">
            {alreadyHereLabel}
          </p>
        )}

        {/* The room */}
        <div className="mt-8">
          <GatheringSurface
            occasion={occasion}
            seats={surfaceSeats}
            size="md"
            emptyLabel="The table's set. Now bring people in."
          />
        </div>

        {/* Deadline */}
        {data.submissionDeadline && !deadlinePassed && daysLeft !== null && (
          <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-[var(--gather-ink-soft)]">
            <Clock className="size-3.5" />
            <span className="font-semibold text-[var(--gather-ink)]">
              {daysLeft} {daysLeft === 1 ? 'day' : 'days'} left
            </span>{' '}
            to slip in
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
          Powered by{' '}
          <Heart className="size-3 fill-current text-[var(--gather-accent)]" />{' '}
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
        Take your seat
      </Link>
      <p className="text-center text-[11px] text-[var(--gather-ink-soft)]">
        No account needed. Takes less than a minute.
      </p>
    </div>
  )
}

function LateButOpenState({ inviteCode, contributorId }: { inviteCode: string; contributorId?: string }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <p className="text-center text-sm text-[var(--gather-ink-soft)]">
        Running late? There's still a seat.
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
        Slip in anyway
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
        You're at the table.
      </p>
      <p className="text-center text-xs text-[var(--gather-ink-soft)]">
        Your card is waiting with everyone else's.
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
        This gathering has been handed {recipient ? `to ${recipient}` : 'over'}.
      </p>
      <Link
        to="/n/group/$groupId"
        params={{ groupId }}
        className="inline-flex h-11 items-center justify-center rounded-full bg-[var(--gather-ink)] px-8 text-sm font-medium text-[var(--gather-surface)] transition-opacity hover:opacity-90"
      >
        See the room
      </Link>
    </div>
  )
}
