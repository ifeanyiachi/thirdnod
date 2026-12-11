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
  List,
  CalendarDays,
  CalendarRange,
  ExternalLink,
  Trash2,
} from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { useSendNod } from '@/components/workspace/send-nod-modal'
import {
  getCelebrations,
  getCelebrationsYear,
  toggleBirthdayOptOut,
} from '@/lib/workspace-milestones.functions'
import {
  listCards,
  getCard,
  closeCard,
  deliverCard,
  deleteCard,
  openCard,
} from '@/lib/workspace-cards.functions'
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
type YearMarker = Awaited<ReturnType<typeof getCelebrationsYear>>[number]
type CardItem = Awaited<ReturnType<typeof listCards>>[number]
type FullCard = Awaited<ReturnType<typeof getCard>>
type TypeFilter = 'all' | 'birthday' | 'work_anniversary'
type CelebrationView = 'list' | 'calendar'
type CalendarMode = 'month' | 'year'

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
    dot: 'bg-contributor',
    chip: 'bg-contributor-soft text-contributor-strong',
    tile: 'bg-contributor-soft text-contributor-strong',
    band: 'from-indigo-400 to-violet-400',
  },
} as const

function milestoneConfig(type: string) {
  return MILESTONE[type as keyof typeof MILESTONE] ?? {
    icon: Sparkles,
    label: 'Milestone',
    dot: 'bg-brand',
    chip: 'bg-accent text-brand-strong',
    tile: 'bg-accent text-brand-strong',
    band: 'from-brand to-amber-400',
  }
}

// Occasion header gradients for greeting-card previews
const OCCASION_HEADER: Record<string, { grad: string; text: string }> = {
  welcome: { grad: 'from-emerald-50 to-green-100/70', text: 'text-success-strong' },
  farewell: { grad: 'from-amber-50 to-yellow-100/70', text: 'text-warning-strong' },
  get_well: { grad: 'from-sky-50 to-blue-100/70', text: 'text-info-strong' },
  congratulations: { grad: 'from-violet-50 to-purple-100/70', text: 'text-contributor-strong' },
  thank_you: { grad: 'from-rose-50 to-pink-100/70', text: 'text-rose-700' },
  custom: { grad: 'from-stone-50 to-stone-100/70', text: 'text-muted-foreground' },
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
  if (diff === 1) return { label: 'Tomorrow', className: 'bg-success-soft text-success-strong' }
  if (diff > 1 && diff <= 7) return { label: `In ${diff} days`, className: 'bg-success-soft text-success-strong' }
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
  const {
    celebrations: initial,
    openCards: openCardsInitial,
    myCards: myCardsInitial,
    allMembers,
  } = Route.useLoaderData()
  const { workspace, member, user, isOwner } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const openSendNod = useSendNod()

  const [openCards, setOpenCards] = useState<CardItem[]>(openCardsInitial)
  const [myCards, setMyCards] = useState<CardItem[]>(myCardsInitial)
  const [detailCard, setDetailCard] = useState<FullCard | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  const [month, setMonth] = useState(now.getMonth())
  const [year, setYear] = useState(now.getFullYear())
  const [celebrations, setCelebrations] = useState<Celebration[]>(initial)
  const [loading, setLoading] = useState(false)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [view, setView] = useState<CelebrationView>('list')
  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month')
  const [yearMarkers, setYearMarkers] = useState<YearMarker[] | null>(null)
  const [loadingYear, setLoadingYear] = useState(false)
  const [dayFilter, setDayFilter] = useState<string | null>(null)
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

  // Fetch year-wide markers on demand when the Year overview is shown.
  useEffect(() => {
    if (view !== 'calendar' || calendarMode !== 'year') return
    let cancelled = false
    setLoadingYear(true)
    getCelebrationsYear({ data: { slug, year } })
      .then((data) => {
        if (!cancelled) setYearMarkers(data)
      })
      .catch(() => {
        if (!cancelled) setYearMarkers([])
      })
      .finally(() => {
        if (!cancelled) setLoadingYear(false)
      })
    return () => {
      cancelled = true
    }
  }, [slug, year, view, calendarMode])

  function shiftMonth(delta: number) {
    const d = new Date(year, month + delta, 1)
    setMonth(d.getMonth())
    setYear(d.getFullYear())
  }

  function selectCalendarMonth(monthIndex: number) {
    setMonth(monthIndex)
    setCalendarMode('month')
  }

  function selectCalendarDay(dateStr: string) {
    setDayFilter(dateStr)
    setView('list')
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

  // Refetch both card lists after a mutation so previews + counts stay in sync.
  async function refreshCards() {
    const [open, mine] = await Promise.all([
      listCards({ data: { slug, status: 'open' } }),
      listCards({ data: { slug, createdByMe: true } }),
    ])
    setOpenCards(open)
    setMyCards(mine)
  }

  async function openCardDetail(cardId: string) {
    setLoadingDetail(true)
    try {
      const full = await getCard({ data: { slug, cardEventId: cardId } })
      setDetailCard(full)
    } catch {
      // Card may have been closed/delivered/deleted since page load
    } finally {
      setLoadingDetail(false)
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


  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        {/* ── Header ── */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-eyebrow uppercase text-brand-strong">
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
                  className="ml-1 rounded-full bg-muted px-2 py-0.5 text-micro font-medium normal-case tracking-normal text-muted-foreground hover:text-foreground"
                >
                  Back to today
                </button>
              )}
            </div>
            <h1 className="mt-1.5 text-headline text-foreground">Celebrations</h1>
            <p className="mt-1 text-body text-muted-foreground">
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

            {/* ── Upcoming milestones (list ⇄ calendar) ── */}
            <section className="mt-9">
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-body-lg font-semibold text-foreground">
                  <Clock className="size-4 text-brand" />
                  {isInitialMonth ? 'Upcoming milestones' : `Milestones in ${monthLabel}`}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex gap-1 rounded-lg border border-border bg-white p-0.5 text-caption">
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
                  <div className="flex gap-1 rounded-lg border border-border bg-white p-0.5 text-caption">
                    <button
                      type="button"
                      onClick={() => {
                        setView('list')
                        setDayFilter(null)
                      }}
                      className={cn(
                        'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                        view === 'list'
                          ? 'bg-muted text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <List className="size-3.5" />
                      List
                    </button>
                    <button
                      type="button"
                      onClick={() => setView('calendar')}
                      className={cn(
                        'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
                        view === 'calendar'
                          ? 'bg-muted text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <CalendarDays className="size-3.5" />
                      Calendar
                    </button>
                  </div>
                </div>
              </div>

              {view === 'calendar' ? (
                <CelebrationCalendar
                  month={month}
                  year={year}
                  mode={calendarMode}
                  onModeChange={setCalendarMode}
                  monthCelebrations={filtered}
                  yearMarkers={yearMarkers}
                  loadingYear={loadingYear}
                  typeFilter={typeFilter}
                  monthLabel={monthLabel}
                  onShiftMonth={shiftMonth}
                  onSelectMonth={selectCalendarMonth}
                  onSelectDay={selectCalendarDay}
                  celebrateFor={celebrateFor}
                  onAct={runAction}
                  onSendNote={sendNote}
                  loadingSigning={loadingSigning}
                  userMeta={userMeta}
                />
              ) : dayFilter ? (
                <DayFilteredList
                  dayFilter={dayFilter}
                  items={filtered.filter((c) => c.eventDate === dayFilter)}
                  onClear={() => setDayFilter(null)}
                  celebrateFor={celebrateFor}
                  onAct={runAction}
                  onSendNote={sendNote}
                  loadingSigning={loadingSigning}
                />
              ) : filtered.length === 0 ? (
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
                    <div className="mt-3 rounded-xl border border-dashed border-border bg-white/60 px-4 py-3 text-body text-muted-foreground">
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

            {/* ── Team cards ── */}
            {(signableCards.length > 0 || canCreate) && (
              <section className="mt-11">
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="flex items-center gap-2 text-body-lg font-semibold text-foreground">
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
                  <p className="mb-3 text-body text-muted-foreground">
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
                      onOpenDetail={() => openCardDetail(card.id)}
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
                      <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-brand-strong">
                        <Plus className="size-5" />
                      </span>
                      <span className="text-body font-semibold">Start a new card</span>
                      <span className="text-caption">Rally the team around someone</span>
                    </button>
                  )}
                </div>
              </section>
            )}

            {/* ── My created cards ── */}
            {myCards.length > 0 && (
              <section className="mt-10">
                <div className="mb-3 flex items-center gap-2">
                  <h2 className="text-body-lg font-semibold text-foreground">My created cards</h2>
                  <Badge variant="count" shape="pill">
                    {myCards.length}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {myCards.map((card) => (
                    <CardPreview
                      key={card.id}
                      card={card}
                      variant="created"
                      onOpenDetail={() => openCardDetail(card.id)}
                    />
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
            onClose={() => {
              setSigningCard(null)
              refreshCards()
              if (detailCard) openCardDetail(detailCard.id)
            }}
          />
        </Suspense>
      )}

      {/* Card detail drawer */}
      <CardDetailDrawer
        card={detailCard}
        loading={loadingDetail}
        isManager={isManager}
        onClose={() => setDetailCard(null)}
        onSign={() => detailCard && handleOpenSigning({ id: detailCard.id } as CardItem)}
        onAfterMutation={async () => {
          const id = detailCard?.id
          await refreshCards()
          if (id) await openCardDetail(id)
        }}
        onDeleted={() => {
          setDetailCard(null)
          refreshCards()
        }}
        slug={slug}
      />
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
        <div className="relative z-10 flex items-center gap-2 text-eyebrow uppercase text-white/85">
          <Sparkles className="size-3.5" />
          Today's highlight
        </div>
        <div className="relative z-10 mt-4 flex flex-wrap items-end justify-between gap-5">
          <div className="flex items-center gap-4">
            <Avatar src={image} name={name} className="size-16 border-[3px] border-white/40 text-title font-normal" />
            <div>
              <h2 className="text-title-lg leading-tight">
                {event.type === 'birthday' ? `Happy birthday, ${firstName}!` : `Cheers to ${firstName}!`}
              </h2>
              <p className="mt-1 text-body text-white/85">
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
              className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-2.5 text-body font-semibold text-white transition-colors hover:bg-white/25"
            >
              <Heart className="size-4" />
              Send a note
            </button>
            {actionLabel && (
              <button
                type="button"
                onClick={() => onAct(action)}
                disabled={isSigning}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-body font-bold text-brand-strong shadow-sm transition-transform hover:scale-[1.02] disabled:opacity-70"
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
    <div className="relative mt-7 overflow-hidden rounded-2xl border border-brand-edge px-6 py-5"
      style={{
        background:
          'radial-gradient(120% 140% at 88% -20%, rgba(194,85,58,.16), transparent 55%), radial-gradient(90% 120% at 5% 120%, rgba(214,83,127,.12), transparent 50%), linear-gradient(180deg,#fffaf6,#fdf3ec)',
      }}>
      <div className="flex items-center gap-2 text-eyebrow uppercase text-brand-strong">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand/60" />
          <span className="relative inline-flex size-2 rounded-full bg-brand" />
        </span>
        {dayDiff(event.eventDate) <= 7 ? 'Happening this week' : 'Coming up'}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar src={image} name={name} className="size-14 text-title-sm font-normal" />
          <div>
            <h2 className="text-title text-foreground">
              {event.type === 'birthday' ? `${firstName} turns a year older` : `${firstName}'s ${anniversaryLabel(event).toLowerCase()}`}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-caption font-semibold', config.chip)}>
                <span className={cn('size-1.5 rounded-full', config.dot)} />
                {anniversaryLabel(event)}
              </span>
              <span className="text-body text-muted-foreground">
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
          <span className="text-caption font-semibold text-muted-foreground">Also soon</span>
          {alsoSoon.map((c) => {
            const nm = c.memberDisplayName ?? c.memberName ?? 'Team member'
            return (
              <span
                key={`${c.celebrantUserId}-${c.type}-${c.eventDate}`}
                className="inline-flex items-center gap-2 rounded-full border border-border bg-white py-1 pl-1 pr-3 text-caption shadow-sm"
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
      <div className="mb-1 mt-5 flex items-baseline gap-2 px-1 text-eyebrow uppercase text-muted-foreground first:mt-0">
        {label}
        {hint && <span className="text-micro font-medium normal-case tracking-normal text-muted-foreground">· {hint}</span>}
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
        <div className="text-title leading-none text-foreground">{dayNum}</div>
        <div className="mt-0.5 text-eyebrow uppercase text-muted-foreground">{weekday}</div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-body font-semibold text-foreground">{name}</div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-micro font-semibold', config.chip)}>
            <span className={cn('size-1.5 rounded-full', config.dot)} />
            {anniversaryLabel(c)}
          </span>
          {c.departmentName && <span className="text-caption text-muted-foreground">{c.departmentName}</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
        <button
          type="button"
          onClick={() => onSendNote(c.celebrantUserId)}
          className="inline-flex items-center gap-1 text-caption font-semibold text-muted-foreground hover:text-brand-strong"
        >
          <Heart className="size-3.5" />
          Send a note
        </button>
        {actionLabel && (
          <button
            type="button"
            onClick={() => onAct(action)}
            disabled={isSigning}
            className="inline-flex items-center gap-1 text-caption font-semibold text-brand-strong hover:underline disabled:opacity-50"
          >
            {actionLabel}
            <ArrowRight className="size-3" />
          </button>
        )}
      </div>
      <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-caption font-semibold', rel.className)}>
        {rel.label}
      </span>
    </div>
  )
}

// ── Day-filtered list (from a calendar day click) ────────────────────────

function DayFilteredList({
  dayFilter,
  items,
  onClear,
  celebrateFor,
  onAct,
  onSendNote,
  loadingSigning,
}: {
  dayFilter: string
  items: Celebration[]
  onClear: () => void
  celebrateFor: (c: Celebration) => CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  loadingSigning: string | null
}) {
  const label = new Date(dayFilter + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  return (
    <div className="mt-3">
      <div className="mb-2 flex items-center justify-between rounded-lg bg-accent px-3 py-2 text-body">
        <span className="font-medium text-brand">Celebrations on {label}</span>
        <button
          type="button"
          onClick={onClear}
          className="text-caption font-semibold text-muted-foreground hover:text-foreground"
        >
          Clear
        </button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-white/60 px-4 py-3 text-body text-muted-foreground">
          Nothing on this day.
        </p>
      ) : (
        <div className="divide-y divide-border/70">
          {items.map((c, i) => (
            <TimelineRow
              key={c.event?.id ?? `day-${c.celebrantUserId}-${c.type}-${i}`}
              c={c}
              action={celebrateFor(c)}
              onAct={onAct}
              onSendNote={onSendNote}
              loadingSigning={loadingSigning}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Calendar (Month grid + Year overview) ────────────────────────────────

const CAL_TYPE = {
  birthday: { dot: 'bg-pink-500', chip: 'bg-pink-50 text-pink-700' },
  work_anniversary: { dot: 'bg-contributor', chip: 'bg-contributor-soft text-contributor-strong' },
} as const

function calType(type: string) {
  return CAL_TYPE[type as keyof typeof CAL_TYPE] ?? { dot: 'bg-brand', chip: 'bg-accent text-brand-strong' }
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function dateKey(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

type CalendarUserMeta = Record<string, { image: string | null; pickable: PickableMember }>

function CelebrationCalendar({
  month,
  year,
  mode,
  onModeChange,
  monthCelebrations,
  yearMarkers,
  loadingYear,
  typeFilter,
  monthLabel,
  onShiftMonth,
  onSelectMonth,
  onSelectDay,
  celebrateFor,
  onAct,
  onSendNote,
  loadingSigning,
  userMeta,
}: {
  month: number
  year: number
  mode: CalendarMode
  onModeChange: (m: CalendarMode) => void
  monthCelebrations: Celebration[]
  yearMarkers: YearMarker[] | null
  loadingYear: boolean
  typeFilter: TypeFilter
  monthLabel: string
  onShiftMonth: (delta: number) => void
  onSelectMonth: (monthIndex: number) => void
  onSelectDay: (dateStr: string) => void
  celebrateFor: (c: Celebration) => CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  loadingSigning: string | null
  userMeta: CalendarUserMeta
}) {
  return (
    <div className="mt-3 rounded-2xl border border-border bg-white p-3 shadow-sm sm:p-4">
      {/* Sub-header: Month/Year switch + navigation */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-lg border border-border bg-white p-0.5 text-caption">
          <button
            type="button"
            onClick={() => onModeChange('month')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
              mode === 'month' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <CalendarDays className="size-3.5" />
            Month
          </button>
          <button
            type="button"
            onClick={() => onModeChange('year')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors',
              mode === 'year' ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <CalendarRange className="size-3.5" />
            Year
          </button>
        </div>
        <div className="flex items-center gap-1 text-body font-semibold text-foreground">
          <button
            type="button"
            onClick={() => onShiftMonth(mode === 'year' ? -12 : -1)}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:text-brand"
            aria-label={mode === 'year' ? 'Previous year' : 'Previous month'}
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-28 text-center tabular-nums">
            {mode === 'year' ? year : monthLabel}
          </span>
          <button
            type="button"
            onClick={() => onShiftMonth(mode === 'year' ? 12 : 1)}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:text-brand"
            aria-label={mode === 'year' ? 'Next year' : 'Next month'}
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      {mode === 'month' ? (
        <MonthGrid
          month={month}
          year={year}
          monthCelebrations={monthCelebrations}
          onSelectDay={onSelectDay}
          celebrateFor={celebrateFor}
          onAct={onAct}
          onSendNote={onSendNote}
          userMeta={userMeta}
          loadingSigning={loadingSigning}
        />
      ) : (
        <YearGrid
          year={year}
          yearMarkers={yearMarkers}
          loadingYear={loadingYear}
          typeFilter={typeFilter}
          currentMonth={month}
          onSelectMonth={onSelectMonth}
        />
      )}
    </div>
  )
}

function MonthGrid({
  month,
  year,
  monthCelebrations,
  onSelectDay,
  celebrateFor,
  onAct,
  onSendNote,
  userMeta,
  loadingSigning,
}: {
  month: number
  year: number
  monthCelebrations: Celebration[]
  onSelectDay: (dateStr: string) => void
  celebrateFor: (c: Celebration) => CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  userMeta: CalendarUserMeta
  loadingSigning: string | null
}) {
  const byDate: Record<string, Celebration[]> = {}
  for (const c of monthCelebrations) {
    ;(byDate[c.eventDate] ??= []).push(c)
  }

  const firstWeekday = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const todayStr = todayKey()

  // 6 rows × 7 cols
  const cells: { day: number | null; dateStr: string | null }[] = []
  for (let i = 0; i < firstWeekday; i++) cells.push({ day: null, dateStr: null })
  for (let d = 1; d <= daysInMonth; d++) cells.push({ day: d, dateStr: dateKey(year, month, d) })
  while (cells.length % 7 !== 0) cells.push({ day: null, dateStr: null })

  return (
    <div>
      <div className="grid grid-cols-7 border-b border-border pb-2 text-center text-eyebrow uppercase text-muted-foreground">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {cells.map((cell, i) => {
          if (cell.day === null) {
            return <div key={`empty-${i}`} className="min-h-24 border-b border-r border-border/50 last:border-r-0" />
          }
          const events = byDate[cell.dateStr!] ?? []
          const isToday = cell.dateStr === todayStr
          const shown = events.slice(0, 2)
          const extra = events.length - shown.length
          return (
            <div
              key={cell.dateStr}
              className="min-h-24 border-b border-r border-border/50 p-1 [&:nth-child(7n)]:border-r-0"
            >
              <button
                type="button"
                onClick={() => onSelectDay(cell.dateStr!)}
                className={cn(
                  'mb-1 flex size-6 items-center justify-center rounded-full text-caption font-semibold transition-colors',
                  isToday ? 'bg-brand text-white' : 'text-muted-foreground hover:bg-muted',
                )}
                aria-label={`Filter list to ${cell.dateStr}`}
              >
                {cell.day}
              </button>
              <div className="space-y-1">
                {shown.map((c, ci) => (
                  <DayChip
                    key={c.event?.id ?? `chip-${c.celebrantUserId}-${c.type}-${ci}`}
                    c={c}
                    action={celebrateFor(c)}
                    onAct={onAct}
                    onSendNote={onSendNote}
                    image={userMeta[c.celebrantUserId]?.image ?? null}
                    loadingSigning={loadingSigning}
                  />
                ))}
                {extra > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectDay(cell.dateStr!)}
                    className="w-full rounded px-1 text-left text-micro font-medium text-muted-foreground hover:text-brand-strong"
                  >
                    +{extra} more
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function DayChip({
  c,
  action,
  onAct,
  onSendNote,
  image,
  loadingSigning,
}: {
  c: Celebration
  action: CelebrateAction
  onAct: (a: CelebrateAction) => void
  onSendNote: (userId: string) => void
  image: string | null
  loadingSigning: string | null
}) {
  const name = c.memberDisplayName ?? c.memberName ?? 'Team member'
  const firstName = name.split(' ')[0]
  const t = calType(c.type)
  const isSigning = action?.kind === 'sign' && loadingSigning === action.card.id
  const actionLabel =
    action?.kind === 'sign'
      ? isSigning ? 'Loading…' : 'Sign card'
      : action?.kind === 'create' ? 'Create a card' : null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex w-full items-center gap-1 rounded px-1 py-0.5 text-micro font-medium transition-opacity hover:opacity-90',
          t.chip,
        )}
      >
        <Avatar src={image} name={name} size="xs" className="size-3.5 shrink-0 text-micro" />
        <span className="truncate">{firstName}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        <DropdownMenuItem onClick={() => onSendNote(c.celebrantUserId)}>
          <Heart className="size-4 text-muted-foreground" />
          Send a note
        </DropdownMenuItem>
        {actionLabel && (
          <DropdownMenuItem onClick={() => onAct(action)}>
            <PenLine className="size-4 text-muted-foreground" />
            {actionLabel}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function YearGrid({
  year,
  yearMarkers,
  loadingYear,
  typeFilter,
  currentMonth,
  onSelectMonth,
}: {
  year: number
  yearMarkers: YearMarker[] | null
  loadingYear: boolean
  typeFilter: TypeFilter
  currentMonth: number
  onSelectMonth: (monthIndex: number) => void
}) {
  if (loadingYear && !yearMarkers) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="h-40 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    )
  }

  const filteredMarkers = (yearMarkers ?? []).filter(
    (m) => typeFilter === 'all' || m.type === typeFilter,
  )

  // month index → { day → Set<type> } and total count
  const byMonth: Record<number, { days: Record<number, Set<string>>; count: number }> = {}
  for (let mi = 0; mi < 12; mi++) byMonth[mi] = { days: {}, count: 0 }
  for (const m of filteredMarkers) {
    const mi = Number(m.eventDate.slice(5, 7)) - 1
    const day = Number(m.eventDate.slice(8, 10))
    if (mi < 0 || mi > 11) continue
    ;(byMonth[mi].days[day] ??= new Set()).add(m.type)
    byMonth[mi].count++
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {MONTH_NAMES.map((name, mi) => (
        <MiniMonth
          key={name}
          name={name}
          year={year}
          monthIndex={mi}
          data={byMonth[mi]}
          isCurrent={mi === currentMonth}
          onSelect={() => onSelectMonth(mi)}
        />
      ))}
    </div>
  )
}

function MiniMonth({
  name,
  year,
  monthIndex,
  data,
  isCurrent,
  onSelect,
}: {
  name: string
  year: number
  monthIndex: number
  data: { days: Record<number, Set<string>>; count: number }
  isCurrent: boolean
  onSelect: () => void
}) {
  const firstWeekday = new Date(year, monthIndex, 1).getDay()
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate()
  const cells: (number | null)[] = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'flex flex-col rounded-xl border bg-white p-3 text-left transition-all hover:-translate-y-0.5 hover:shadow-md',
        isCurrent ? 'border-brand ring-1 ring-brand/30' : 'border-border',
      )}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-body font-semibold text-foreground">{name}</span>
        {data.count > 0 && (
          <span className="rounded-full bg-accent px-1.5 py-0.5 text-micro font-bold text-brand-strong">
            {data.count}
          </span>
        )}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5 text-center text-micro text-muted-foreground">
        {cells.map((d, i) => {
          if (d === null) return <div key={`b-${i}`} />
          const types = data.days[d]
          return (
            <div key={d} className="flex flex-col items-center">
              <span className={cn(types && 'font-semibold text-foreground')}>{d}</span>
              {types && (
                <span className="mt-0.5 flex gap-0.5">
                  {[...types].slice(0, 2).map((t) => (
                    <span key={t} className={cn('size-1 rounded-full', calType(t).dot)} />
                  ))}
                </span>
              )}
            </div>
          )
        })}
      </div>
    </button>
  )
}

// ── Greeting-card preview ────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  draft: { label: 'Draft', color: 'bg-muted text-muted-foreground', icon: PenLine },
  open: { label: 'Open', color: 'bg-success-soft text-success-strong', icon: Clock },
  closed: { label: 'Closed', color: 'bg-warning-soft text-warning-strong', icon: Check },
  delivered: { label: 'Delivered', color: 'bg-info-soft text-info-strong', icon: Send },
}

function CardPreview({
  card,
  variant,
  onSign,
  onOpenDetail,
  loading,
}: {
  card: CardItem
  variant: 'signable' | 'created'
  onSign?: () => void
  onOpenDetail?: () => void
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
    <div
      role={onOpenDetail ? 'button' : undefined}
      tabIndex={onOpenDetail ? 0 : undefined}
      onClick={onOpenDetail}
      onKeyDown={(e) => {
        if (onOpenDetail && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault()
          onOpenDetail()
        }
      }}
      className={cn(
        'flex flex-col overflow-hidden rounded-2xl border border-border bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md',
        onOpenDetail && 'cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand',
      )}
    >
      <div className={cn('bg-gradient-to-br px-4 pb-4 pt-4', header.grad)}>
        <div className={cn('flex items-center gap-1.5 text-eyebrow uppercase', header.text)}>
          <OccasionIcon className="size-3.5" />
          {OCCASION_LABEL[card.occasionType] ?? 'Card'}
        </div>
        <h3 className="mt-2 line-clamp-2 text-title-sm leading-snug text-foreground">{card.title}</h3>
        <p className="mt-1 text-caption text-muted-foreground">For {recipientLabel}</p>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4 pt-3">
        <div className="flex items-center gap-2 text-caption text-muted-foreground">
          <PenLine className="size-3.5" />
          <span className="font-medium text-foreground">{card.signatureCount}</span>
          {card.signatureCount === 1 ? 'signature' : 'signatures'}
        </div>
        <div className="mt-auto flex items-center justify-between">
          {variant === 'created' ? (
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-micro font-semibold', statusConfig.color)}>
              <StatusIcon className="size-3" />
              {statusConfig.label}
            </span>
          ) : (
            <span className={cn('flex items-center gap-1 text-micro font-medium', urgent ? 'text-destructive-strong' : 'text-muted-foreground')}>
              <Clock className="size-3" />
              {deadlineLabel ? (urgent ? 'Closes soon' : `Closes ${deadlineLabel}`) : 'Open'}
            </span>
          )}
          {variant === 'signable' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSign?.()
              }}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-foreground px-3.5 py-1.5 text-caption font-semibold text-white transition-colors hover:bg-foreground/90 disabled:opacity-60"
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

// ── Card detail drawer ───────────────────────────────────────────────────

function CardDetailDrawer({
  card,
  loading,
  isManager,
  slug,
  onClose,
  onSign,
  onAfterMutation,
  onDeleted,
}: {
  card: FullCard | null
  loading: boolean
  isManager: boolean
  slug: string
  onClose: () => void
  onSign: () => void
  onAfterMutation: () => Promise<void> | void
  onDeleted: () => void
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const isOpen = loading || card !== null

  async function run(kind: string, fn: () => Promise<unknown>, after: () => void) {
    setBusy(kind)
    setError(null)
    try {
      await fn()
      after()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setBusy(null)
    }
  }

  function handleClose() {
    if (busy) return
    setError(null)
    onClose()
  }

  return (
    <Sheet open={isOpen} onOpenChange={(o) => !o && handleClose()}>
      <SheetContent side="right" onClose={handleClose} className="w-[92vw] max-w-[460px] sm:w-[460px]">
        {loading || !card ? (
          <div className="flex flex-1 items-center justify-center text-body text-muted-foreground">
            Loading…
          </div>
        ) : (
          <CardDrawerBody
            card={card}
            isManager={isManager}
            slug={slug}
            busy={busy}
            error={error}
            onSign={onSign}
            onRun={run}
            onAfterMutation={onAfterMutation}
            onDeleted={onDeleted}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function CardDrawerBody({
  card,
  isManager,
  slug,
  busy,
  error,
  onSign,
  onRun,
  onAfterMutation,
  onDeleted,
}: {
  card: FullCard
  isManager: boolean
  slug: string
  busy: string | null
  error: string | null
  onSign: () => void
  onRun: (kind: string, fn: () => Promise<unknown>, after: () => void) => Promise<void>
  onAfterMutation: () => Promise<void> | void
  onDeleted: () => void
}) {
  const header = OCCASION_HEADER[card.occasionType] ?? OCCASION_HEADER.custom
  const OccasionIcon = getOccasionIcon(card.occasionType)
  const statusConfig = STATUS_CONFIG[card.status] ?? STATUS_CONFIG.draft
  const StatusIcon = statusConfig.icon
  const canManage = card.isCreator || isManager

  const recipientLabel =
    card.recipients.length === 0
      ? 'the team'
      : card.recipients
          .map((r) => r.name ?? r.userName ?? 'Team Member')
          .join(', ')

  const closesLabel = card.closesAt
    ? new Date(card.closesAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : null

  const after = () => onAfterMutation()

  // Primary contextual action (at most one primary button).
  let primary: { label: string; kind: string; run: () => void } | null = null
  if (card.status === 'draft' && canManage) {
    primary = {
      label: 'Open for signing',
      kind: 'open',
      run: () => onRun('open', () => openCard({ data: { slug, cardEventId: card.id } }), after),
    }
  } else if (card.status === 'open' && canManage) {
    primary = {
      label: 'Close & deliver',
      kind: 'deliver',
      run: () =>
        onRun(
          'deliver',
          async () => {
            await closeCard({ data: { slug, cardEventId: card.id } })
            await deliverCard({ data: { slug, cardEventId: card.id } })
          },
          after,
        ),
    }
  } else if (card.status === 'open' && !card.isRecipient) {
    primary = { label: 'Sign', kind: 'sign', run: onSign }
  } else if (card.status === 'closed' && canManage) {
    primary = {
      label: 'Deliver',
      kind: 'deliver',
      run: () => onRun('deliver', () => deliverCard({ data: { slug, cardEventId: card.id } }), after),
    }
  }

  const publicHref = card.cardAccessToken ? `/card/${card.cardAccessToken}` : null
  const canDelete = card.isCreator && card.status === 'draft'
  const busyPrimary = primary !== null && busy === primary.kind

  // Progress — Option 1: signatures / eligible signers.
  const signed = card.messages.length
  const eligible = card.eligibleSignerCount
  const pct = eligible > 0 ? Math.min(100, Math.round((signed / eligible) * 100)) : null

  return (
    <>
      {/* Header */}
      <div className={cn('bg-gradient-to-br px-5 pb-4 pt-5', header.grad)}>
        <div className={cn('flex items-center gap-1.5 text-eyebrow uppercase', header.text)}>
          <OccasionIcon className="size-3.5" />
          {OCCASION_LABEL[card.occasionType] ?? 'Card'}
        </div>
        <h2 className="mt-2 pr-6 text-title leading-snug text-foreground">{card.title}</h2>
        <p className="mt-1 text-caption text-muted-foreground">For {recipientLabel}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-micro">
          <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold', statusConfig.color)}>
            <StatusIcon className="size-3" />
            {statusConfig.label}
          </span>
          {closesLabel && card.status === 'open' && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Clock className="size-3" />
              Closes {closesLabel}
            </span>
          )}
          {card.pointsToAward ? (
            <span className="text-muted-foreground">{card.pointsToAward} pts / signer</span>
          ) : null}
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
        {primary && (
          <button
            type="button"
            onClick={primary.run}
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-body font-semibold text-white shadow-sm transition-all hover:brightness-110 disabled:opacity-60"
          >
            {primary.kind !== 'sign' && <PenLine className="size-4" />}
            {busyPrimary ? 'Working…' : primary.label}
          </button>
        )}
        {publicHref && (
          <a
            href={publicHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3.5 py-2 text-body font-semibold text-foreground transition-colors hover:bg-muted"
          >
            <ExternalLink className="size-4 text-muted-foreground" />
            View public
          </a>
        )}
        {!primary && !publicHref && (
          <span className="text-caption text-muted-foreground">No actions available.</span>
        )}
      </div>

      {error && (
        <p className="border-b border-border bg-destructive-soft px-5 py-2 text-caption font-medium text-destructive-strong">
          {error}
        </p>
      )}

      {/* Signatures */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        <div className="mb-4">
          <div className="mb-1.5 flex items-center justify-between text-caption">
            <span className="flex items-center gap-1.5 font-bold uppercase tracking-wide text-muted-foreground">
              <PenLine className="size-3.5" />
              Signatures
            </span>
            <span className="font-semibold text-foreground">
              {eligible > 0
                ? `${signed} of ${eligible} signed${pct !== null ? ` · ${pct}%` : ''}`
                : `${signed} ${signed === 1 ? 'signature' : 'signatures'}`}
            </span>
          </div>
          {eligible > 0 && (
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-brand transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
        {card.messages.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-white/60 px-4 py-6 text-center text-body text-muted-foreground">
            No signatures yet.
          </p>
        ) : (
          <div className="space-y-3">
            {card.messages.map((m) => {
              const authorName = m.authorName ?? m.authorUserName ?? 'Team Member'
              return (
                <div key={m.id} className="rounded-xl border border-border bg-white p-3 shadow-sm">
                  <div className="flex items-center gap-2">
                    <Avatar src={m.authorImage} name={authorName} size="xs" />
                    <span className="text-caption font-semibold text-foreground">{authorName}</span>
                    {m.emojiStamp && <span className="ml-auto text-body-lg">{m.emojiStamp}</span>}
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-body text-foreground/90">{m.messageBody}</p>
                  {m.gifUrl && (
                    <img src={m.gifUrl} alt="" className="mt-2 max-h-28 rounded-lg" loading="lazy" />
                  )}
                  {m.audioUrl && (
                    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-micro font-medium text-muted-foreground">
                      🎤 Voice note
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Footer — creator-only delete for draft cards */}
      {canDelete && (
        <div className="border-t border-border px-5 py-3">
          <button
            type="button"
            onClick={() =>
              onRun('delete', () => deleteCard({ data: { slug, cardEventId: card.id } }), onDeleted)
            }
            disabled={busy !== null}
            className="inline-flex items-center gap-1.5 text-caption font-semibold text-destructive-strong transition-colors hover:text-destructive-strong disabled:opacity-60"
          >
            <Trash2 className="size-3.5" />
            {busy === 'delete' ? 'Deleting…' : 'Delete this card'}
          </button>
        </div>
      )}
    </>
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
        <span className="text-body text-muted-foreground">Hide my birthday from the team</span>
      </div>
      <Switch checked={optOut} onCheckedChange={handleToggle} disabled={saving} />
    </div>
  )
}
