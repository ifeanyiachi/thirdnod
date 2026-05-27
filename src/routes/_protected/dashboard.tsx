import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Search } from 'lucide-react'

import { getDashboardData } from '@/lib/dashboard.functions'
import { Button } from '@/components/ui/button'
import { DashboardSidebar } from '@/components/dashboard/sidebar'

export const Route = createFileRoute('/_protected/dashboard')({
  loader: () => getDashboardData(),
  component: DashboardPage,
})

type NoteFilter = 'all' | 'sent' | 'received' | 'archived'

type NoteRow = {
  id: string
  kind: 'sent' | 'received'
  displayName: string
  summary: string | null
  date: Date | string | null
  status?: string | null
  hasGiftCard?: boolean
}

function getVisibleNotes(
  sentNotes: Array<{
    id: string
    recipientName: string
    summary: string
    status: string | null
    hasGiftCard: boolean
    date: Date | string | null
  }>,
  receivedNotes: Array<{
    id: string
    noteId: string | null
    senderName: string
    summary: string
    publishedAt: Date | string | null
  }>,
  filter: NoteFilter,
  search: string,
): NoteRow[] {
  let rows: NoteRow[] = []

  if (filter !== 'received' && filter !== 'archived') {
    rows.push(
      ...sentNotes.map((n) => ({
        id: n.id,
        kind: 'sent' as const,
        displayName: n.recipientName,
        summary: n.summary,
        date: n.date,
        status: n.status,
        hasGiftCard: n.hasGiftCard,
      })),
    )
  }

  if (filter !== 'sent' && filter !== 'archived') {
    rows.push(
      ...receivedNotes.map((n) => ({
        id: n.id,
        kind: 'received' as const,
        displayName: `From ${n.senderName}`,
        summary: n.summary,
        date: n.publishedAt,
      })),
    )
  }

  if (search.trim()) {
    const q = search.toLowerCase()
    rows = rows.filter(
      (r) =>
        r.displayName.toLowerCase().includes(q) ||
        (r.summary?.toLowerCase().includes(q) ?? false),
    )
  }

  return rows
}

function DashboardPage() {
  const { sentNotes, receivedNotes } = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  const [filter, setFilter] = useState<NoteFilter>('all')
  const [search, setSearch] = useState('')

  const notes = getVisibleNotes(sentNotes, receivedNotes, filter, search)
  const profileHandle = user.name.toLowerCase().replace(/\s+/g, '')
  const profileUrl = `joynotes.app/u/${profileHandle}`

  return (
    <div className="flex h-screen overflow-hidden">
      <DashboardSidebar
        activePage="dashboard"
        noteFilter={filter}
        onNoteFilterChange={setFilter}
        profileUrl={profileUrl}
        userName={user.name}
        userImage={user.image}
      />
      <main className="flex flex-1 flex-col overflow-y-auto px-8 pb-8 pt-7">
        <ContentHeader filter={filter} search={search} onSearch={setSearch} />
        <div className="mt-6 flex-1">
          {notes.length === 0 ? (
            <NotesEmptyState />
          ) : (
            <NotesList notes={notes} />
          )}
        </div>
      </main>
    </div>
  )
}

/* ─── Content Header ──────────────────────────────────────────────────────── */

const FILTER_LABELS: Record<NoteFilter, string> = {
  all: 'All notes',
  sent: 'Sent notes',
  received: 'Received notes',
  archived: 'Archived notes',
}

function ContentHeader({
  filter,
  search,
  onSearch,
}: {
  filter: NoteFilter
  search: string
  onSearch: (v: string) => void
}) {
  return (
    <div className="flex items-center justify-between">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">
        {FILTER_LABELS[filter]}
      </h1>
      <SearchInput value={search} onChange={onSearch} />
    </div>
  )
}

function SearchInput({
  value,
  onChange,
}: {
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="relative flex items-center">
      <Search className="absolute left-3 size-3.5 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search notes"
        className="h-9 w-56 rounded-lg border border-border bg-background pl-8 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
      />
    </div>
  )
}

/* ─── Empty State ─────────────────────────────────────────────────────────── */

function NotesEmptyState() {
  return (
    <div className="flex min-h-[480px] flex-col items-center justify-center rounded-2xl bg-muted/50 px-8 py-16 text-center">
      <PlantIllustration />
      <h2 className="mt-6 text-[22px] font-bold leading-tight tracking-tight text-foreground">
        Tell someone how amazing they are
      </h2>
      <p className="mt-2.5 text-sm text-muted-foreground">
        Notes you sent or receive will appear here
      </p>
      <Link to="/notes/new" className="mt-8">
        <Button
          variant="brand"
          className="h-11 rounded-full px-8 text-sm font-medium"
        >
          Send your first note
        </Button>
      </Link>
    </div>
  )
}

/* ─── Plant Illustration ──────────────────────────────────────────────────── */

function PlantIllustration() {
  const coral = '#f07468'
  const ink = '#1c1c1c'
  const skin = '#f5dcc8'

  return (
    <svg
      viewBox="0 0 280 295"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-52 w-52"
      aria-hidden="true"
    >
      {/* Decorative grass marks — left */}
      <line x1="52" y1="250" x2="48" y2="276" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="62" y1="256" x2="60" y2="278" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="44" y1="258" x2="40" y2="279" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="70" y1="261" x2="68" y2="280" stroke={ink} strokeWidth="1" strokeLinecap="round" />

      {/* Decorative grass marks — right */}
      <line x1="228" y1="250" x2="232" y2="276" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="218" y1="256" x2="220" y2="278" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="236" y1="258" x2="240" y2="279" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="210" y1="261" x2="212" y2="280" stroke={ink} strokeWidth="1" strokeLinecap="round" />

      {/* Plant leaves — 5 in a fan arrangement, originating from (140, 212) */}
      {[-44, -22, 0, 22, 44].map((angle, i) => (
        <path
          key={i}
          d="M 0 0 Q -27 -50 0 -105 Q 27 -50 0 0 Z"
          fill={coral}
          stroke={ink}
          strokeWidth="2"
          strokeLinejoin="round"
          transform={`translate(140, 212) rotate(${angle})`}
        />
      ))}

      {/* Pot body */}
      <path
        d="M 116 210 L 112 250 Q 112 256 118 256 L 162 256 Q 168 256 168 250 L 164 210 Z"
        fill="#c9956a"
        stroke={ink}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Pot rim */}
      <rect x="111" y="205" width="58" height="9" rx="3" fill="#d4a880" stroke={ink} strokeWidth="2" />

      {/* Left arm wrapping under pot */}
      <path d="M 100 180 Q 84 220 114 250" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />
      {/* Right arm wrapping under pot */}
      <path d="M 180 180 Q 196 220 166 250" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Torso sides */}
      <line x1="102" y1="176" x2="104" y2="210" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="178" y1="176" x2="176" y2="210" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />

      {/* Neck */}
      <line x1="140" y1="169" x2="140" y2="179" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />

      {/* Head */}
      <circle cx="140" cy="150" r="21" fill={skin} stroke={ink} strokeWidth="2" />

      {/* Hair — top cap */}
      <path d="M 120 150 Q 121 128 140 126 Q 159 128 160 148" fill={ink} stroke={ink} strokeWidth="1" />

      {/* Hair bun */}
      <circle cx="162" cy="136" r="9" fill={ink} />

      {/* Eyes */}
      <circle cx="133" cy="153" r="2" fill={ink} />
      <circle cx="147" cy="153" r="2" fill={ink} />

      {/* Smile */}
      <path d="M 132 160 Q 140 166 148 160" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/* ─── Notes List ──────────────────────────────────────────────────────────── */

function NotesList({ notes }: { notes: NoteRow[] }) {
  return (
    <div className="space-y-2">
      {notes.map((note) => (
        <div
          key={note.id}
          className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">
              {note.displayName}
            </p>
            {note.summary && (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {note.summary}
              </p>
            )}
          </div>
          <span className="ml-4 shrink-0 text-xs capitalize text-muted-foreground">
            {note.kind}
          </span>
        </div>
      ))}
    </div>
  )
}
