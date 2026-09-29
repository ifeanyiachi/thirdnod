import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import {
  Users2,
  ArrowLeft,
  Crown,
  UserPlus,
  UserMinus,
  Search,
  Lock,
  Globe,
  MoreHorizontal,
} from 'lucide-react'
import {
  getTeam,
  addTeamMember,
  removeTeamMember,
  setTeamLead,
  removeTeamLead,
} from '@/lib/teams.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

type TeamDetail = Awaited<ReturnType<typeof getTeam>>
type TeamMember = TeamDetail['members'][number]
type WorkspaceMember = Awaited<ReturnType<typeof getWorkspaceMembers>>[number]

export const Route = createFileRoute('/_protected/workspace/$slug/org/teams/$teamId')({
  loader: ({ params }) =>
    getTeam({ data: { slug: params.slug, teamId: params.teamId } }),
  component: TeamDetailPage,
})

function TeamDetailPage() {
  const team = Route.useLoaderData()
  const { slug, teamId } = Route.useParams()
  const router = useRouter()

  const [showAdd, setShowAdd] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const refresh = () => router.invalidate()

  async function handleRemove(m: TeamMember) {
    if (!confirm(`Remove ${m.userName ?? m.userEmail} from ${team.name}?`)) return
    setBusyId(m.memberId)
    try {
      await removeTeamMember({ data: { slug, teamId, memberId: m.memberId } })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove member')
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleLead(m: TeamMember) {
    setBusyId(m.memberId)
    try {
      if (m.role === 'lead') {
        await removeTeamLead({ data: { slug, teamId, memberId: m.memberId } })
      } else {
        await setTeamLead({ data: { slug, teamId, memberId: m.memberId } })
      }
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to update lead')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <Link
          from="/workspace/$slug/org/teams/$teamId"
          to="/workspace/$slug/org/teams"
          params={{ slug }}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          All teams
        </Link>

        {/* Header */}
        <div className="mb-8 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand/10">
              <Users2 className="size-5 text-brand" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold text-foreground">{team.name}</h1>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize',
                    team.visibility === 'private'
                      ? 'bg-muted text-muted-foreground'
                      : 'bg-accent text-brand',
                  )}
                >
                  {team.visibility === 'private' ? (
                    <Lock className="size-3" />
                  ) : (
                    <Globe className="size-3" />
                  )}
                  {team.visibility}
                </span>
              </div>
              {team.description && (
                <p className="mt-1 text-sm text-muted-foreground">{team.description}</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {team.members.length}{' '}
                {team.members.length === 1 ? 'member' : 'members'}
              </p>
            </div>
          </div>
          <Button size="sm" className="gap-1.5 shrink-0" onClick={() => setShowAdd(true)}>
            <UserPlus className="size-3.5" />
            Add member
          </Button>
        </div>

        {/* Members table */}
        {team.members.length === 0 ? (
          <EmptyState
            icon={Users2}
            title="No members yet"
            description="Add people from any department to this cross-functional team."
            action={
              <Button size="sm" className="gap-1.5" onClick={() => setShowAdd(true)}>
                <UserPlus className="size-3.5" />
                Add member
              </Button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Name
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Department
                  </th>
                  <th className="hidden px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:table-cell">
                    Role on team
                  </th>
                  <th className="w-16 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {team.members.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar src={m.userImage} name={m.userName} size="md" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">
                            {m.userName ?? 'Unknown'}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {m.userEmail}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {m.departmentName ?? '—'}
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">
                      {m.role === 'lead' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-brand">
                          <Crown className="size-3" />
                          Lead
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Member</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                          disabled={busyId === m.memberId}
                        >
                          <MoreHorizontal className="size-4" />
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleToggleLead(m)}>
                            <Crown className="mr-2 size-3.5" />
                            {m.role === 'lead' ? 'Remove as lead' : 'Make lead'}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive focus:text-destructive"
                            onClick={() => handleRemove(m)}
                          >
                            <UserMinus className="mr-2 size-3.5" />
                            Remove from team
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <AddMemberDialog
          slug={slug}
          teamId={teamId}
          teamName={team.name}
          existingMemberIds={new Set(team.members.map((m) => m.memberId))}
          onClose={() => setShowAdd(false)}
          onAdded={() => {
            setShowAdd(false)
            refresh()
          }}
        />
      )}
    </div>
  )
}

// ── Add member dialog ───────────────────────────────────────────────────

function AddMemberDialog({
  slug,
  teamId,
  teamName,
  existingMemberIds,
  onClose,
  onAdded,
}: {
  slug: string
  teamId: string
  teamName: string
  existingMemberIds: Set<string>
  onClose: () => void
  onAdded: () => void
}) {
  const [members, setMembers] = useState<WorkspaceMember[] | null>(null)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getWorkspaceMembers({ data: { slug } })
      .then((rows) => setMembers(rows))
      .catch(() => setMembers([]))
  }, [slug])

  const candidates = (members ?? []).filter(
    (m) => m.status === 'active' && !existingMemberIds.has(m.id),
  )
  const filtered = search.trim()
    ? candidates.filter(
        (m) =>
          m.userName?.toLowerCase().includes(search.toLowerCase()) ||
          m.userEmail?.toLowerCase().includes(search.toLowerCase()),
      )
    : candidates

  async function handleAdd(memberId: string) {
    setBusy(true)
    try {
      await addTeamMember({ data: { slug, teamId, memberId } })
      onAdded()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to add member')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Add member to {teamName}</DialogTitle>
          <DialogDescription>
            Pick anyone in the workspace — teams are cross-functional.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people…"
              className="pl-9"
            />
          </div>
          <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
            {members === null ? (
              <p className="p-4 text-center text-xs text-muted-foreground">Loading…</p>
            ) : filtered.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                {candidates.length === 0
                  ? 'Everyone is already on this team.'
                  : 'No matching people.'}
              </p>
            ) : (
              filtered.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleAdd(m.id)}
                  disabled={busy}
                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50 disabled:opacity-50"
                >
                  <Avatar src={m.userImage} name={m.userName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">
                      {m.userName ?? m.userEmail}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.departmentName ?? 'No department'}
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
