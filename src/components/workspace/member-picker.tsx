import { useState, useRef, useEffect } from 'react'
import { X, Search } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'

export type PickableMember = {
  userId: string
  userName: string | null
  userEmail: string
  userImage: string | null
  jobTitle: string | null
  department: string | null
}

export function MemberPicker({
  members,
  currentUserId,
  selected,
  onSelect,
}: {
  members: PickableMember[]
  currentUserId: string
  selected: PickableMember | null
  onSelect: (member: PickableMember | null) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlightIndex, setHighlightIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const eligible = members.filter((m) => m.userId !== currentUserId)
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
      if (listRef.current && !listRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightIndex((i) => Math.min(i + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && filtered[highlightIndex]) {
      e.preventDefault()
      onSelect(filtered[highlightIndex])
      setQuery('')
      setOpen(false)
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
        <Avatar src={selected.userImage} name={selected.userName ?? selected.userEmail} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {selected.userName ?? selected.userEmail}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {selected.userEmail}
            {selected.department && ` · ${selected.department}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative" ref={listRef}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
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
          placeholder="Search members…"
          className="w-full rounded-lg border border-border bg-transparent py-2.5 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      {open && filtered.length > 0 && (
        <div className="absolute left-0 top-full z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
          {filtered.map((m, i) => (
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
              onClick={() => {
                onSelect(m)
                setQuery('')
                setOpen(false)
              }}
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
