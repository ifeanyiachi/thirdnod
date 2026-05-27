import { Link } from '@tanstack/react-router'
import {
  Bell,
  ChevronRight,
  Copy,
  Grid2X2,
  Plus,
  User,
  Users,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export type NoteFilter = 'all' | 'sent' | 'received' | 'archived'

const NAV_FILTERS: { label: string; value: NoteFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Sent', value: 'sent' },
  { label: 'Received', value: 'received' },
  { label: 'Archived', value: 'archived' },
]

export function DashboardSidebar({
  activePage,
  noteFilter,
  onNoteFilterChange,
  profileUrl,
  userName,
  userImage,
}: {
  activePage: 'dashboard' | 'settings'
  noteFilter?: NoteFilter
  onNoteFilterChange?: (f: NoteFilter) => void
  profileUrl: string
  userName: string
  userImage?: string | null
}) {
  function handleCopy() {
    navigator.clipboard.writeText(`https://${profileUrl}`)
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-border px-4 py-5">
      <Link
        to="/dashboard"
        className="mb-6 px-2 text-[17px] font-bold tracking-tight text-foreground"
      >
        joynotes
      </Link>

      <Link to="/notes/new" className="mb-5 block">
        <Button
          variant="brand"
          className="h-10 w-full gap-2 text-[13px] font-medium"
        >
          <Plus className="size-4" />
          Create new
        </Button>
      </Link>

      <nav className="flex flex-1 flex-col">
        <div className="mb-1 flex items-center gap-2 px-2 py-1">
          <Grid2X2 className="size-4 text-foreground" />
          <span className="text-sm font-semibold text-foreground">Notes</span>
        </div>

        {noteFilter !== undefined && onNoteFilterChange && (
          <div className="mb-4 space-y-0.5 pl-2">
            {NAV_FILTERS.map((item) => (
              <SidebarNavItem
                key={item.value}
                label={item.label}
                active={noteFilter === item.value}
                onClick={() => onNoteFilterChange(item.value)}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-foreground transition-colors hover:bg-muted"
        >
          <Users className="size-4" />
          <span className="font-medium">Wins</span>
        </button>

        <Link
          to="/settings" search={{ tab: 'profile' }}
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-muted',
            activePage === 'settings'
              ? 'bg-muted font-medium text-foreground'
              : 'text-foreground',
          )}
        >
          <User className="size-4" />
          <span className="font-medium">Profile</span>
        </Link>
      </nav>

      <div className="mt-auto space-y-4">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="mb-2 flex items-center gap-2 overflow-hidden rounded-md border border-border bg-background px-2.5 py-1.5">
            <span className="flex-1 truncate text-[11px] text-muted-foreground">
              https://{profileUrl}
            </span>
          </div>
          <Button
            variant="default"
            className="h-8 w-full gap-1.5 text-xs font-medium"
            onClick={handleCopy}
          >
            <Copy className="size-3" />
            Copy profile link
          </Button>
          <p className="mt-2 text-[11px] leading-snug text-muted-foreground">
            Share this link so others can thank you for your deeds
          </p>
        </div>

        <div className="flex items-center justify-between px-1">
          <Link to="/settings" search={{ tab: 'profile' }} className="flex items-center gap-2">
            {userImage ? (
              <img
                src={userImage}
                alt=""
                className="h-7 w-7 rounded-full object-cover ring-1 ring-border"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted ring-1 ring-border">
                <User className="size-3.5 text-muted-foreground" />
              </div>
            )}
            <span className="text-sm font-medium text-foreground">
              {userName}
            </span>
          </Link>
          <button
            type="button"
            aria-label="Notifications"
            className="flex h-7 w-7 items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted"
          >
            <Bell className="size-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}

function SidebarNavItem({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center justify-between rounded-md px-3 py-1.5 text-sm transition-colors',
        active
          ? 'bg-muted font-medium text-foreground'
          : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      <span>{label}</span>
      {active && <ChevronRight className="size-3.5 text-muted-foreground" />}
    </button>
  )
}
