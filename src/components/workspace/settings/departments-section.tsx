import { useState, useEffect, useCallback } from 'react'
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  UserPlus,
  UserMinus,
  Crown,
  Users,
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
  getDepartments,
  getDepartment,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  setDepartmentHead,
  removeDepartmentHead,
  assignMemberDepartment,
  removeMemberFromDepartment,
} from '@/lib/departments.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'

type DepartmentRow = {
  id: string
  name: string
  description: string | null
  headMemberId: string | null
  headName: string | null
  headImage: string | null
  memberCount: number
}

type DepartmentDetail = {
  id: string
  name: string
  description: string | null
  headMemberId: string | null
  members: DeptMember[]
}

type DeptMember = {
  id: string
  userId: string
  role: string
  jobTitle: string | null
  userName: string | null
  userEmail: string
  userImage: string | null
}

type WorkspaceMember = {
  id: string
  userId: string
  userName: string | null
  userImage: string | null
  status: string | null
}

export function DepartmentsSection({ workspace }: { workspace: WorkspaceCtx }) {
  const [departments, setDepartments] = useState<DepartmentRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [editDept, setEditDept] = useState<DepartmentRow | null>(null)
  const [detailDept, setDetailDept] = useState<DepartmentRow | null>(null)

  const loadDepartments = useCallback(async () => {
    try {
      const data = await getDepartments({ data: { slug: workspace.slug } })
      setDepartments(data as DepartmentRow[])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [workspace.slug])

  useEffect(() => {
    loadDepartments()
  }, [loadDepartments])

  const handleDelete = async (dept: DepartmentRow) => {
    if (!confirm(`Delete "${dept.name}"? Members will be unassigned.`)) return
    try {
      await deleteDepartment({
        data: { slug: workspace.slug, departmentId: dept.id },
      })
      loadDepartments()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete department')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-lg text-foreground">Departments</h2>
          <p className="text-sm text-muted-foreground">
            Organize members into departments and assign department heads.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Building2 className="size-4 text-brand" />
            <h3 className="text-sm font-semibold text-foreground">All Departments</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
              {departments.length}
            </span>
          </div>
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="mr-1 size-3.5" />
            Create Department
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
        ) : departments.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            No departments yet. Create your first department to start organizing your team.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {departments.map((dept) => (
              <div
                key={dept.id}
                className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/30"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-brand/10">
                  <Building2 className="size-4 text-brand" />
                </span>
                <button
                  className="min-w-0 flex-1 text-left"
                  onClick={() => setDetailDept(dept)}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">{dept.name}</span>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {dept.memberCount} {dept.memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                  {dept.headName && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Crown className="size-3" />
                      {dept.headName}
                    </p>
                  )}
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title="Manage members"
                    onClick={() => setDetailDept(dept)}
                  >
                    <Users className="size-3.5" />
                  </button>
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    title="Edit"
                    onClick={() => setEditDept(dept)}
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                    title="Delete"
                    onClick={() => handleDelete(dept)}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreate && (
        <CreateDepartmentDialog
          slug={workspace.slug}
          onClose={() => setShowCreate(false)}
          onCreated={loadDepartments}
        />
      )}
      {editDept && (
        <EditDepartmentDialog
          slug={workspace.slug}
          dept={editDept}
          onClose={() => setEditDept(null)}
          onSaved={loadDepartments}
        />
      )}
      {detailDept && (
        <DepartmentDetailDialog
          slug={workspace.slug}
          dept={detailDept}
          onClose={() => setDetailDept(null)}
          onChanged={loadDepartments}
        />
      )}
    </div>
  )
}

// ── Create Department Dialog ──────────────────────────────────────────

function CreateDepartmentDialog({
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
      await createDepartment({
        data: {
          slug,
          name: name.trim(),
          description: description.trim() || undefined,
        },
      })
      onCreated()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to create department')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Create Department</DialogTitle>
          <DialogDescription>
            Add a new department to your workspace.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Name</label>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Engineering, Marketing, Design"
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
              placeholder="What does this department do?"
              maxLength={2000}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="brand" onClick={handleCreate} disabled={saving || !name.trim()}>
            {saving ? 'Creating...' : 'Create Department'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ── Edit Department Dialog ────────────────────────────────────────────

function EditDepartmentDialog({
  slug,
  dept,
  onClose,
  onSaved,
}: {
  slug: string
  dept: DepartmentRow
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(dept.name)
  const [description, setDescription] = useState(dept.description || '')
  const [saving, setSaving] = useState(false)

  const handleSave = async () => {
    if (!name.trim()) return
    setSaving(true)
    try {
      await updateDepartment({
        data: {
          slug,
          departmentId: dept.id,
          name: name.trim(),
          description: description.trim() || null,
        },
      })
      onSaved()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to update department')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Edit Department</DialogTitle>
          <DialogDescription>
            Update &quot;{dept.name}&quot; department settings.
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

// ── Department Detail Dialog (members, head assignment) ───────────────

function DepartmentDetailDialog({
  slug,
  dept,
  onClose,
  onChanged,
}: {
  slug: string
  dept: DepartmentRow
  onClose: () => void
  onChanged: () => void
}) {
  const [detail, setDetail] = useState<DepartmentDetail | null>(null)
  const [allMembers, setAllMembers] = useState<WorkspaceMember[]>([])
  const [loading, setLoading] = useState(true)
  const [showAddMember, setShowAddMember] = useState(false)
  const [showSetHead, setShowSetHead] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const [deptData, membersData] = await Promise.all([
        getDepartment({ data: { slug, departmentId: dept.id } }),
        getWorkspaceMembers({ data: { slug } }),
      ])
      setDetail(deptData as DepartmentDetail)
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
  }, [slug, dept.id])

  useEffect(() => {
    load()
  }, [load])

  const handleRemoveMember = async (memberId: string, memberName: string | null) => {
    if (!confirm(`Remove ${memberName || 'this member'} from ${dept.name}?`)) return
    setBusy(true)
    try {
      await removeMemberFromDepartment({ data: { slug, memberId } })
      load()
      onChanged()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove member')
    } finally {
      setBusy(false)
    }
  }

  const handleRemoveHead = async () => {
    if (!confirm(`Remove the department head from ${dept.name}?`)) return
    setBusy(true)
    try {
      await removeDepartmentHead({ data: { slug, departmentId: dept.id } })
      load()
      onChanged()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove department head')
    } finally {
      setBusy(false)
    }
  }

  const headMember = detail?.members.find((m) => m.id === detail.headMemberId)
  const nonHeadMembers = detail?.members.filter((m) => m.id !== detail.headMemberId) ?? []
  const assignedMemberIds = new Set(detail?.members.map((m) => m.id) ?? [])
  const unassignedMembers = allMembers.filter((m) => !assignedMemberIds.has(m.id))

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{dept.name}</DialogTitle>
          <DialogDescription>
            {dept.description || 'Manage department members and head.'}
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
            {/* Department Head */}
            <div className="rounded-lg border border-border bg-muted/20 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Crown className="size-3" />
                  Department Head
                </span>
                {headMember ? (
                  <button
                    className="text-xs text-muted-foreground transition-colors hover:text-red-600"
                    onClick={handleRemoveHead}
                    disabled={busy}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    className="text-xs text-brand transition-colors hover:text-brand/80"
                    onClick={() => setShowSetHead(true)}
                  >
                    Assign Head
                  </button>
                )}
              </div>
              {headMember ? (
                <div className="flex items-center gap-2">
                  {headMember.userImage ? (
                    <img src={headMember.userImage} alt="" className="size-7 rounded-full object-cover" />
                  ) : (
                    <span className="flex size-7 items-center justify-center rounded-full bg-brand/10 text-[10px] font-bold text-brand">
                      {(headMember.userName || '?').charAt(0).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{headMember.userName}</p>
                    {headMember.jobTitle && (
                      <p className="truncate text-xs text-muted-foreground">{headMember.jobTitle}</p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No department head assigned.</p>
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
              {nonHeadMembers.length === 0 && !headMember ? (
                <p className="py-4 text-center text-xs text-muted-foreground">
                  No members in this department yet.
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto rounded-lg border border-border">
                  {nonHeadMembers.map((m) => (
                    <div
                      key={m.id}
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
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-red-50 hover:text-red-600"
                        title="Remove from department"
                        onClick={() => handleRemoveMember(m.id, m.userName)}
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
        <AddMemberDialog
          slug={slug}
          departmentId={dept.id}
          departmentName={dept.name}
          unassigned={unassignedMembers}
          onClose={() => setShowAddMember(false)}
          onAdded={() => {
            load()
            onChanged()
          }}
        />
      )}
      {showSetHead && (
        <SetHeadDialog
          slug={slug}
          departmentId={dept.id}
          departmentName={dept.name}
          members={detail?.members ?? []}
          allMembers={allMembers}
          onClose={() => setShowSetHead(false)}
          onSet={() => {
            load()
            onChanged()
          }}
        />
      )}
    </Dialog>
  )
}

// ── Add Member Dialog ─────────────────────────────────────────────────

function AddMemberDialog({
  slug,
  departmentId,
  departmentName,
  unassigned,
  onClose,
  onAdded,
}: {
  slug: string
  departmentId: string
  departmentName: string
  unassigned: WorkspaceMember[]
  onClose: () => void
  onAdded: () => void
}) {
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const filtered = search.trim()
    ? unassigned.filter((m) =>
        m.userName?.toLowerCase().includes(search.toLowerCase()),
      )
    : unassigned

  const handleAdd = async (memberId: string) => {
    setSaving(true)
    try {
      await assignMemberDepartment({ data: { slug, memberId, departmentId } })
      onAdded()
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
          <DialogTitle>Add Member to {departmentName}</DialogTitle>
          <DialogDescription>
            Select a workspace member to add to this department.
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
                {unassigned.length === 0 ? 'All members are already assigned to a department.' : 'No matching members.'}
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

// ── Set Head Dialog ───────────────────────────────────────────────────

function SetHeadDialog({
  slug,
  departmentId,
  departmentName,
  members,
  allMembers,
  onClose,
  onSet,
}: {
  slug: string
  departmentId: string
  departmentName: string
  members: DeptMember[]
  allMembers: WorkspaceMember[]
  onClose: () => void
  onSet: () => void
}) {
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const deptMemberIds = new Set(members.map((m) => m.id))
  const candidates = allMembers.filter((m) => deptMemberIds.has(m.id) || true)

  const filtered = search.trim()
    ? candidates.filter((m) =>
        m.userName?.toLowerCase().includes(search.toLowerCase()),
      )
    : candidates

  const handleSet = async (memberId: string) => {
    setSaving(true)
    try {
      if (!deptMemberIds.has(memberId)) {
        await assignMemberDepartment({ data: { slug, memberId, departmentId } })
      }
      await setDepartmentHead({ data: { slug, departmentId, memberId } })
      onSet()
      onClose()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to set department head')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Assign Head for {departmentName}</DialogTitle>
          <DialogDescription>
            Select a member to lead this department. They will automatically become the manager for all department members.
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
                  {deptMemberIds.has(m.id) && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      in dept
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
