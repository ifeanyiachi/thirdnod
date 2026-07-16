import { createFileRoute } from '@tanstack/react-router'
import { useState, useEffect, useMemo } from 'react'
import { CalendarHeart, EyeOff } from 'lucide-react'
import { getCelebrations, toggleBirthdayOptOut } from '@/lib/workspace-milestones.functions'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { CelebrationCard } from '@/components/workspace/celebration-card'
import { Calendar, CalendarDayButton } from '@/components/ui/calendar'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import type { DayButton } from 'react-day-picker'

const now = new Date()

export const Route = createFileRoute('/_protected/workspace/$slug/celebrations')({
  loader: async ({ params }) => {
    const celebrations = await getCelebrations({
      data: { slug: params.slug, month: now.getMonth() + 1, year: now.getFullYear() },
    })
    return { celebrations }
  },
  component: CelebrationsPage,
})

type Celebration = Awaited<ReturnType<typeof getCelebrations>>[number]
type TypeFilter = 'all' | 'birthday' | 'work_anniversary'

function CelebrationsPage() {
  const { celebrations: initial } = Route.useLoaderData()
  const { member } = Route.useRouteContext()
  const { slug } = Route.useParams()

  const [month, setMonth] = useState(now.getMonth())
  const [year, setYear] = useState(now.getFullYear())
  const [celebrations, setCelebrations] = useState<Celebration[]>(initial)
  const [loading, setLoading] = useState(false)
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined)

  const isInitialMonth = month === now.getMonth() && year === now.getFullYear()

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

  function handleMonthChange(date: Date) {
    setSelectedDate(undefined)
    setMonth(date.getMonth())
    setYear(date.getFullYear())
  }

  function handleDaySelect(date: Date | undefined) {
    if (selectedDate && date && selectedDate.getTime() === date.getTime()) {
      setSelectedDate(undefined)
    } else {
      setSelectedDate(date)
    }
  }

  const filtered = celebrations.filter((c) => {
    if (typeFilter !== 'all' && c.type !== typeFilter) return false
    if (selectedDate) {
      const d = new Date(c.eventDate + 'T00:00:00')
      if (
        d.getDate() !== selectedDate.getDate() ||
        d.getMonth() !== selectedDate.getMonth() ||
        d.getFullYear() !== selectedDate.getFullYear()
      )
        return false
    }
    return true
  })

  const eventDayTypes = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const c of celebrations) {
      const key = c.eventDate
      if (!map.has(key)) map.set(key, new Set())
      map.get(key)!.add(c.type)
    }
    return map
  }, [celebrations])

  const eventDates = useMemo(() => {
    return celebrations.map((c) => new Date(c.eventDate + 'T00:00:00'))
  }, [celebrations])

  const filterOptions: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: `All (${celebrations.length})` },
    { value: 'birthday', label: 'Birthdays' },
    { value: 'work_anniversary', label: 'Anniversaries' },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <PageHeader
          title="Celebrations"
          subtitle="Birthdays, anniversaries, and milestones across your team"
          count={celebrations.length}
        />

        <div className="mt-6">
          <FilterBar options={filterOptions} value={typeFilter} onChange={setTypeFilter} />
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[auto_1fr]">
          {/* Left column: Calendar */}
          <div className="w-fit">
            <div className="rounded-xl border border-border bg-white shadow-sm">
              <Calendar
                mode="single"
                selected={selectedDate}
                onSelect={handleDaySelect}
                month={new Date(year, month)}
                onMonthChange={handleMonthChange}
                modifiers={{
                  hasEvent: eventDates,
                }}
                modifiersClassNames={{
                  hasEvent: 'font-semibold',
                }}
                components={{
                  DayButton: (props: React.ComponentProps<typeof DayButton>) => {
                    const dateStr = `${props.day.date.getFullYear()}-${String(props.day.date.getMonth() + 1).padStart(2, '0')}-${String(props.day.date.getDate()).padStart(2, '0')}`
                    const types = eventDayTypes.get(dateStr)
                    return (
                      <div className="relative flex flex-col items-center">
                        <CalendarDayButton {...props} />
                        {types && types.size > 0 && (
                          <div className="absolute -bottom-0.5 flex gap-0.5">
                            {types.has('birthday') && (
                              <span className={cn('size-1.5 rounded-full', props.modifiers.selected ? 'bg-white' : 'bg-pink-400')} />
                            )}
                            {types.has('work_anniversary') && (
                              <span className={cn('size-1.5 rounded-full', props.modifiers.selected ? 'bg-white' : 'bg-blue-400')} />
                            )}
                          </div>
                        )}
                      </div>
                    )
                  },
                }}
              />
              <div className="flex items-center gap-4 border-t border-border px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-pink-400" />
                  <span className="text-[10px] text-muted-foreground">Birthdays</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-blue-400" />
                  <span className="text-[10px] text-muted-foreground">Anniversaries</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right column: Celebration list */}
          <div className="min-w-0">
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate(undefined)}
                className="mb-3 text-xs font-medium text-brand hover:underline"
              >
                Clear day filter
              </button>
            )}

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex animate-pulse items-center gap-3 rounded-xl border border-border bg-white p-3 shadow-sm">
                    <div className="size-9 rounded-lg bg-muted" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3 w-32 rounded bg-muted" />
                      <div className="h-2.5 w-24 rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={CalendarHeart}
                title={selectedDate ? 'No celebrations on this day' : 'No celebrations this month'}
                description={
                  typeFilter !== 'all'
                    ? `No ${typeFilter === 'birthday' ? 'birthdays' : 'anniversaries'} found. Try switching the filter.`
                    : undefined
                }
              />
            ) : (
              <div className="space-y-2">
                {filtered.map((c, i) => (
                  <CelebrationCard
                    key={c.event?.id ?? `projected-${c.celebrantUserId}-${c.type}-${i}`}
                    type={c.type}
                    eventDate={c.eventDate}
                    memberName={c.memberName}
                    memberDisplayName={c.memberDisplayName}
                    yearsOfService={c.yearsOfService}
                    projected={c.projected}
                    departmentName={c.departmentName}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        {member.birthdayOptOut !== undefined && (
          <BirthdayOptOutToggle slug={slug} initialOptOut={!!member.birthdayOptOut} />
        )}
      </div>
    </div>
  )
}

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
    <div className="mt-6 flex items-center justify-between rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <EyeOff className="size-4 text-muted-foreground" />
        <span className="text-sm text-muted-foreground">Hide my birthday from the team</span>
      </div>
      <Switch checked={optOut} onCheckedChange={handleToggle} disabled={saving} />
    </div>
  )
}
