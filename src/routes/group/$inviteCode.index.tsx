import { createFileRoute, Link } from '@tanstack/react-router'
import { Clock, Heart, Check, Sparkles, AlertTriangle } from 'lucide-react'
import { getGroupNodByInvite } from '@/lib/group-nods.functions'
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
      <div className="flex w-full max-w-md flex-col items-center rounded-3xl px-8 pb-10 pt-10" style={{ backgroundColor: '#fde8da' }}>
        <Skeleton className="size-16 rounded-full bg-white/40" />
        <Skeleton className="mt-5 h-7 w-64 rounded-lg bg-white/40" />
        <Skeleton className="mt-3 h-4 w-40 rounded-lg bg-white/40" />
        <Skeleton className="mt-2 h-3 w-32 rounded-lg bg-white/40" />
        <Skeleton className="mt-5 h-3 w-36 rounded-lg bg-white/40" />
        <Skeleton className="mt-8 h-12 w-full rounded-full bg-white/40" />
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

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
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

  const isPublished = data.status === 'published'
  const deadlinePassed = data.deadlinePassed
  const daysLeft = data.submissionDeadline
    ? daysUntil(new Date(data.submissionDeadline))
    : null

  const contributorNames = data.contributorNames ?? []
  const contributedCount = data.contributedCount ?? 0

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fef0ec] to-[#faf7f4] px-4 py-12">
      <div
        className="relative w-full max-w-md overflow-hidden rounded-3xl shadow-lg"
        style={{ backgroundColor: '#fde8da' }}
      >
        {/* Sparkle particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {[
            { top: 30, left: 20, size: 6, delay: 0 },
            { top: 50, right: 30, size: 4, delay: 1.5 },
            { bottom: 80, left: 40, size: 5, delay: 3 },
            { bottom: 40, right: 25, size: 6, delay: 4.5 },
            { top: 100, left: 60, size: 3, delay: 2 },
            { bottom: 120, right: 50, size: 4, delay: 5.5 },
          ].map((s, i) => (
            <span
              key={i}
              className="absolute block animate-sparkle-drift rounded-full bg-brand/30"
              style={{
                top: s.top,
                bottom: s.bottom,
                left: s.left,
                right: s.right,
                width: s.size,
                height: s.size,
                animationDelay: `${s.delay}s`,
              }}
            />
          ))}
        </div>

        <div className="relative flex flex-col items-center px-8 pb-10 pt-10">
          {/* Icon */}
          <div className="flex size-16 items-center justify-center rounded-full bg-white/60">
            <Sparkles className="size-7 text-brand" />
          </div>

          {/* Eyebrow */}
          <p className="mt-5 text-center text-[11px] font-semibold uppercase tracking-widest text-brand">
            You're invited
          </p>

          {/* Headline */}
          <h1 className="mt-2 text-center font-heading text-xl font-normal leading-snug tracking-tight text-foreground">
            {data.recipientName
              ? `Help celebrate\n${data.recipientName}`
              : data.title || 'You\'re invited to contribute'}
          </h1>

          {data.title && data.recipientName && (
            <p className="mt-2 text-center text-sm text-foreground/70">
              {data.title}
            </p>
          )}

          {data.organizerName && (
            <p className="mt-2 text-center text-xs text-foreground/60">
              Organized by <span className="font-semibold text-foreground">{data.organizerName}</span>
            </p>
          )}

          {/* Social proof — contributor avatars + names */}
          {contributedCount > 0 && (
            <div className="mt-5 flex flex-col items-center gap-1.5">
              <div className="flex items-center">
                {/* Avatar stack */}
                <div className="flex -space-x-1.5">
                  {contributorNames.slice(0, 3).map((name, i) => (
                    <div
                      key={i}
                      className="flex size-6 items-center justify-center rounded-full border-2 border-[#fde8da] text-[10px] font-bold text-white"
                      style={{
                        backgroundColor: [
                          '#c2553a',
                          '#9b918a',
                          '#6b5f54',
                        ][i % 3],
                        animationDelay: `${i * 80}ms`,
                      }}
                    >
                      {name.charAt(0).toUpperCase()}
                    </div>
                  ))}
                </div>

                <span className="ml-2 text-xs text-foreground/70">
                  {contributorNames.length > 0 && (
                    <>
                      <span className="font-semibold text-foreground">
                        {contributorNames.slice(0, 2).join(', ')}
                      </span>
                      {contributedCount > 2 && (
                        <> + {contributedCount - 2} {contributedCount - 2 === 1 ? 'other' : 'others'}</>
                      )}
                    </>
                  )}
                </span>
              </div>
              <p className="text-xs text-foreground/60">
                {contributedCount === 1 ? 'has' : 'have'} written {contributedCount === 1 ? 'a message' : 'messages'}
              </p>
            </div>
          )}

          {contributedCount === 0 && (
            <p className="mt-5 text-xs text-foreground/60">
              Be the first to write a message
            </p>
          )}

          {/* Progress bar */}
          {contributedCount > 0 && (
            <div className="mt-4 h-1 w-full max-w-[200px] overflow-hidden rounded-full bg-foreground/10">
              <div
                className="h-full rounded-full bg-brand transition-all duration-500"
                style={{
                  width: `${Math.min(100, (contributedCount / Math.max(contributedCount + 2, 5)) * 100)}%`,
                }}
              />
            </div>
          )}

          {/* Deadline */}
          {data.submissionDeadline && !deadlinePassed && daysLeft !== null && (
            <div className="mt-3 flex items-center gap-1.5 text-xs text-foreground/70">
              <Clock className="size-3.5" />
              <span className="font-semibold text-foreground">{daysLeft} {daysLeft === 1 ? 'day' : 'days'} left</span>
              {' '}to contribute
            </div>
          )}

          {/* State-dependent CTA */}
          <div className="mt-8 w-full">
            {isPublished ? (
              <div className="flex flex-col items-center gap-3">
                <p className="text-center text-sm text-foreground/70">
                  This group nod has already been published.
                </p>
                <Link
                  to="/n/group/$groupId"
                  params={{ groupId: data.groupId }}
                  className="inline-flex h-11 items-center justify-center rounded-full bg-foreground px-8 text-sm font-medium text-background transition-opacity hover:opacity-90"
                >
                  View group nod
                </Link>
              </div>
            ) : deadlinePassed ? (
              <div className="flex flex-col items-center gap-4">
                {/* Late submission state — warm warning, not hard block */}
                <div className="w-full rounded-xl bg-amber-50 px-4 py-3 text-center">
                  <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-amber-700">
                    <AlertTriangle className="size-3.5" />
                    Deadline has passed
                  </div>
                  <p className="mt-1 text-[11px] text-amber-600">
                    You can still submit — the organizer will decide whether to include it
                  </p>
                </div>
                <Link
                  to="/group/$inviteCode/contribute"
                  params={{ inviteCode }}
                  className={cn(
                    'flex h-12 w-full items-center justify-center rounded-full text-sm font-semibold transition-opacity hover:opacity-90',
                    'bg-amber-600 text-white',
                  )}
                >
                  Submit late message
                </Link>
              </div>
            ) : data.alreadyContributed ? (
              <div className="flex flex-col items-center gap-2">
                <div className="flex size-10 items-center justify-center rounded-full bg-green-100">
                  <Check className="size-5 text-green-600" />
                </div>
                <p className="text-center text-sm font-medium text-foreground">
                  You've already contributed!
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                <Link
                  to="/group/$inviteCode/contribute"
                  params={{ inviteCode }}
                  className="flex h-12 w-full items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background transition-all hover:opacity-90 active:scale-[0.98]"
                >
                  Write your message
                </Link>
                <p className="text-center text-[11px] text-foreground/50">
                  No account needed — takes less than a minute
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Thirdnod branding */}
      <div className="fixed bottom-6 left-0 right-0 flex justify-center">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          Powered by{' '}
          <Heart className="size-3 fill-current text-red-400" />{' '}
          <Link to="/" className="font-semibold text-foreground hover:underline">
            Thirdnod
          </Link>
        </p>
      </div>

      {/* Sparkle animation */}
      <style>{`
        @keyframes sparkle-drift {
          0%, 100% { opacity: 0; transform: translateY(0) scale(0.5); }
          20% { opacity: 1; transform: translateY(-8px) scale(1); }
          80% { opacity: 0.6; transform: translateY(8px) scale(0.8); }
        }
        .animate-sparkle-drift {
          animation: sparkle-drift 8s ease-in-out infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-sparkle-drift { animation: none; opacity: 0; }
        }
      `}</style>
    </div>
  )
}
