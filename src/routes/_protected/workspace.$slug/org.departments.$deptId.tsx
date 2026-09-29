import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import {
  Building2,
  ArrowLeft,
  Crown,
  UserPlus,
  UserMinus,
  Search,
  MoreHorizontal,
} from 'lucide-react'
import {
  getDepartment,
  addDepartmentMember,
  removeDepartmentMember,
  setDepartmentHead,
  removeDepartmentHead,
} from '@/lib/departments.functions'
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

type DepartmentDetail = Awaited<ReturnType<typeof getDepartment>>
type DepartmentMember = DepartmentDetail['members'][number]
type WorkspaceMember = Awaited<ReturnType<typeof getWorkspaceMembers>>[number]

export const Route = createFileRoute('/_protected/workspace/$slug/org/departments/$deptId')({
  loader: ({ params }) =>
    getDepartment({ data: { slug: params.slug, departmentId: params.deptId } }),
  component: DepartmentDetailPage,
})

function DepartmentDetailPage() {
  const dept = Route.useLoaderData()
  const { slug, deptId } = Route.useParams()
  const router = useRouter()

  const [showAdd, setShowAdd] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  const refresh = () => router.invalidate()

  async function handleRemove(m: DepartmentMember) {
    if (!confirm(`Remove ${m.userName ?? m.userEmail} from ${dept.name}?`)) return
    setBusyId(m.id)
    try {
      await removeDepartmentMember({ data: { slug, departmentId: deptId, memberId: m.id } })
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to remove member')
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggleHead(m: DepartmentMember) {
    setBusyId(m.id)
    try {
      if (m.id === dept.headMemberId) {
        await removeDepartmentHead({ data: { slug, departmentId: deptId } })
      } else {
        await setDepartmentHead({ data: { slug, departmentId: deptId, memberId: m.id } })
      }
      refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Failed to update head')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 sm:px-8">
        <Link
          from="/workspace/$slug/org/departments/$deptId"
          to="/workspace/$slug/org/departments"
          params={{ slug }}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          All departments
        </Link>

        {/* Header */}
        <div className="mb-8 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand/10">
              <Building2 className="size-5 text-brand" />
            </span>
            <div className="min-w-0">
              <h1 className="text-xl font-semibold text-foreground">{dept.name}</h1>
              {dept.description && (
                <p className="mt-1 text-sm text-muted-foreground">{dept.description}</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {dept.members.length}{' '}
                {dept.members.length === 1 ? 'member' : 'members'}
              </p>
            </div>
          </div>
          <Button size="sm" className="gap-1.5 shrink-0" onClick={() => setShowAdd(true)}>
            <UserPlus className="size-3.5" />
            Add member
          </Button>
        </div>

        {/* Members table */}
        {dept.members.length === 0 ? (
          <EmptyState
            icon={Building2}
            title="No members yet"
            description="Assign people to this department to organize them by discipline."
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
                  <th className="hidden px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:table-cell">
                    Title
                  </th>
                  <th className="hidden px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:table-cell">
                    Role
                  </th>
                  <th className="w-16 px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dept.members.map((m) => {
                  const isHead = m.id === dept.headMemberId
                  return (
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
                      <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                        {m.jobTitle ?? '—'}
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">
                        {isHead ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-brand">
                            <Crown className="size-3" />
                            Head
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Member</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                            disabled={busyId === m.id}
                          >
                            <MoreHorizontal className="size-4" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleToggleHead(m)}>
                              <Crown className="mr-2 size-3.5" />
                              {isHead ? 'Remove as head' : 'Make head'}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => handleRemove(m)}
                            >
                              <UserMinus className="mr-2 size-3.5" />
                              Remove from department
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showAdd && (
        <AddMemberDialog
          slug={slug}
          deptId={deptId}
          deptName={dept.name}
          existingMemberIds={new Set(dept.members.map((m) => m.id))}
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
  deptId,
  deptName,
  existingMemberIds,
  onClose,
  onAdded,
}: {
  slug: string
  deptId: string
  deptName: string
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
      await addDepartmentMember({ data: { slug, departmentId: deptId, memberId } })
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
          <DialogTitle>Add member to {deptName}</DialogTitle>
          <DialogDescription>
            Assign someone to this department. Each person belongs to one department —
            picking someone moves them here.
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
                  ? 'Everyone is already in this department.'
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
