import { useCallback, useState } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { FilterBar } from '@/components/workspace/filter-bar'
import { cn } from '@/lib/utils'

type FeedFilters = {
  postType?: string
  valueId?: string
  timeRange?: string
  search?: string
  sort?: string
  senderId?: string
  recipientId?: string
  department?: string
  hashtag?: string
}

const POST_TYPE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'peer_recognition', label: 'Peer' },
  { value: 'highlight', label: 'Highlight' },
  { value: 'milestone', label: 'Milestones' },
  { value: 'nomination_winner', label: 'Awards' },
  { value: 'bonus', label: 'Bonus' },
  { value: 'card_signing', label: 'Cards' },
] as const

const TIME_OPTIONS = [
  { value: 'all', label: 'All time' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
] as const

export function FeedFilterBar({
  filters,
  values,
  members,
  departments,
  onFilterChange,
  className,
}: {
  filters: FeedFilters
  values: { id: string; name: string; emoji: string | null }[]
  members: { userId: string; name: string; image: string | null }[]
  departments: string[]
  onFilterChange: (updates: Partial<FeedFilters>) => void
  className?: string
}) {
  const [searchInput, setSearchInput] = useState(filters.search ?? '')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [personFilter, setPersonFilter] = useState<{ type: 'sender' | 'recipient'; userId: string }>({
    type: filters.recipientId ? 'recipient' : 'sender',
    userId: filters.senderId ?? filters.recipientId ?? '',
  })
  const [deptFilter, setDeptFilter] = useState(filters.department ?? '')
  const [hashtagFilter, setHashtagFilter] = useState(filters.hashtag ?? '')

  const handleSearch = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      onFilterChange({ search: searchInput.trim() || undefined })
    },
    [searchInput, onFilterChange],
  )

  const currentType = filters.postType ?? 'all'
  const currentTime = filters.timeRange ?? 'all'
  const currentValueId = filters.valueId
  const currentSort = filters.sort ?? 'recent'

  const advancedCount =
    (filters.senderId ? 1 : 0) +
    (filters.recipientId ? 1 : 0) +
    (filters.department ? 1 : 0) +
    (filters.hashtag ? 1 : 0)
  const hasAdvancedFilters = advancedCount > 0

  const handleApplyAdvanced = () => {
    const updates: Partial<FeedFilters> = {}
    if (personFilter.userId) {
      if (personFilter.type === 'sender') {
        updates.senderId = personFilter.userId
        updates.recipientId = undefined
      } else {
        updates.recipientId = personFilter.userId
        updates.senderId = undefined
      }
    } else {
      updates.senderId = undefined
      updates.recipientId = undefined
    }
    updates.department = deptFilter || undefined
    updates.hashtag = hashtagFilter.replace(/^#/, '').trim() || undefined
    onFilterChange(updates)
    setShowAdvanced(false)
  }

  const handleClearAdvanced = () => {
    setPersonFilter({ type: 'sender', userId: '' })
    setDeptFilter('')
    setHashtagFilter('')
    onFilterChange({
      senderId: undefined,
      recipientId: undefined,
      department: undefined,
      hashtag: undefined,
    })
    setShowAdvanced(false)
  }

  const activeChips: { label: string; onRemove: () => void }[] = []
  if (filters.postType) {
    const opt = POST_TYPE_OPTIONS.find((o) => o.value === filters.postType)
    if (opt)
      activeChips.push({
        label: opt.label,
        onRemove: () => onFilterChange({ postType: undefined }),
      })
  }
  if (filters.timeRange && filters.timeRange !== 'all') {
    const opt = TIME_OPTIONS.find((o) => o.value === filters.timeRange)
    if (opt)
      activeChips.push({
        label: opt.label,
        onRemove: () => onFilterChange({ timeRange: undefined }),
      })
  }
  if (filters.valueId) {
    const val = values.find((v) => v.id === filters.valueId)
    if (val)
      activeChips.push({
        label: `${val.emoji ?? ''} ${val.name}`.trim(),
        onRemove: () => onFilterChange({ valueId: undefined }),
      })
  }
  if (filters.search) {
    activeChips.push({
      label: `"${filters.search}"`,
      onRemove: () => {
        setSearchInput('')
        onFilterChange({ search: undefined })
      },
    })
  }
  if (filters.senderId) {
    const m = members.find((m) => m.userId === filters.senderId)
    if (m)
      activeChips.push({
        label: `Sent by ${m.name}`,
        onRemove: () => {
          setPersonFilter({ type: 'sender', userId: '' })
          onFilterChange({ senderId: undefined })
        },
      })
  }
  if (filters.recipientId) {
    const m = members.find((m) => m.userId === filters.recipientId)
    if (m)
      activeChips.push({
        label: `Received by ${m.name}`,
        onRemove: () => {
          setPersonFilter({ type: 'recipient', userId: '' })
          onFilterChange({ recipientId: undefined })
        },
      })
  }
  if (filters.department) {
    activeChips.push({
      label: `Dept: ${filters.department}`,
      onRemove: () => {
        setDeptFilter('')
        onFilterChange({ department: undefined })
      },
    })
  }
  if (filters.hashtag) {
    activeChips.push({
      label: `#${filters.hashtag}`,
      onRemove: () => {
        setHashtagFilter('')
        onFilterChange({ hashtag: undefined })
      },
    })
  }

  return (
    <div className={cn('space-y-3', className)}>
      {/* Top row: type pills + sort + time + filters + search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 overflow-x-auto">
          <FilterBar
            options={[...POST_TYPE_OPTIONS]}
            value={currentType}
            onChange={(v) =>
              onFilterChange({ postType: v === 'all' ? undefined : v })
            }
            variant="pill"
          />

          {/* Sort toggle */}
          <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
            <button
              type="button"
              onClick={() => onFilterChange({ sort: undefined })}
              className={cn(
                'rounded-md px-2.5 py-1 text-caption font-medium transition-colors',
                currentSort === 'recent' ? 'bg-brand/10 text-brand-strong' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Recent
            </button>
            <button
              type="button"
              onClick={() => onFilterChange({ sort: 'popular' })}
              className={cn(
                'rounded-md px-2.5 py-1 text-caption font-medium transition-colors',
                currentSort === 'popular' ? 'bg-brand/10 text-brand-strong' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Popular
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <FilterBar
            options={[...TIME_OPTIONS]}
            value={currentTime}
            onChange={(v) =>
              onFilterChange({ timeRange: v === 'all' ? undefined : v })
            }
          />

          {/* Advanced filters button */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className={cn(
                'flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-caption font-medium transition-colors',
                hasAdvancedFilters
                  ? 'border-brand bg-brand/10 text-brand-strong'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              <SlidersHorizontal className="size-3.5" />
              Filters
              {advancedCount > 0 && (
                <span className="flex size-4 items-center justify-center rounded-full bg-brand text-micro text-white">
                  {advancedCount}
                </span>
              )}
            </button>

            {showAdvanced && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowAdvanced(false)} />
                <div className="absolute right-0 top-full z-20 mt-1 w-72 rounded-lg border border-border bg-white p-3 shadow-lg">
                  <p className="mb-3 text-caption font-semibold text-foreground">Advanced Filters</p>

                  {/* Person filter */}
                  <div className="mb-3">
                    <label className="mb-1 block text-micro font-medium text-muted-foreground">Person</label>
                    <select aria-label="Person filter type"
                      value={personFilter.type}
                      onChange={(e) => setPersonFilter((p) => ({ ...p, type: e.target.value as 'sender' | 'recipient' }))}
                      className="mb-1.5 w-full rounded-md border border-border px-2 py-1 text-caption"
                    >
                      <option value="sender">Sent by</option>
                      <option value="recipient">Received by</option>
                    </select>
                    <select aria-label="Filter by person"
                      value={personFilter.userId}
                      onChange={(e) => setPersonFilter((p) => ({ ...p, userId: e.target.value }))}
                      className="w-full rounded-md border border-border px-2 py-1 text-caption"
                    >
                      <option value="">All members</option>
                      {members.map((m) => (
                        <option key={m.userId} value={m.userId}>{m.name}</option>
                      ))}
                    </select>
                  </div>

                  {/* Department filter */}
                  {departments.length > 0 && (
                    <div className="mb-3">
                      <label className="mb-1 block text-micro font-medium text-muted-foreground">Department</label>
                      <select aria-label="Filter by department"
                        value={deptFilter}
                        onChange={(e) => setDeptFilter(e.target.value)}
                        className="w-full rounded-md border border-border px-2 py-1 text-caption"
                      >
                        <option value="">All departments</option>
                        {departments.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Hashtag filter */}
                  <div className="mb-3">
                    <label className="mb-1 block text-micro font-medium text-muted-foreground">Hashtag</label>
                    <input
                      type="text"
                      value={hashtagFilter}
                      onChange={(e) => setHashtagFilter(e.target.value)}
                      placeholder="#teamwork"
                      className="w-full rounded-md border border-border px-2 py-1 text-caption"
                    />
                  </div>

                  {/* Apply / Clear */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleApplyAdvanced}
                      className="flex-1 rounded-md bg-brand px-3 py-1.5 text-caption font-medium text-white hover:bg-brand/90"
                    >
                      Apply
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAdvanced}
                      className="flex-1 rounded-md border border-border px-3 py-1.5 text-caption font-medium text-foreground hover:bg-muted"
                    >
                      Clear all
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <form onSubmit={handleSearch} className="relative">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search..."
              className="h-8 w-36 pl-8 text-caption sm:w-44"
            />
          </form>
        </div>
      </div>

      {/* Value chips */}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => onFilterChange({ valueId: undefined })}
            className={cn(
              'rounded-full border px-2.5 py-1 text-caption font-medium transition-colors',
              !currentValueId
                ? 'border-brand bg-brand/10 text-brand-strong'
                : 'border-border text-muted-foreground hover:text-foreground',
            )}
          >
            All values
          </button>
          {values.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() =>
                onFilterChange({
                  valueId: currentValueId === v.id ? undefined : v.id,
                })
              }
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-caption font-medium transition-colors',
                currentValueId === v.id
                  ? 'border-brand bg-brand/10 text-brand-strong'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
            >
              {v.emoji && <span>{v.emoji}</span>}
              {v.name}
            </button>
          ))}
        </div>
      )}

      {/* Active filter chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {activeChips.map((chip) => (
            <span
              key={chip.label}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-caption font-medium text-foreground"
            >
              {chip.label}
              <button
                type="button"
                onClick={chip.onRemove}
                className="ml-0.5 rounded-full p-0.5 text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
