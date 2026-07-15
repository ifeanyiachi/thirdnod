import { useState, useRef, useEffect } from 'react'
import { X } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import type { PickableMember } from './member-picker'
import { cn } from '@/lib/utils'

export function MemberMultiPicker({
  members,
  currentUserId,
  selected,
  onSelect,
  max = 20,
}: {
  members: PickableMember[]
  currentUserId: string
  selected: PickableMember[]
  onSelect: (members: PickableMember[]) => void
  max?: number
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const selectedIds = new Set(selected.map((m) => m.userId))

  const eligible = members.filter(
    (m) => m.userId !== currentUserId && !selectedIds.has(m.userId),
  )

  const filtered = query.trim()
    ? eligible.filter(
        (m) =>
          m.userName?.toLowerCase().includes(query.toLowerCase()) ||
          m.userEmail.toLowerCase().includes(query.toLowerCase()) ||
          m.department?.toLowerCase().includes(query.toLowerCase()),
      )
    : eligible

  useEffect(() => {
    setHighlightIndex(0)
  }, [query])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  function addMember(member: PickableMember) {
    if (selected.length >= max) return
    onSelect([...selected, member])
    setQuery('')
    inputRef.current?.focus()
  }

  function removeMember(userId: string) {
    onSelect(selected.filter((m) => m.userId !== userId))
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightIndex((i) => Math.min(i + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && filtered[highlightIndex]) {
      e.preventDefault()
      addMember(filtered[highlightIndex])
    } else if (e.key === 'Backspace' && !query && selected.length > 0) {
      removeMember(selected[selected.length - 1].userId)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-transparent px-2 py-1.5 focus-within:ring-1 focus-within:ring-border">
        {selected.map((m) => (
          <span
            key={m.userId}
            className="inline-flex items-center gap-1 rounded-full bg-brand/10 py-0.5 pl-0.5 pr-2 text-xs font-medium text-brand"
          >
            <Avatar src={m.userImage} name={m.userName ?? m.userEmail} size="xs" />
            {m.userName ?? m.userEmail}
            <button
              type="button"
              onClick={() => removeMember(m.userId)}
              className="ml-0.5 rounded-full p-0.5 hover:bg-brand/20"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {selected.length < max && (
          <div className="relative min-w-[120px] flex-1">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setOpen(true)
              }}
              onFocus={() => setOpen(true)}
              onKeyDown={handleKeyDown}
              placeholder={selected.length === 0 ? 'Search members…' : 'Add more…'}
              className="w-full bg-transparent py-1 pl-1 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
            />
          </div>
        )}
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute left-0 top-full z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
          {filtered.slice(0, 50).map((m, i) => (
            <button
              key={m.userId}
              type="button"
              className={cn(
                'flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
                i === highlightIndex
                  ? 'bg-accent text-accent-foreground'
                  : 'hover:bg-muted/60',
              )}
              onMouseEnter={() => setHighlightIndex(i)}
              onClick={() => addMember(m)}
            >
              <Avatar src={m.userImage} name={m.userName ?? m.userEmail} size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {m.userName ?? m.userEmail}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.userEmail}
                  {m.jobTitle && ` · ${m.jobTitle}`}
                  {m.department && ` · ${m.department}`}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {open && query.trim() && filtered.length === 0 && (
        <div className="absolute left-0 top-full z-20 mt-1 w-full rounded-lg border border-border bg-card p-4 text-center shadow-lg">
          <p className="text-sm text-muted-foreground">No members found</p>
        </div>
      )}
    </div>
  )
}
