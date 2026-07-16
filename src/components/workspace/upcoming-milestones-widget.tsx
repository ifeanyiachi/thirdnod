import { useState, useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { Cake, Trophy, Sparkles, CalendarHeart, EyeOff } from 'lucide-react'
import { getUpcomingMilestones, toggleBirthdayOptOut } from '@/lib/workspace-milestones.functions'
import { Switch } from '@/components/ui/switch'

type MilestoneEvent = Awaited<ReturnType<typeof getUpcomingMilestones>>[number]

const TYPE_CONFIG: Record<string, { icon: typeof Cake; color: string; label: string }> = {
  birthday: { icon: Cake, color: 'text-pink-500', label: 'Birthday' },
  work_anniversary: { icon: Trophy, color: 'text-blue-500', label: 'Anniversary' },
}

function daysFromNow(dateStr: string): number {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  return Math.round((target.getTime() - today.getTime()) / 86400000)
}

function daysLabel(days: number): string {
  if (days === 0) return 'Today'
  if (days === 1) return 'Tomorrow'
  return `in ${days} days`
}

export function UpcomingMilestonesWidget({
  slug,
  birthdayOptOut,
}: {
  slug: string
  birthdayOptOut?: boolean
}) {
  const [events, setEvents] = useState<MilestoneEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getUpcomingMilestones({ data: { slug, days: 14 } })
      .then((data) => setEvents(data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  if (!loading && events.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarHeart className="size-4 text-brand" />
            <h3 className="text-xs font-semibold text-foreground">Upcoming Milestones</h3>
          </div>
          <Link
            to="/workspace/$slug/celebrations"
            params={{ slug }}
            className="text-[10px] font-medium text-brand hover:underline"
          >
            View all
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">
          No upcoming milestones in the next 14 days.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarHeart className="size-4 text-brand" />
          <h3 className="text-xs font-semibold text-foreground">Upcoming Milestones</h3>
        </div>
        <Link
          to="/workspace/$slug/celebrations"
          params={{ slug }}
          className="text-[10px] font-medium text-brand hover:underline"
        >
          View all
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-2">
              <div className="size-5 rounded-full bg-muted" />
              <div className="h-3 flex-1 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {events.slice(0, 8).map((e) => {
            const config = TYPE_CONFIG[e.event.type] ?? {
              icon: Sparkles,
              color: 'text-purple-500',
              label: 'Milestone',
            }
            const Icon = config.icon
            const days = daysFromNow(e.event.eventDate)
            const name = e.memberDisplayName ?? e.memberName ?? 'Team member'

            return (
              <div key={e.event.id} className="flex items-center gap-2">
                <Icon className={`size-3.5 shrink-0 ${config.color}`} />
                <div className="min-w-0 flex-1">
                  <span className="truncate text-xs text-foreground">{name}</span>
                </div>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {daysLabel(days)}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {birthdayOptOut !== undefined && (
        <BirthdayOptOutToggle slug={slug} initialOptOut={birthdayOptOut} />
      )}
    </div>
  )
}

function BirthdayOptOutToggle({
  slug,
  initialOptOut,
}: {
  slug: string
  initialOptOut: boolean
}) {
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
    <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
      <div className="flex items-center gap-1.5">
        <EyeOff className="size-3 text-muted-foreground" />
        <span className="text-[11px] text-muted-foreground">Hide my birthday</span>
      </div>
      <Switch
        checked={optOut}
        onCheckedChange={handleToggle}
        disabled={saving}
      />
    </div>
  )
}
