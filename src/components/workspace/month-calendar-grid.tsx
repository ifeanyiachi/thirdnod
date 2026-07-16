import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const DOT_COLORS: Record<string, string> = {
  birthday: 'bg-pink-400',
  work_anniversary: 'bg-blue-400',
}

export function MonthCalendarGrid({
  year,
  month,
  eventDays,
  selectedDay,
  onDayClick,
  onPrevMonth,
  onNextMonth,
}: {
  year: number
  month: number
  eventDays: Map<number, string[]>
  selectedDay: number | null
  onDayClick: (day: number) => void
  onPrevMonth: () => void
  onNextMonth: () => void
}) {
  const firstDayOfWeek = new Date(year, month - 1, 1).getDay()
  const daysInMonth = new Date(year, month, 0).getDate()

  const today = new Date()
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() + 1 === month
  const todayDate = today.getDate()

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={onPrevMonth}
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronLeft className="size-4" />
        </button>
        <h3 className="text-sm font-semibold text-foreground">
          {MONTH_NAMES[month - 1]} {year}
        </h3>
        <button
          type="button"
          onClick={onNextMonth}
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-px">
        {WEEKDAYS.map((d) => (
          <div key={d} className="py-1.5 text-center text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            {d}
          </div>
        ))}

        {Array.from({ length: firstDayOfWeek }).map((_, i) => (
          <div key={`empty-${i}`} />
        ))}

        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1
          const types = eventDays.get(day) ?? []
          const isToday = isCurrentMonth && day === todayDate
          const isSelected = day === selectedDay
          const uniqueTypes = [...new Set(types)]

          return (
            <button
              key={day}
              type="button"
              onClick={() => onDayClick(day)}
              className={cn(
                'relative flex flex-col items-center gap-0.5 rounded-md py-1.5 text-xs transition-colors',
                isSelected
                  ? 'bg-foreground text-background'
                  : isToday
                    ? 'bg-brand/10 font-semibold text-brand'
                    : types.length > 0
                      ? 'font-medium text-foreground hover:bg-muted'
                      : 'text-muted-foreground hover:bg-muted/50',
              )}
            >
              <span>{day}</span>
              {uniqueTypes.length > 0 && (
                <div className="flex gap-0.5">
                  {uniqueTypes.map((t) => (
                    <span
                      key={t}
                      className={cn(
                        'size-1 rounded-full',
                        isSelected ? 'bg-background' : (DOT_COLORS[t] ?? 'bg-purple-400'),
                      )}
                    />
                  ))}
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
