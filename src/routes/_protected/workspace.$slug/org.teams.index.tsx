import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Users2,
  Plus,
  Pencil,
  Trash2,
  Archive,
  ArchiveRestore,
  Search,
  Lock,
  Globe,
  ChevronDown,
  ChevronRight,
} from 'lucide-react'
import {
  getTeams,
  getArchivedTeams,
  createTeam,
  updateTeam,
  archiveTeam,
  unarchiveTeam,
  deleteTeam,
} from '@/lib/teams.functions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

type TeamRow = Awaited<ReturnType<typeof getTeams>>[number]
type ArchivedTeamRow = Awaited<ReturnType<typeof getArchivedTeams>>[number]

export const Route = createFileRoute('/_protected/workspace/$slug/org/teams/')({
  loader: async ({ params }) => {
    const [teams, archived] = await Promise.all([
      getTeams({ data: { slug: params.slug } }),
      getArchivedTeams({ data: { slug: params.slug } }),
    ])
    return { teams, archived }
  },
  component: OrgTeamsPage,
})

function OrgTeamsPage() {
  const { teams, archived } = Route.useLoaderData()
  const { workspace } = Route.useRouteContext()
  const router = useRouter()

  const [search, setSearch] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [editTeam, setEditTeam] = useState<TeamRow | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const refresh = () => router.invalidate()

  const filtered = search.trim()
    ? teams.filter(
        (t) =>
          t.name.toLowerCase().includes(search.toLowerCase()) ||
          t.description?.toLowerCase().includes(search.toLowerCase()),
      )
    : teams

  async function handleArchive(team: TeamRow) {
    if (!confirm(`Archive "${team.name}"? It will be hidden but not deleted.`)) return
    setBusyId(team.id)
    try {
      await archiveTeam({ data: { slug: workspace.slug, teamId: team.id } })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to archive team')
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(team: TeamRow | ArchivedTeamRow) {
    if (!confirm(`Delete "${team.name}"? This permanently removes the team and its memberships.`))
      return
    setBusyId(team.id)
    try {
      await deleteTeam({ data: { slug: workspace.slug, teamId: team.id } })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete team')
    } finally {
      setBusyId(null)
    }
  }

  async function handleUnarchive(team: ArchivedTeamRow) {
    setBusyId(team.id)
    try {
      await unarchiveTeam({ data: { slug: workspace.slug, teamId: team.id } })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to restore team')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <PageHeader
          title="Teams"
          count={teams.length}
          action={
            <Button size="sm" className="gap-1.5" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              New team
            </Button>
          }
          className="mb-8"
        />

        {teams.length > 0 && (
          <div className="mb-4 relative max-w-sm">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teams…"
              className="pl-9"
            />
          </div>
        )}

        {teams.length === 0 ? (
          <EmptyState
            icon={Users2}
            title="No teams yet"
            description="Create a cross-functional team or squad to group people across departments."
            action={
              <Button size="sm" className="gap-1.5" onClick={() => setShowCreate(true)}>
                <Plus className="size-3.5" />
                New team
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState icon={Search} title="No teams match your search" />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Team
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Lead
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Members
                  </th>
                  <th className="hidden px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:table-cell">
                    Visibility
                  </th>
                  <th className="w-24 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((team) => {
                  const lead = team.leads[0]
                  return (
                    <tr key={team.id} className="transition-colors hover:bg-muted/30">
                      <td className="px-4 py-3">
                        <Link
                          from="/workspace/$slug/org/teams"
                          to="./$teamId"
                          params={{ teamId: team.id }}
                          className="flex items-center gap-2.5 group"
                        >
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/10">
                            <Users2 className="size-4 text-brand" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground group-hover:text-brand">
                              {team.name}
                            </p>
                            {team.description && (
                              <p className="truncate text-xs text-muted-foreground">
                                {team.description}
                              </p>
                            )}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {lead ? (
                          <div className="flex items-center gap-2">
                            <Avatar src={lead.userImage} name={lead.userName} size="sm" />
                            <span className="truncate text-foreground">{lead.userName}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">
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
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            onClick={() => setEditTeam(team)}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            title="Edit"
                            disabled={busyId === team.id}
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleArchive(team)}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            title="Archive"
                            disabled={busyId === team.id}
                          >
                            <Archive className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(team)}
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                            title="Delete"
                            disabled={busyId === team.id}
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Archived teams */}
        {archived.length > 0 && (
          <div className="mt-8">
            <button
              type="button"
              onClick={() => setShowArchived((s) => !s)}
              className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
            >
              {showArchived ? (
                <ChevronDown className="size-4" />
              ) : (
                <ChevronRight className="size-4" />
              )}
              Archived
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {archived.length}
              </span>
            </button>
            {showArchived && (
              <div className="mt-3 overflow-hidden rounded-xl border border-border bg-card">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-border">
                    {archived.map((team) => (
                      <tr key={team.id} className="transition-colors hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                              <Archive className="size-4 text-muted-foreground" />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{team.name}</p>
                              <p className="truncate text-xs text-muted-foreground">
                                {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1.5"
                              onClick={() => handleUnarchive(team)}
                              disabled={busyId === team.id}
                            >
                              <ArchiveRestore className="size-3.5" />
                              Restore
                            </Button>
                            <button
                              type="button"
                              onClick={() => handleDelete(team)}
                              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                              title="Delete permanently"
                              disabled={busyId === team.id}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {showCreate && (
        <TeamFormDialog
          slug={workspace.slug}
          onClose={() => setShowCreate(false)}
          onSaved={() => {
            setShowCreate(false)
            refresh()
          }}
        />
      )}
      {editTeam && (
        <TeamFormDialog
          slug={workspace.slug}
          team={editTeam}
          onClose={() => setEditTeam(null)}
          onSaved={() => {
            setEditTeam(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}

// ── Create / Edit team dialog ───────────────────────────────────────────

function TeamFormDialog({
  slug,
  team,
  onClose,
  onSaved,
}: {
  slug: string
  team?: TeamRow
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!team
  const [name, setName] = useState(team?.name ?? '')
  const [description, setDescription] = useState(team?.description ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!name.trim()) return
    setSaving(true)
    try {
      if (isEdit) {
        await updateTeam({
          data: {
            slug,
            teamId: team.id,
            name: name.trim(),
            description: description.trim() || null,
          },
        })
      } else {
        await createTeam({
          data: { slug, name: name.trim(), description: description.trim() || undefined },
        })
      }
      onSaved()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to save team')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit team' : 'New team'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Update the "${team.name}" team.`
              : 'Create a cross-functional team or squad. Members can come from any department.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Platform, Growth, Launch Squad"
              maxLength={255}
              autoFocus
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Description <span className="font-normal text-muted-foreground/60">(optional)</span>
            </label>
            <Textarea
              className="resize-none"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this team work on?"
              maxLength={2000}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
