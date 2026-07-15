import { useState, useEffect, useCallback } from 'react'
import {
  Users2,
  Plus,
  Pencil,
  Trash2,
  Archive,
  UserPlus,
  UserMinus,
  Crown,
  Users,
  ArrowRightLeft,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { type WorkspaceCtx, inputClass } from './types'
import {
  getTeams,
  getArchivedTeams,
  getTeam,
  createTeam,
  updateTeam,
  archiveTeam,
  unarchiveTeam,
  deleteTeam,
  addTeamMember,
  removeTeamMember,
  setTeamLead,
  removeTeamLead,
  transferMember,
} from '@/lib/teams.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'

const selectClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50'

type TeamRow = {
  id: string
  name: string
  description: string | null
  isArchived: boolean | null
  visibility: string | null
  memberCount: number
  leads?: { teamId: string; memberId: string; userName: string | null; userImage: string | null }[]
}

type TeamMember = {
  id: string
  memberId: string
  role: string
  userId: string
  workspaceRole: string
  jobTitle: string | null
  userName: string | null
  userEmail: string
  userImage: string | null
}

type TeamDetail = {
  id: string
  name: string
  description: string | null
  members: TeamMember[]
}

type WorkspaceMember = {
  id: string
  userId: string
  userName: string | null
  userImage: string | null
  status: string | null
}

export function TeamsSection({ workspace }: { workspace: WorkspaceCtx }) {
  const [teams, setTeams] = useState<TeamRow[]>([])
  const [archivedTeams, setArchivedTeams] = useState<TeamRow[]>([])
  const [showArchived, setShowArchived] = useState(false)
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [editTeam, setEditTeam] = useState<TeamRow | null>(null)
  const [detailTeam, setDetailTeam] = useState<TeamRow | null>(null)

  const loadTeams = useCallback(async () => {
    try {
      const data = await getTeams({ data: { slug: workspace.slug } })
      setTeams(data as TeamRow[])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [workspace.slug])

  const loadArchivedTeams = useCallback(async () => {
    try {
      const data = await getArchivedTeams({ data: { slug: workspace.slug } })
      setArchivedTeams(data as TeamRow[])
    } catch {
      // ignore
    }
  }, [workspace.slug])

  useEffect(() => {
    loadTeams()
    loadArchivedTeams()
  }, [loadTeams, loadArchivedTeams])

  const handleArchive = async (team: TeamRow) => {
    if (!confirm(`Archive "${team.name}"? It will be hidden but not deleted.`)) return
    try {
      await archiveTeam({ data: { slug: workspace.slug, teamId: team.id } })
      loadTeams()
      if (showArchived) loadArchivedTeams()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to archive team')
    }
  }

  const handleUnarchive = async (team: TeamRow) => {
    try {
      await unarchiveTeam({ data: { slug: workspace.slug, teamId: team.id } })
      loadTeams()
      loadArchivedTeams()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to restore team')
    }
  }

  const handleDeleteArchived = async (team: TeamRow) => {
    if (!confirm(`Permanently delete "${team.name}"? This cannot be undone.`)) return
    try {
      await deleteTeam({ data: { slug: workspace.slug, teamId: team.id } })
      loadArchivedTeams()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete team')
    }
  }

  const handleDelete = async (team: TeamRow) => {
    if (!confirm(`Permanently delete "${team.name}"? This cannot be undone.`)) return
    try {
      await deleteTeam({ data: { slug: workspace.slug, teamId: team.id } })
      loadTeams()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete team')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-lg text-foreground">Teams</h2>
          <p className="text-sm text-muted-foreground">
            Create cross-functional teams and assign team leads.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Users2 className="size-4 text-brand" />
            <h3 className="text-sm font-semibold text-foreground">All Teams</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {teams.length}
            </span>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="mr-1 size-3.5" />
            Create Team
          </Button>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-3">
                <div className="size-8 rounded-lg bg-muted" />
                <div className="h-4 w-32 rounded bg-muted" />
                <div className="h-4 w-20 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : teams.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No teams yet. Create your first cross-functional team.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {teams.map((team) => (
              <div
                key={team.id}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-brand/10">
                  <Users2 className="size-4 text-brand" />
                </span>
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setDetailTeam(team)}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{team.name}</span>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                  {(team.leads ?? []).length > 0 && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Crown className="size-3" />
                      {(team.leads ?? []).map((l) => l.userName).join(', ')}
                    </p>
                  )}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title="Manage members"
                    onClick={() => setDetailTeam(team)}
                  >
                    <Users className="size-3.5" />
                  </button>
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title="Edit"
                    onClick={() => setEditTeam(team)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-amber-50 hover:text-amber-600"
                    title="Archive"
                    onClick={() => handleArchive(team)}
                  >
                    <Archive className="size-3.5" />
                  </button>
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                    title="Delete"
                    onClick={() => handleDelete(team)}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Archived teams toggle */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
          onClick={() => setShowArchived(!showArchived)}
        >
          <Archive className="size-3.5" />
          {showArchived ? 'Hide archived teams' : 'Show archived teams'}
          {archivedTeams.length > 0 && !showArchived && (
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
              {archivedTeams.length}
            </span>
          )}
        </button>
      </div>

      {showArchived && (
        <div className="rounded-xl border border-border bg-card">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Archive className="size-4 text-muted-foreground" />
            <h3 className="text-sm font-semibold text-foreground">Archived Teams</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {archivedTeams.length}
            </span>
          </div>

          {archivedTeams.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">
              No archived teams.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {archivedTeams.map((team) => (
                <div
                  key={team.id}
                  className="flex items-center gap-3 px-4 py-3 opacity-70 transition-colors hover:bg-muted/30 hover:opacity-100"
                >
                  <span className="flex size-8 items-center justify-center rounded-lg bg-muted">
                    <Users2 className="size-4 text-muted-foreground" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{team.name}</span>
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        {team.memberCount} {team.memberCount === 1 ? 'member' : 'members'}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => handleUnarchive(team)}
                    >
                      Restore
                    </Button>
                    <button
                      className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                      title="Delete permanently"
                      onClick={() => handleDeleteArchived(team)}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showCreate && (
        <CreateTeamDialog
          slug={workspace.slug}
          onClose={() => setShowCreate(false)}
          onCreated={loadTeams}
        />
      )}
      {editTeam && (
        <EditTeamDialog
          slug={workspace.slug}
          team={editTeam}
          onClose={() => setEditTeam(null)}
          onSaved={loadTeams}
        />
      )}
      {detailTeam && (
        <TeamDetailDialog
          slug={workspace.slug}
          team={detailTeam}
          allTeams={teams}
          onClose={() => setDetailTeam(null)}
          onChanged={loadTeams}
        />
      )}
    </div>
  )
}

// ── Create Team Dialog ────────────────────────────────────────────────

function CreateTeamDialog({
  slug,
  onClose,
  onCreated,
}: {
  slug: string
  onClose: () => void
  onCreated: () => void
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [saving, setSaving] = useState(false)

  const handleCreate = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await createTeam({
        data: {
          slug,
          name: name.trim(),
          description: description.trim() || undefined,
        },
      })
      onCreated()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to create team')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Create Team</DialogTitle>
          <DialogDescription>
            Add a new cross-functional team to your workspace.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Name</label>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Growth, Checkout, Platform"
              maxLength={255}
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Description (optional)</label>
            <textarea
              className={`${inputClass} resize-none`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this team work on?"
              maxLength={2000}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleCreate} disabled={saving || !name.trim()}>
            {saving ? 'Creating...' : 'Create Team'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Edit Team Dialog ──────────────────────────────────────────────────

function EditTeamDialog({
  slug,
  team,
  onClose,
  onSaved,
}: {
  slug: string
  team: TeamRow
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(team.name)
  const [description, setDescription] = useState(team.description || '')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await updateTeam({
        data: {
          slug,
          teamId: team.id,
          name: name.trim(),
          description: description.trim() || null,
        },
      })
      onSaved()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to update team')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Edit Team</DialogTitle>
          <DialogDescription>
            Update &quot;{team.name}&quot; team settings.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Name</label>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={255}
              autoFocus
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Description (optional)</label>
            <textarea
              className={`${inputClass} resize-none`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Team Detail Dialog (members, lead assignment, transfer) ──────────

function TeamDetailDialog({
  slug,
  team,
  allTeams,
  onClose,
  onChanged,
}: {
  slug: string
  team: TeamRow
  allTeams: TeamRow[]
  onClose: () => void
  onChanged: () => void
}) {
  const [detail, setDetail] = useState<TeamDetail | null>(null)
  const [allMembers, setAllMembers] = useState<WorkspaceMember[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddMember, setShowAddMember] = useState(false)
  const [showSetLead, setShowSetLead] = useState(false)
  const [transferTarget, setTransferTarget] = useState<TeamMember | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [teamData, membersData] = await Promise.all([
        getTeam({ data: { slug, teamId: team.id } }),
        getWorkspaceMembers({ data: { slug } }),
      ])
      setDetail(teamData as TeamDetail)
      setAllMembers(
        membersData
          .filter((m) => m.status === 'active')
          .map((m) => ({
            id: m.id,
            userId: m.userId,
            userName: m.userName,
            userImage: m.userImage,
            status: m.status,
          })),
      )
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [slug, team.id])

  useEffect(() => {
    load()
  }, [load])

  const handleRemoveMember = async (memberId: string, memberName: string | null) => {
    if (!confirm(`Remove ${memberName || 'this member'} from ${team.name}?`)) return
    setBusy(true)
    try {
      await removeTeamMember({ data: { slug, teamId: team.id, memberId } })
      load()
      onChanged()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove member')
    } finally {
      setBusy(false)
    }
  }

  const handleRemoveLead = async (memberId: string) => {
    if (!confirm('Remove lead role? They will remain a team member.')) return
    setBusy(true)
    try {
      await removeTeamLead({ data: { slug, teamId: team.id, memberId } })
      load()
      onChanged()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove lead')
    } finally {
      setBusy(false)
    }
  }

  const leads = detail?.members.filter((m) => m.role === 'lead') ?? []
  const regularMembers = detail?.members.filter((m) => m.role !== 'lead') ?? []
  const teamMemberIds = new Set(detail?.members.map((m) => m.memberId) ?? [])
  const availableMembers = allMembers.filter((m) => !teamMemberIds.has(m.id))

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{team.name}</DialogTitle>
          <DialogDescription>
            {team.description || 'Manage team members and leads.'}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="space-y-2 py-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center gap-3">
                <div className="size-8 rounded-full bg-muted" />
                <div className="h-4 w-32 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Team Leads */}
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Crown className="size-3" />
                  Team Leads
                </span>
                <button
                  className="text-xs text-brand transition-colors hover:text-brand/80"
                  onClick={() => setShowSetLead(true)}
                >
                  Assign Lead
                </button>
              </div>
              {leads.length === 0 ? (
                <p className="text-xs text-muted-foreground">No team lead assigned.</p>
              ) : (
                <div className="space-y-1">
                  {leads.map((m) => (
                    <div key={m.memberId} className="flex items-center gap-2">
                      {m.userImage ? (
                        <img src={m.userImage} alt="" className="size-7 rounded-full object-cover" />
                      ) : (
                        <span className="flex size-7 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                          {(m.userName || '?').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{m.userName}</p>
                        {m.jobTitle && (
                          <p className="truncate text-xs text-muted-foreground">{m.jobTitle}</p>
                        )}
                      </div>
                      <button
                        className="text-xs text-muted-foreground transition-colors hover:text-red-600"
                        onClick={() => handleRemoveLead(m.memberId)}
                        disabled={busy}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Members List */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Users className="size-3" />
                  Members
                  <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                    {detail?.members.length ?? 0}
                  </span>
                </span>
                <button
                  className="flex items-center gap-1 text-xs text-brand transition-colors hover:text-brand/80"
                  onClick={() => setShowAddMember(true)}
                >
                  <UserPlus className="size-3" />
                  Add Member
                </button>
              </div>
              {regularMembers.length === 0 && leads.length === 0 ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No members on this team yet.
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto rounded-lg border border-border">
                  {regularMembers.map((m) => (
                    <div
                      key={m.memberId}
                      className="flex items-center gap-2 px-3 py-2 transition-colors hover:bg-muted/30"
                    >
                      {m.userImage ? (
                        <img src={m.userImage} alt="" className="size-7 rounded-full object-cover" />
                      ) : (
                        <span className="flex size-7 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                          {(m.userName || '?').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-foreground">{m.userName || m.userEmail}</p>
                        {m.jobTitle && (
                          <p className="truncate text-xs text-muted-foreground">{m.jobTitle}</p>
                        )}
                      </div>
                      <button
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        title="Transfer to another team"
                        onClick={() => setTransferTarget(m)}
                        disabled={busy}
                      >
                        <ArrowRightLeft className="size-3.5" />
                      </button>
                      <button
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                        title="Remove from team"
                        onClick={() => handleRemoveMember(m.memberId, m.userName)}
                        disabled={busy}
                      >
                        <UserMinus className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>

      {showAddMember && (
        <AddTeamMemberDialog
          slug={slug}
          teamId={team.id}
          teamName={team.name}
          available={availableMembers}
          onClose={() => setShowAddMember(false)}
          onAdded={async () => {
            await load()
            onChanged()
          }}
        />
      )}
      {showSetLead && (
        <SetTeamLeadDialog
          slug={slug}
          teamId={team.id}
          teamName={team.name}
          teamMembers={detail?.members ?? []}
          allMembers={allMembers}
          onClose={() => setShowSetLead(false)}
          onSet={async () => {
            await load()
            onChanged()
          }}
        />
      )}
      {transferTarget && (
        <TransferMemberDialog
          slug={slug}
          fromTeamId={team.id}
          fromTeamName={team.name}
          member={transferTarget}
          otherTeams={allTeams.filter((t) => t.id !== team.id)}
          onClose={() => setTransferTarget(null)}
          onTransferred={() => {
            load()
            onChanged()
          }}
        />
      )}
    </Dialog>
  )
}

// ── Add Team Member Dialog ────────────────────────────────────────────

function AddTeamMemberDialog({
  slug,
  teamId,
  teamName,
  available,
  onClose,
  onAdded,
}: {
  slug: string
  teamId: string
  teamName: string
  available: WorkspaceMember[]
  onClose: () => void
  onAdded: () => void | Promise<void>
}) {
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const filtered = search.trim()
    ? available.filter((m) =>
        m.userName?.toLowerCase().includes(search.toLowerCase()),
      )
    : available

  const handleAdd = async (memberId: string) => {
    setSaving(true)
    try {
      await addTeamMember({ data: { slug, teamId, memberId } })
      await onAdded()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to add member')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Add Member to {teamName}</DialogTitle>
          <DialogDescription>
            Select a workspace member to add to this team.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search members..."
              autoFocus
            />
          </div>
          <div className="max-h-60 overflow-y-auto rounded-lg border border-border">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">
                {available.length === 0 ? 'All workspace members are already on this team.' : 'No matching members.'}
              </div>
            ) : (
              filtered.map((m) => (
                <button
                  key={m.id}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
                  onClick={() => handleAdd(m.id)}
                  disabled={saving}
                >
                  {m.userImage ? (
                    <img src={m.userImage} alt="" className="size-6 rounded-full object-cover" />
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                      {(m.userName || '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate">{m.userName || 'Unknown'}</span>
                </button>
              ))
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Set Team Lead Dialog ──────────────────────────────────────────────

function SetTeamLeadDialog({
  slug,
  teamId,
  teamName,
  teamMembers,
  allMembers,
  onClose,
  onSet,
}: {
  slug: string
  teamId: string
  teamName: string
  teamMembers: TeamMember[]
  allMembers: WorkspaceMember[]
  onClose: () => void
  onSet: () => void | Promise<void>
}) {
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const existingLeadIds = new Set(teamMembers.filter((m) => m.role === 'lead').map((m) => m.memberId))
  const candidates = allMembers.filter((m) => !existingLeadIds.has(m.id))
  const teamMemberIds = new Set(teamMembers.map((m) => m.memberId))

  const filtered = search.trim()
    ? candidates.filter((m) =>
        m.userName?.toLowerCase().includes(search.toLowerCase()),
      )
    : candidates

  const handleSet = async (memberId: string) => {
    setSaving(true)
    try {
      await setTeamLead({ data: { slug, teamId, memberId } })
      await onSet()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to set team lead')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Assign Lead for {teamName}</DialogTitle>
          <DialogDescription>
            Select a member to lead this team. If they are not on the team yet, they will be added automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search members..."
              autoFocus
            />
          </div>
          <div className="max-h-60 overflow-y-auto rounded-lg border border-border">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-xs text-muted-foreground">No matching members.</div>
            ) : (
              filtered.map((m) => (
                <button
                  key={m.id}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
                  onClick={() => handleSet(m.id)}
                  disabled={saving}
                >
                  {m.userImage ? (
                    <img src={m.userImage} alt="" className="size-6 rounded-full object-cover" />
                  ) : (
                    <span className="flex size-6 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                      {(m.userName || '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="truncate">{m.userName || 'Unknown'}</span>
                  {teamMemberIds.has(m.id) && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      on team
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Transfer Member Dialog ────────────────────────────────────────────

function TransferMemberDialog({
  slug,
  fromTeamId,
  fromTeamName,
  member,
  otherTeams,
  onClose,
  onTransferred,
}: {
  slug: string
  fromTeamId: string
  fromTeamName: string
  member: TeamMember
  otherTeams: TeamRow[]
  onClose: () => void
  onTransferred: () => void
}) {
  const [toTeamId, setToTeamId] = useState(otherTeams[0]?.id ?? '')
  const [mode, setMode] = useState<'move' | 'copy'>('move')
  const [saving, setSaving] = useState(false)

  const handleTransfer = async () => {
    if (!toTeamId) return
    setSaving(true)
    try {
      await transferMember({
        data: {
          slug,
          memberId: member.memberId,
          fromTeamId,
          toTeamId,
          mode,
        },
      })
      onTransferred()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to transfer member')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Transfer {member.userName || 'Member'}</DialogTitle>
          <DialogDescription>
            Transfer from {fromTeamName} to another team.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Target Team</label>
            <select
              className={selectClass}
              value={toTeamId}
              onChange={(e) => setToTeamId(e.target.value)}
            >
              {otherTeams.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Mode</label>
            <select
              className={selectClass}
              value={mode}
              onChange={(e) => setMode(e.target.value as 'move' | 'copy')}
            >
              <option value="move">Move (remove from {fromTeamName})</option>
              <option value="copy">Copy (keep on both teams)</option>
            </select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleTransfer} disabled={saving || !toTeamId || otherTeams.length === 0}>
            {saving ? 'Transferring...' : mode === 'move' ? 'Move Member' : 'Copy Member'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
