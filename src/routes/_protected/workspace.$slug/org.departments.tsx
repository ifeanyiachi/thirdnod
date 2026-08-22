import { createFileRoute, redirect, useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  Crown,
  Search,
  X,
} from 'lucide-react'
import {
  getDepartments,
  getDepartment,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  setDepartmentHead,
  removeDepartmentHead,
} from '@/lib/departments.functions'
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
import { effectiveRole, hasMinRole } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

type DepartmentRow = Awaited<ReturnType<typeof getDepartments>>[number]

export const Route = createFileRoute('/_protected/workspace/$slug/org/departments')({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasMinRole(role, 'workspace_admin')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/org/people` as '/' })
    }
  },
  loader: ({ params }) => getDepartments({ data: { slug: params.slug } }),
  component: OrgDepartmentsPage,
})

function OrgDepartmentsPage() {
  const departments = Route.useLoaderData()
  const { workspace } = Route.useRouteContext()
  const router = useRouter()

  const [showCreate, setShowCreate] = useState(false)
  const [editDept, setEditDept] = useState<DepartmentRow | null>(null)
  const [headDept, setHeadDept] = useState<DepartmentRow | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const refresh = () => router.invalidate()

  async function handleDelete(dept: DepartmentRow) {
    if (!confirm(`Delete "${dept.name}"? Members will be unassigned from it.`)) return
    setBusyId(dept.id)
    try {
      await deleteDepartment({ data: { slug: workspace.slug, departmentId: dept.id } })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to delete department')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <PageHeader
          title="Departments"
          count={departments.length}
          action={
            <Button size="sm" className="gap-1.5" onClick={() => setShowCreate(true)}>
              <Plus className="size-3.5" />
              New department
            </Button>
          }
          className="mb-8"
        />

        {departments.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No departments yet"
            description="Create your first department to start organizing people by discipline."
            action={
              <Button size="sm" className="gap-1.5" onClick={() => setShowCreate(true)}>
                <Plus className="size-3.5" />
                New department
              </Button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Department
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Head
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Members
                  </th>
                  <th className="w-24 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {departments.map((dept) => (
                  <tr key={dept.id} className="transition-colors hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/10">
                          <Building2 className="size-4 text-brand" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-foreground">{dept.name}</p>
                          {dept.description && (
                            <p className="truncate text-xs text-muted-foreground">
                              {dept.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {dept.headName ? (
                        <div className="flex items-center gap-2">
                          <Avatar src={dept.headImage} name={dept.headName} size="sm" />
                          <span className="truncate text-foreground">{dept.headName}</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setHeadDept(dept)}
                          className="text-xs font-medium text-brand hover:text-brand/80"
                        >
                          Assign head
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {dept.memberCount} {dept.memberCount === 1 ? 'member' : 'members'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => setHeadDept(dept)}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          title="Set head"
                          disabled={busyId === dept.id}
                        >
                          <Crown className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditDept(dept)}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          title="Edit"
                          disabled={busyId === dept.id}
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(dept)}
                          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                          title="Delete"
                          disabled={busyId === dept.id}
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

      {showCreate && (
        <DepartmentFormDialog
          slug={workspace.slug}
          onClose={() => setShowCreate(false)}
          onSaved={() => {
            setShowCreate(false)
            refresh()
          }}
        />
      )}
      {editDept && (
        <DepartmentFormDialog
          slug={workspace.slug}
          dept={editDept}
          onClose={() => setEditDept(null)}
          onSaved={() => {
            setEditDept(null)
            refresh()
          }}
        />
      )}
      {headDept && (
        <SetHeadDialog
          slug={workspace.slug}
          dept={headDept}
          onClose={() => setHeadDept(null)}
          onSaved={() => {
            setHeadDept(null)
            refresh()
          }}
        />
      )}
    </div>
  )
}

// ── Create / Edit department dialog ─────────────────────────────────────

function DepartmentFormDialog({
  slug,
  dept,
  onClose,
  onSaved,
}: {
  slug: string
  dept?: DepartmentRow
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!dept
  const [name, setName] = useState(dept?.name ?? '')
  const [description, setDescription] = useState(dept?.description ?? '')
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    if (!name.trim()) return
    setSaving(true)
    try {
      if (isEdit) {
        await updateDepartment({
          data: {
            slug,
            departmentId: dept.id,
            name: name.trim(),
            description: description.trim() || null,
          },
        })
      } else {
        await createDepartment({
          data: { slug, name: name.trim(), description: description.trim() || undefined },
        })
      }
      onSaved()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to save department')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Edit department' : 'New department'}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Update the "${dept.name}" department.`
              : 'Add a new department to organize people by discipline.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Name</label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Engineering, Design, Product"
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
              placeholder="What does this department do?"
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

// ── Set head dialog ─────────────────────────────────────────────────────

type DeptMember = Awaited<ReturnType<typeof getDepartment>>['members'][number]

function SetHeadDialog({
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
  const [members, setMembers] = useState<DeptMember[]>([])
  const [headMemberId, setHeadMemberId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    getDepartment({ data: { slug, departmentId: dept.id } })
      .then((d) => {
        setMembers(d.members)
        setHeadMemberId(d.headMemberId)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [slug, dept.id])

  const filtered = search.trim()
    ? members.filter(
        (m) =>
          m.userName?.toLowerCase().includes(search.toLowerCase()) ||
          m.userEmail.toLowerCase().includes(search.toLowerCase()),
      )
    : members

  async function handleSet(memberId: string) {
    setBusy(true)
    try {
      await setDepartmentHead({ data: { slug, departmentId: dept.id, memberId } })
      onSaved()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to set head')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    setBusy(true)
    try {
      await removeDepartmentHead({ data: { slug, departmentId: dept.id } })
      onSaved()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove head')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Department head — {dept.name}</DialogTitle>
          <DialogDescription>
            The head becomes the manager for everyone in this department.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-8 text-center text-sm text-muted-foreground">Loading…</div>
        ) : members.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No one is in this department yet. Assign people to it from the People tab first.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search department members…"
                className="pl-9"
              />
            </div>
            <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
              {filtered.length === 0 ? (
                <p className="p-4 text-center text-xs text-muted-foreground">No matching members.</p>
              ) : (
                filtered.map((m) => {
                  const isHead = m.id === headMemberId
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => !isHead && handleSet(m.id)}
                      disabled={busy || isHead}
                      className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50 disabled:cursor-default"
                    >
                      <Avatar src={m.userImage} name={m.userName} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">
                          {m.userName ?? m.userEmail}
                        </p>
                        {m.jobTitle && (
                          <p className="truncate text-xs text-muted-foreground">{m.jobTitle}</p>
                        )}
                      </div>
                      {isHead && (
                        <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[10px] font-semibold text-brand">
                          <Crown className="size-3" />
                          Head
                        </span>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          {headMemberId && (
            <Button
              variant="outline"
              onClick={handleRemove}
              disabled={busy}
              className="mr-auto gap-1.5 text-destructive hover:text-destructive"
            >
              <X className="size-3.5" />
              Remove head
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
