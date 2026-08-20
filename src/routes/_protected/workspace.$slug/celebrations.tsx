import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect, useMemo, lazy, Suspense } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import {
  CalendarHeart,
  EyeOff,
  PenLine,
  ChevronLeft,
  ChevronRight,
  Plus,
  ArrowRight,
  Cake,
  Trophy,
  Sparkles,
  Clock,
  Check,
  Send,
  Heart,
} from 'lucide-react'
import { useSendNod } from '@/components/workspace/send-nod-modal'
import { getCelebrations, toggleBirthdayOptOut } from '@/lib/workspace-milestones.functions'
import { listCards, getCard } from '@/lib/workspace-cards.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { EmptyState } from '@/components/workspace/empty-state'
import { Avatar } from '@/components/ui/avatar'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { getOccasionIcon } from '@/components/workspace/feed/card-themes'
import type { PickableMember } from '@/components/workspace/member-picker'
import { cn, formatShortDate } from '@/lib/utils'

const CreateCardDialog = lazy(() =>
  import('@/components/workspace/cards/create-card-dialog').then((m) => ({
    default: m.CreateCardDialog,
  })),
)

const AdHocCardSigningModal = lazy(() =>
  import('@/components/workspace/cards/card-signing-modal').then((m) => ({
    default: m.AdHocCardSigningModal,
  })),
)

const now = new Date()

export const Route = createFileRoute('/_protected/workspace/$slug/celebrations')({
  loader: async ({ params }) => {
    const [celebrations, openCards, myCards, allMembers] = await Promise.all([
      getCelebrations({
        data: { slug: params.slug, month: now.getMonth() + 1, year: now.getFullYear() },
      }),
      listCards({ data: { slug: params.slug, status: 'open' } }),
      listCards({ data: { slug: params.slug, createdByMe: true } }),
      getWorkspaceMembers({ data: { slug: params.slug } }),
    ])
    return { celebrations, openCards, myCards, allMembers }
  },
  component: CelebrationsPage,
})

type Celebration = Awaited<ReturnType<typeof getCelebrations>>[number]
type CardItem = Awaited<ReturnType<typeof listCards>>[number]
type TypeFilter = 'all' | 'birthday' | 'work_anniversary'

// ── Milestone visual config ──────────────────────────────────────────────
const MILESTONE = {
  birthday: {
    icon: Cake,
    label: 'Birthday',
    dot: 'bg-pink-500',
    chip: 'bg-pink-50 text-pink-700',
    tile: 'bg-pink-50 text-pink-600',
    band: 'from-pink-400 to-rose-400',
  },
  work_anniversary: {
    icon: Trophy,
    label: 'Anniversary',
    dot: 'bg-indigo-500',
    chip: 'bg-indigo-50 text-indigo-700',
    tile: 'bg-indigo-50 text-indigo-600',
    band: 'from-indigo-400 to-violet-400',
  },
} as const

function milestoneConfig(type: string) {
  return MILESTONE[type as keyof typeof MILESTONE] ?? {
    icon: Sparkles,
    label: 'Milestone',
    dot: 'bg-brand',
    chip: 'bg-accent text-brand',
    tile: 'bg-accent text-brand',
    band: 'from-brand to-amber-400',
  }
}

// Occasion header gradients for greeting-card previews
const OCCASION_HEADER: Record<string, { grad: string; text: string }> = {
  welcome: { grad: 'from-emerald-50 to-green-100/70', text: 'text-emerald-700' },
  farewell: { grad: 'from-amber-50 to-yellow-100/70', text: 'text-amber-700' },
  get_well: { grad: 'from-sky-50 to-blue-100/70', text: 'text-sky-700' },
  congratulations: { grad: 'from-violet-50 to-purple-100/70', text: 'text-violet-700' },
  thank_you: { grad: 'from-rose-50 to-pink-100/70', text: 'text-rose-700' },
  custom: { grad: 'from-stone-50 to-stone-100/70', text: 'text-stone-600' },
}
const OCCASION_LABEL: Record<string, string> = {
  welcome: 'Welcome',
  farewell: 'Farewell',
  get_well: 'Get well',
  congratulations: 'Congrats',
  thank_you: 'Thank you',
  custom: 'Card',
}

// ── Date helpers ─────────────────────────────────────────────────────────
function todayKey(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function dayDiff(dateStr: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

function relTime(diff: number): { label: string; className: string } {
  if (diff === 0) return { label: 'Today', className: 'bg-brand text-white' }
  if (diff === 1) return { label: 'Tomorrow', className: 'bg-emerald-100 text-emerald-700' }
  if (diff > 1 && diff <= 7) return { label: `In ${diff} days`, className: 'bg-emerald-100 text-emerald-700' }
  if (diff > 7) return { label: `In ${diff} days`, className: 'bg-muted text-muted-foreground' }
  if (diff === -1) return { label: 'Yesterday', className: 'bg-muted text-muted-foreground' }
  return { label: `${Math.abs(diff)} days ago`, className: 'bg-muted text-muted-foreground' }
}

function anniversaryLabel(c: Celebration): string {
  if (c.type === 'work_anniversary' && c.yearsOfService) {
    return `${c.yearsOfService} Year Anniversary`
  }
  return milestoneConfig(c.type).label
}

function CelebrationsPage() {
  const { celebrations: initial, openCards, myCards, allMembers } = Route.useLoaderData()
  const { workspace, member, user, isOwner } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const openSendNod = useSendNod()

  const [month, setMonth] = useState(now.getMonth())
  const [year, setYear] = useState(now.getFullYear())
  const [celebrations, setCelebrations] = useState<Celebration[]>(initial)
  const [loading, setLoading] = useState(false)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [showCreateCard, setShowCreateCard] = useState(false)
  const [prefillRecipient, setPrefillRecipient] = useState<PickableMember | undefined>(undefined)
  const [signingCard, setSigningCard] = useState<{
    cardEventId: string
    title: string
    occasionType: string
    cardTheme: string | null
    recipientNames: string[]
    messages: Awaited<ReturnType<typeof getCard>>['messages']
    currentUserMessage?: Awaited<ReturnType<typeof getCard>>['messages'][number]
  } | null>(null)
  const [loadingSigning, setLoadingSigning] = useState<string | null>(null)

  const isInitialMonth = month === now.getMonth() && year === now.getFullYear()

  const { isManager } = usePermissions(member.role, isOwner)
  const canCreate = isManager || workspace.allowMemberCardCreation === true

  const pickableMembers: PickableMember[] = allMembers.map((m) => ({
    userId: m.userId,
    userName: m.userName,
    userEmail: m.userEmail,
    userImage: m.userImage,
    jobTitle: m.jobTitle,
    department: m.department,
  }))

  // userId → { image, memberId, pickable }
  const memberIdMap: Record<string, string> = {}
  const userMeta: Record<string, { image: string | null; pickable: PickableMember }> = {}
  for (const m of allMembers) {
    memberIdMap[m.userId] = m.id
    userMeta[m.userId] = {
      image: m.userImage,
      pickable: {
        userId: m.userId,
        userName: m.userName,
        userEmail: m.userEmail,
        userImage: m.userImage,
        jobTitle: m.jobTitle,
        department: m.department,
      },
    }
  }

  useEffect(() => {
    if (isInitialMonth) {
      setCelebrations(initial)
      return
    }
    setLoading(true)
    getCelebrations({ data: { slug, month: month + 1, year } })
      .then((data) => setCelebrations(data))
      .catch(() => setCelebrations([]))
      .finally(() => setLoading(false))
  }, [slug, month, year, isInitialMonth, initial])

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1)
    setMonth(d.getMonth())
    setYear(d.getFullYear())
  }

  const monthLabel = new Date(year, month).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  const filtered = celebrations.filter((c) => typeFilter === 'all' || c.type === typeFilter)

  // Split into groups by relative day
  const today = todayKey()
  const groups = useMemo(() => {
    const todayEvents: Celebration[] = []
    const thisWeek: Celebration[] = []
    const later: Celebration[] = []
    const passed: Celebration[] = []
    for (const c of filtered) {
      const diff = dayDiff(c.eventDate)
      if (diff === 0) todayEvents.push(c)
      else if (diff >= 1 && diff <= 7) thisWeek.push(c)
      else if (diff > 7) later.push(c)
      else passed.push(c)
    }
    passed.sort((a, b) => b.eventDate.localeCompare(a.eventDate)) // most recent first
    return { todayEvents, thisWeek, later, passed }
  }, [filtered, today])

  const hasUpcoming =
    groups.todayEvents.length + groups.thisWeek.length + groups.later.length > 0
  const filterNoun =
    typeFilter === 'birthday'
      ? 'birthdays'
      : typeFilter === 'work_anniversary'
        ? 'anniversaries'
        : 'celebrations'

  // Featured moment — only meaningful for the current month
  const featured = useMemo(() => {
    if (!isInitialMonth) return null
    if (groups.todayEvents.length > 0) {
      return { variant: 'highlight' as const, event: groups.todayEvents[0], extra: groups.todayEvents.length - 1 }
    }
    const upcoming = [...groups.thisWeek, ...groups.later].sort((a, b) =>
      a.eventDate.localeCompare(b.eventDate),
    )
    const soonest = upcoming[0]
    if (soonest && dayDiff(soonest.eventDate) <= 14) {
      return { variant: 'warm' as const, event: soonest, extra: 0 }
    }
    return null
  }, [isInitialMonth, groups])

  // "Also soon" pills: next upcoming events excluding the featured one
  const alsoSoon = useMemo(() => {
    const upcoming = [...groups.todayEvents, ...groups.thisWeek, ...groups.later].sort((a, b) =>
      a.eventDate.localeCompare(b.eventDate),
    )
    return upcoming.filter((c) => c !== featured?.event).slice(0, 3)
  }, [groups, featured])

  async function handleOpenSigning(card: CardItem) {
    setLoadingSigning(card.id)
    try {
      const fullCard = await getCard({ data: { slug, cardEventId: card.id } })
      const recipientNames = fullCard.recipients
        .map((r) => r.name ?? r.userName ?? 'Team Member')
        .filter(Boolean) as string[]

      const currentMsg = fullCard.messages.find((m) => m.authorMemberId === member.id)

      setSigningCard({
        cardEventId: card.id,
        title: fullCard.title,
        occasionType: fullCard.occasionType,
        cardTheme: fullCard.cardTheme,
        recipientNames,
        messages: fullCard.messages.map((m) => ({
          ...m,
          authorName: m.authorName ?? m.authorUserName ?? 'Team Member',
          authorImage: m.authorImage,
        })),
        currentUserMessage: currentMsg
          ? {
              ...currentMsg,
              authorName: currentMsg.authorName ?? currentMsg.authorUserName ?? 'Team Member',
              authorImage: currentMsg.authorImage,
            }
          : undefined,
      })
    } catch {
      // Card may have been closed/delivered since page load
    } finally {
      setLoadingSigning(null)
    }
  }

  // Cards the user can sign (open, not a recipient)
  const signableCards = openCards.filter((c) => !c.isRecipient)

  // Resolve the celebrate action for a given celebration
  function celebrateFor(c: Celebration):
    | { kind: 'sign'; card: CardItem }
    | { kind: 'create'; recipient?: PickableMember }
    | null {
    const memberId = memberIdMap[c.celebrantUserId]
    if (memberId) {
      const existing = signableCards.find((card) =>
        card.recipients.some((r) => r.memberId === memberId),
      )
      if (existing) return { kind: 'sign', card: existing }
    }
    if (canCreate) return { kind: 'create', recipient: userMeta[c.celebrantUserId]?.pickable }
    return null
  }

  function runAction(action: ReturnType<typeof celebrateFor>) {
    if (!action) return
    if (action.kind === 'sign') {
      handleOpenSigning(action.card)
    } else {
      setPrefillRecipient(action.recipient)
      setShowCreateCard(true)
    }
  }

  function sendNote(userId: string) {
    openSendNod({ recipientUserId: userId })
  }

  const filterOptions: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'birthday', label: 'Birthdays' },
    { value: 'work_anniversary', label: 'Anniversaries' },
  ]

  const hasAny = celebrations.length > 0
  const anyCards = signableCards.length > 0 || myCards.length > 0

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        {/* ── Header ── */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rounded-md p-0.5 text-muted-foreground transition-colors hover:text-brand"
                aria-label="Previous month"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="tabular-nums">{monthLabel}</span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="rounded-md p-0.5 text-muted-foreground transition-colors hover:text-brand"
                aria-label="Next month"
              >
                <ChevronRight className="size-4" />
              </button>
              {!isInitialMonth && (
                <button
                  type="button"
                  onClick={() => shiftMonth(now.getMonth() - month + (now.getFullYear() - year) * 12)}
                  className="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium normal-case tracking-normal text-muted-foreground hover:text-foreground"
                >
                  Back to today
                </button>
              )}
            </div>
            <h1 className="mt-1.5 font-heading text-3xl text-foreground">Celebrations</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Birthdays, anniversaries, and cards for your team
            </p>
          </div>
          {canCreate && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() => {
                setPrefillRecipient(undefined)
                setShowCreateCard(true)
              }}
            >
              <Plus className="size-3.5" />
              Create a card
            </Button>
          )}
        </div>

        {loading ? (
          <div className="mt-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="flex animate-pulse items-center gap-4 rounded-xl border border-border bg-white p-4 shadow-sm"
              >
                <div className="size-11 rounded-full bg-muted" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-32 rounded bg-muted" />
                  <div className="h-2.5 w-24 rounded bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* ── Featured moment ── */}
            {featured && (
              <FeaturedMoment
                featured={featured}
                image={userMeta[featured.event.celebrantUserId]?.image ?? null}
                action={celebrateFor(featured.event)}
                onAct={runAction}
                onSendNote={sendNote}
                loadingSigning={loadingSigning}
                alsoSoon={alsoSoon}
                userMeta={userMeta}
              />
            )}

            {/* ── Upcoming milestones (timeline) ── */}
            {hasAny && (
              <section className="mt-9">
                <div className="mb-1 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <Clock className="size-4 text-brand" />
                    {isInitialMonth ? 'Upcoming milestones' : `Milestones in ${monthLabel}`}
                  </h2>
                  <div className="flex gap-1 rounded-lg border border-border bg-white p-0.5 text-xs">
                    {filterOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setTypeFilter(opt.value)}
                        className={cn(
                          'rounded-md px-2.5 py-1 font-medium transition-colors',
                          typeFilter === opt.value
                            ? 'bg-muted text-foreground'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filtered.length === 0 ? (
                  <EmptyState
                    icon={CalendarHeart}
                    title={`No ${filterNoun} this month`}
                    description={
                      typeFilter === 'all'
                        ? 'Birthdays and work anniversaries will show up here.'
                        : 'Try switching the milestone type above.'
                    }
                    action={
                      typeFilter !== 'all' ? (
                        <Button size="sm" variant="outline" onClick={() => setTypeFilter('all')}>
                          Show all
                        </Button>
                      ) : undefined
                    }
                  />
                ) : (
                  <div className="mt-3">
                    <TimelineGroup label="Today" items={groups.todayEvents} celebrateFor={celebrateFor} onAct={runAction} onSendNote={sendNote} loadingSigning={loadingSigning} />
                    <TimelineGroup label="This week" items={groups.thisWeek} celebrateFor={celebrateFor} onAct={runAction} onSendNote={sendNote} loadingSigning={loadingSigning} />
                    <TimelineGroup label={isInitialMonth ? 'Later this month' : monthLabel} items={groups.later} celebrateFor={celebrateFor} onAct={runAction} onSendNote={sendNote} loadingSigning={loadingSigning} />
                    {!hasUpcoming && groups.passed.length > 0 && (
                      <div className="mt-3 rounded-xl border border-dashed border-border bg-white/60 px-4 py-3 text-sm text-muted-foreground">
                        No upcoming {filterNoun}
                        {typeFilter !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setTypeFilter('all')}
                            className="ml-2 font-semibold text-brand hover:underline"
                          >
                            Show all
                          </button>
                        )}
                        <span className="ml-1">— recently passed ones are below.</span>
                      </div>
                    )}
                    <TimelineGroup label="Recently passed" hint="still worth a note" items={groups.passed} celebrateFor={celebrateFor} onAct={runAction} onSendNote={sendNote} loadingSigning={loadingSigning} />
                  </div>
                )}
              </section>
            )}

            {!hasAny && !anyCards && (
              <div className="mt-8">
                <EmptyState
                  icon={CalendarHeart}
                  title="No celebrations this month"
                  description="Birthdays and work anniversaries will show up here."
                />
              </div>
            )}

            {/* ── Team cards ── */}
            {(signableCards.length > 0 || canCreate) && (
              <section className="mt-11">
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
                    <PenLine className="size-4 text-brand" />
                    Cards to sign
                  </h2>
                  {signableCards.length > 0 && (
                    <Badge variant="count" shape="pill">
                      {signableCards.length} {signableCards.length === 1 ? 'card' : 'cards'}
                    </Badge>
                  )}
                </div>
                {signableCards.length === 0 && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    You&rsquo;re all caught up, no cards are waiting for your signature.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {signableCards.map((card) => (
                    <CardPreview
                      key={card.id}
                      card={card}
                      variant="signable"
                      onSign={() => handleOpenSigning(card)}
                      loading={loadingSigning === card.id}
                    />
                  ))}
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrefillRecipient(undefined)
                        setShowCreateCard(true)
                      }}
                      className="flex min-h-[150px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border p-5 text-center text-muted-foreground transition-colors hover:border-brand hover:bg-white hover:text-brand"
                    >
                      <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-brand">
                        <Plus className="size-5" />
                      </span>
                      <span className="text-sm font-semibold">Start a new card</span>
                      <span className="text-xs">Rally the team around someone</span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* ── My created cards ── */}
            {myCards.length > 0 && (
              <section className="mt-10">
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="text-base font-semibold text-foreground">My created cards</h2>
                  <Badge variant="count" shape="pill">
                    {myCards.length}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {myCards.map((card) => (
                    <CardPreview key={card.id} card={card} variant="created" />
                  ))}
                </div>
              </section>
            )}

            {/* ── Birthday opt-out ── */}
            {member.birthdayOptOut !== undefined && (
              <BirthdayOptOutToggle slug={slug} initialOptOut={!!member.birthdayOptOut} />
            )}
          </>
        )}
      </div>

      {/* Create Card Dialog */}
      {showCreateCard && (
        <Suspense fallback={null}>
          <CreateCardDialog
            slug={slug}
            currentUserId={user.id}
            members={pickableMembers}
            memberIdMap={memberIdMap}
            prefillRecipient={prefillRecipient}
            onClose={() => {
              setShowCreateCard(false)
              setPrefillRecipient(undefined)
            }}
          />
        </Suspense>
      )}

      {/* Signing Modal */}
      {signingCard && (
        <Suspense fallback={null}>
          <AdHocCardSigningModal
            slug={slug}
            cardEventId={signingCard.cardEventId}
            title={signingCard.title}
            occasionType={signingCard.occasionType}
            cardTheme={signingCard.cardTheme}
            recipientNames={signingCard.recipientNames}
            existingMessages={signingCard.messages}
            currentUserMessage={signingCard.currentUserMessage}
            onClose={() => setSigningCard(null)}
          />
        </Suspense>
      )}
    </div>
  )
}

// ── Featured moment (highlight / warm hero) ──────────────────────────────

type CelebrateAction =
  | { kind: 'sign'; card: CardItem }
  | { kind: 'create'; recipient?: PickableMember }
  | null

function FeaturedMoment({
  featured,
  image,
  action,
  onAct,
  onSendNote,
  loadingSigning,
  alsoSoon,
  userMeta,
}: {
  featured: { variant: 'highlight' | 'warm'; event: Celebration; extra: number }
  image: string | null
  action: CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  loadingSigning: string | null
  alsoSoon: Celebration[]
  userMeta: Record<string, { image: string | null; pickable: PickableMember }>
}) {
  const { event, variant, extra } = featured
  const config = milestoneConfig(event.type)
  const name = event.memberDisplayName ?? event.memberName ?? 'Team member'
  const firstName = name.split(' ')[0]
  const isSigning = action?.kind === 'sign' && loadingSigning === action.card.id
  const actionLabel =
    action?.kind === 'sign'
      ? isSigning ? 'Loading…' : `Sign ${firstName}'s card`
      : action?.kind === 'create'
        ? 'Create a card'
        : null

  if (variant === 'highlight') {
    return (
      <div className="relative mt-7 overflow-hidden rounded-2xl px-7 py-6 text-white shadow-lg"
        style={{ background: 'linear-gradient(135deg, #c2553a 0%, #a8452e 52%, #7d3a5a 100%)' }}>
        <ConfettiDecor />
        <div className="relative z-10 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-white/85">
          <Sparkles className="size-3.5" />
          Today's highlight
        </div>
        <div className="relative z-10 mt-4 flex flex-wrap items-end justify-between gap-5">
          <div className="flex items-center gap-4">
            <Avatar src={image} name={name} className="size-16 border-[3px] border-white/40 text-xl" />
            <div>
              <h2 className="font-heading text-2xl leading-tight">
                {event.type === 'birthday' ? `Happy birthday, ${firstName}!` : `Cheers to ${firstName}!`}
              </h2>
              <p className="mt-1 text-sm text-white/85">
                {anniversaryLabel(event)}
                {event.departmentName ? ` · ${event.departmentName}` : ''}
                {extra > 0 ? ` · +${extra} more today` : ''}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSendNote(event.celebrantUserId)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/25"
            >
              <Heart className="size-4" />
              Send a note
            </button>
            {actionLabel && (
              <button
                type="button"
                onClick={() => onAct(action)}
                disabled={isSigning}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-brand shadow-sm transition-transform hover:scale-[1.02] disabled:opacity-70"
              >
                <PenLine className="size-4" />
                {actionLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    )
  }

  // warm hero
  const rel = relTime(dayDiff(event.eventDate))
  return (
    <div className="relative mt-7 overflow-hidden rounded-2xl border border-[#f0d9c9] px-6 py-5"
      style={{
        background:
          'radial-gradient(120% 140% at 88% -20%, rgba(194,85,58,.16), transparent 55%), radial-gradient(90% 120% at 5% 120%, rgba(214,83,127,.12), transparent 50%), linear-gradient(180deg,#fffaf6,#fdf3ec)',
      }}>
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-brand">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand/60" />
          <span className="relative inline-flex size-2 rounded-full bg-brand" />
        </span>
        {dayDiff(event.eventDate) <= 7 ? 'Happening this week' : 'Coming up'}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={image} name={name} className="size-14 text-lg" />
          <div>
            <h2 className="font-heading text-xl text-foreground">
              {event.type === 'birthday' ? `${firstName} turns a year older` : `${firstName}'s ${anniversaryLabel(event).toLowerCase()}`}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', config.chip)}>
                <span className={cn('size-1.5 rounded-full', config.dot)} />
                {anniversaryLabel(event)}
              </span>
              <span className="text-sm text-muted-foreground">
                {event.departmentName ? `${event.departmentName} · ` : ''}
                {formatShortDate(event.eventDate)}
                {' · '}{rel.label}
              </span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="gap-2 bg-white"
            onClick={() => onSendNote(event.celebrantUserId)}
          >
            <Heart className="size-4" />
            Send a note
          </Button>
          {actionLabel && (
            <Button variant="brand" className="gap-2" onClick={() => onAct(action)} disabled={isSigning}>
              <PenLine className="size-4" />
              {actionLabel}
            </Button>
          )}
        </div>
      </div>

      {alsoSoon.length > 0 && (
        <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-border/80 pt-4">
          <span className="text-xs font-semibold text-muted-foreground">Also soon</span>
          {alsoSoon.map((c) => {
            const nm = c.memberDisplayName ?? c.memberName ?? 'Team member'
            return (
              <span
                key={`${c.celebrantUserId}-${c.type}-${c.eventDate}`}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-white py-1 pl-1 pr-3 text-xs shadow-sm"
              >
                <Avatar src={userMeta[c.celebrantUserId]?.image ?? null} name={nm} size="xs" />
                <span className="font-medium text-foreground">{nm.split(' ')[0]}</span>
                <span className="text-muted-foreground">· {formatShortDate(c.eventDate)}</span>
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ConfettiDecor() {
  return (
    <svg
      className="pointer-events-none absolute inset-0 size-full opacity-90"
      viewBox="0 0 600 190"
      preserveAspectRatio="none"
      aria-hidden
    >
      <g fill="#fff" opacity=".45">
        <rect x="40" y="24" width="7" height="7" rx="1.5" transform="rotate(20 43 27)" />
        <rect x="500" y="30" width="7" height="7" rx="1.5" transform="rotate(35 503 33)" />
        <rect x="560" y="120" width="6" height="6" rx="1.5" transform="rotate(-25 563 123)" />
        <circle cx="80" cy="150" r="3.5" />
        <circle cx="470" cy="150" r="3" />
        <circle cx="300" cy="20" r="3" />
      </g>
      <g stroke="#ffd9c9" strokeWidth="2" opacity=".5" fill="none">
        <path d="M180 30q6 8 0 16" />
        <path d="M420 60q7 8 0 16" />
      </g>
    </svg>
  )
}

// ── Timeline group ───────────────────────────────────────────────────────

function TimelineGroup({
  label,
  hint,
  items,
  celebrateFor,
  onAct,
  onSendNote,
  loadingSigning,
}: {
  label: string
  hint?: string
  items: Celebration[]
  celebrateFor: (c: Celebration) => CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  loadingSigning: string | null
}) {
  if (items.length === 0) return null
  return (
    <div>
      <div className="mb-1 mt-5 flex items-baseline gap-2 px-1 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground first:mt-0">
        {label}
        {hint && <span className="text-[11px] font-medium normal-case tracking-normal text-muted-foreground/70">· {hint}</span>}
      </div>
      <div className="divide-y divide-border/70">
        {items.map((c, i) => (
          <TimelineRow
            key={c.event?.id ?? `projected-${c.celebrantUserId}-${c.type}-${i}`}
            c={c}
            action={celebrateFor(c)}
            onAct={onAct}
            onSendNote={onSendNote}
            loadingSigning={loadingSigning}
          />
        ))}
      </div>
    </div>
  )
}

function TimelineRow({
  c,
  action,
  onAct,
  onSendNote,
  loadingSigning,
}: {
  c: Celebration
  action: CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  loadingSigning: string | null
}) {
  const config = milestoneConfig(c.type)
  const name = c.memberDisplayName ?? c.memberName ?? 'Team member'
  const rel = relTime(dayDiff(c.eventDate))
  const d = new Date(c.eventDate + 'T00:00:00')
  const dayNum = d.getDate()
  const weekday = d.toLocaleDateString('en-US', { weekday: 'short' })
  const isSigning = action?.kind === 'sign' && loadingSigning === action.card.id
  const actionLabel =
    action?.kind === 'sign' ? (isSigning ? 'Loading…' : 'Sign card') : action?.kind === 'create' ? 'Create a card' : null

  return (
    <div className="group flex items-center gap-4 rounded-xl px-3 py-3 transition-colors hover:bg-white">
      <div className="w-11 shrink-0 text-center">
        <div className="font-heading text-xl leading-none text-foreground">{dayNum}</div>
        <div className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">{weekday}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold text-foreground">{name}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold', config.chip)}>
            <span className={cn('size-1.5 rounded-full', config.dot)} />
            {anniversaryLabel(c)}
          </span>
          {c.departmentName && <span className="text-xs text-muted-foreground">{c.departmentName}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => onSendNote(c.celebrantUserId)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand"
        >
          <Heart className="size-3.5" />
          Send a note
        </button>
        {actionLabel && (
          <button
            type="button"
            onClick={() => onAct(action)}
            disabled={isSigning}
            className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-50"
          >
            {actionLabel}
            <ArrowRight className="size-3" />
          </button>
        )}
      </div>
      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold', rel.className)}>
        {rel.label}
      </span>
    </div>
  )
}

// ── Greeting-card preview ────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  draft: { label: 'Draft', color: 'bg-muted text-muted-foreground', icon: PenLine },
  open: { label: 'Open', color: 'bg-green-100 text-green-700', icon: Clock },
  closed: { label: 'Closed', color: 'bg-amber-100 text-amber-700', icon: Check },
  delivered: { label: 'Delivered', color: 'bg-blue-100 text-blue-700', icon: Send },
}

function CardPreview({
  card,
  variant,
  onSign,
  loading,
}: {
  card: CardItem
  variant: 'signable' | 'created'
  onSign?: () => void
  loading?: boolean
}) {
  const header = OCCASION_HEADER[card.occasionType] ?? OCCASION_HEADER.custom
  const OccasionIcon = getOccasionIcon(card.occasionType)
  const statusConfig = STATUS_CONFIG[card.status] ?? STATUS_CONFIG.draft
  const StatusIcon = statusConfig.icon

  const recipientNames = card.recipients.map((r) => r.name?.split(' ')[0]).filter(Boolean)
  const recipientLabel =
    recipientNames.length === 0
      ? 'the team'
      : recipientNames.length <= 2
        ? recipientNames.join(' & ')
        : `${recipientNames.slice(0, 2).join(', ')} +${recipientNames.length - 2}`

  const deadlineLabel = card.closesAt
    ? new Date(card.closesAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null
  const daysToClose = card.closesAt ? dayDiff(new Date(card.closesAt).toISOString().slice(0, 10)) : null
  const urgent = daysToClose !== null && daysToClose <= 1

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
      <div className={cn('bg-gradient-to-br px-4 pb-4 pt-4', header.grad)}>
        <div className={cn('flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide', header.text)}>
          <OccasionIcon className="size-3.5" />
          {OCCASION_LABEL[card.occasionType] ?? 'Card'}
        </div>
        <h3 className="mt-2 line-clamp-2 font-heading text-lg leading-snug text-foreground">{card.title}</h3>
        <p className="mt-1 text-xs text-muted-foreground">For {recipientLabel}</p>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4 pt-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <PenLine className="size-3.5" />
          <span className="font-medium text-foreground">{card.signatureCount}</span>
          {card.signatureCount === 1 ? 'signature' : 'signatures'}
        </div>
        <div className="mt-auto flex items-center justify-between">
          {variant === 'created' ? (
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold', statusConfig.color)}>
              <StatusIcon className="size-3" />
              {statusConfig.label}
            </span>
          ) : (
            <span className={cn('flex items-center gap-1 text-[11px] font-medium', urgent ? 'text-red-600' : 'text-muted-foreground')}>
              <Clock className="size-3" />
              {deadlineLabel ? (urgent ? 'Closes soon' : `Closes ${deadlineLabel}`) : 'Open'}
            </span>
          )}
          {variant === 'signable' && (
            <button
              type="button"
              onClick={onSign}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-foreground/90 disabled:opacity-60"
            >
              <PenLine className="size-3" />
              {loading ? 'Loading…' : 'Sign'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Birthday Opt-Out Toggle ──────────────────────────────────────────────

function BirthdayOptOutToggle({ slug, initialOptOut }: { slug: string; initialOptOut: boolean }) {
  const [optOut, setOptOut] = useState(initialOptOut)
  const [saving, setSaving] = useState(false)

  async function handleToggle(value: boolean) {
    setSaving(true)
    try {
      await toggleBirthdayOptOut({ data: { slug, optOut: value } })
      setOptOut(value)
    } catch {
      // revert on failure
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-10 flex items-center justify-between rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <EyeOff className="size-4 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Hide my birthday from the team</span>
      </div>
      <Switch checked={optOut} onCheckedChange={handleToggle} disabled={saving} />
    </div>
  )
}
