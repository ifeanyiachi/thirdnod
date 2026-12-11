import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import {
  Search,
  UserPlus,
  UserCog,
  Upload,
  MoreHorizontal,
  Mail,
  X,
  RefreshCw,
  Shield,
  ShieldCheck,
  User,
  Pencil,
  Users,
  PenLine,
  ChevronDown,
  Building2,
  Users2,
  Check,
} from 'lucide-react'
import {
  getWorkspaceMembers,
  updateMemberRole,
  removeMember,
} from '@/lib/workspace-members.functions'
import {
  getWorkspaceInvitations,
  inviteMember,
  cancelInvitation,
  resendInvitation,
} from '@/lib/workspace-invites.functions'
import {
  listDepartments,
  listTeamsForFilter,
  getMemberAdminProfile,
  updateMemberAdminProfile,
} from '@/lib/workspace-directory.functions'
import {
  provisionMember,
  resendClaimEmail,
} from '@/lib/workspace-provision.functions'
import { addTeamMember, removeTeamMember } from '@/lib/teams.functions'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Popover,
  PopoverTrigger,
  PopoverContent,
} from '@/components/ui/popover'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
const CsvImportModal = lazy(() =>
  import('@/components/workspace/csv-import-modal').then((m) => ({ default: m.CsvImportModal })),
)
const CreateCardDialog = lazy(() =>
  import('@/components/workspace/cards/create-card-dialog').then((m) => ({
    default: m.CreateCardDialog,
  })),
)
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

type Member = Awaited<ReturnType<typeof getWorkspaceMembers>>[number]
type Invitation = Awaited<ReturnType<typeof getWorkspaceInvitations>>[number]
const ROLES = [
  { value: 'workspace_admin', label: 'Admin', icon: ShieldCheck },
  { value: 'manager', label: 'Manager', icon: Shield },
  { value: 'member', label: 'Member', icon: User },
] as const

export const Route = createFileRoute(
  '/_protected/workspace/$slug/org/people',
)({
  loader: async ({ params }) => {
    const [members, invitations, departments, teams] = await Promise.all([
      getWorkspaceMembers({ data: { slug: params.slug } }),
      getWorkspaceInvitations({ data: { slug: params.slug } }).catch(
        () => [] as Invitation[],
      ),
      listDepartments({ data: { slug: params.slug } }),
      listTeamsForFilter({ data: { slug: params.slug } }),
    ])
    return { members, invitations, departments, teams }
  },
  component: WorkspaceMembersPage,
})

function WorkspaceMembersPage() {
  const { members, invitations, departments, teams } = Route.useLoaderData()
  const { workspace, member: currentMember, isOwner, user } = Route.useRouteContext()
  const router = useRouter()

  const isAdmin = isOwner || currentMember.role === 'workspace_admin'
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState<Set<string>>(new Set())
  const [teamFilter, setTeamFilter] = useState<Set<string>>(new Set())
  const [accessFilter, setAccessFilter] = useState<Set<string>>(new Set())
  const [showInviteForm, setShowInviteForm] = useState(false)
  const [showProvisionForm, setShowProvisionForm] = useState(false)
  const [showImportModal, setShowImportModal] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<string>('member')
  const [inviting, setInviting] = useState(false)
  const [provisionEmail, setProvisionEmail] = useState('')
  const [provisionName, setProvisionName] = useState('')
  const [provisionRole, setProvisionRole] = useState<string>('member')
  const [provisionDepartment, setProvisionDepartment] = useState('')
  const [provisionJobTitle, setProvisionJobTitle] = useState('')
  const [provisioning, setProvisioning] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null)
  const [cardRecipientMember, setCardRecipientMember] = useState<Member | null>(null)

  const canCreateCard =
    currentMember.role === 'workspace_admin' ||
    currentMember.role === 'manager' ||
    workspace.allowMemberCardCreation === true

  const pickableMembers = members.map((m) => ({
    userId: m.userId,
    userName: m.userName,
    userEmail: m.userEmail,
    userImage: m.userImage,
    jobTitle: m.jobTitle,
    department: m.department,
  }))

  const memberIdMap: Record<string, string> = {}
  for (const m of members) {
    memberIdMap[m.userId] = m.id
  }

  const filtered = members.filter((m) => {
    if (deptFilter.size > 0 && !(m.departmentId && deptFilter.has(m.departmentId)))
      return false
    if (teamFilter.size > 0 && !m.teams.some((t) => teamFilter.has(t.teamId)))
      return false
    if (accessFilter.size > 0 && !accessFilter.has(m.role ?? 'member')) return false
    if (
      search &&
      !m.userName?.toLowerCase().includes(search.toLowerCase()) &&
      !m.userEmail?.toLowerCase().includes(search.toLowerCase())
    )
      return false
    return true
  })

  const hasFilters =
    deptFilter.size > 0 || teamFilter.size > 0 || accessFilter.size > 0
  const deptById = new Map(departments.map((d) => [d.id, d.name]))
  const teamById = new Map(teams.map((t) => [t.id, t.name]))
  const accessLabel = (v: string) =>
    ROLES.find((r) => r.value === v)?.label ?? v.replace('_', ' ')

  function toggleFrom(
    setter: (fn: (prev: Set<string>) => Set<string>) => void,
    value: string,
  ) {
    setter((prev) => {
      const next = new Set(prev)
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return next
    })
  }

  function clearAllFilters() {
    setDeptFilter(new Set())
    setTeamFilter(new Set())
    setAccessFilter(new Set())
  }

  async function handleProvision() {
    if (!provisionEmail.trim() || !provisionName.trim()) return
    setProvisioning(true)
    try {
      await provisionMember({
        data: {
          slug: workspace.slug,
          email: provisionEmail.trim(),
          name: provisionName.trim(),
          role: provisionRole as 'workspace_admin' | 'manager' | 'member',
          department: provisionDepartment.trim() || undefined,
          jobTitle: provisionJobTitle.trim() || undefined,
        },
      })
      setProvisionEmail('')
      setProvisionName('')
      setProvisionRole('member')
      setProvisionDepartment('')
      setProvisionJobTitle('')
      setShowProvisionForm(false)
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to add account')
    } finally {
      setProvisioning(false)
    }
  }

  async function handleResendClaim(memberId: string) {
    setActionLoading(memberId)
    try {
      await resendClaimEmail({ data: { slug: workspace.slug, memberId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to resend setup email')
    } finally {
      setActionLoading(null)
    }
  }

  async function handleInvite() {
    if (!inviteEmail.trim()) return
    setInviting(true)
    try {
      await inviteMember({
        data: {
          slug: workspace.slug,
          email: inviteEmail.trim(),
          role: inviteRole as 'workspace_admin' | 'manager' | 'member',
        },
      })
      setInviteEmail('')
      setInviteRole('member')
      setShowInviteForm(false)
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to send invitation')
    } finally {
      setInviting(false)
    }
  }

  async function handleRoleChange(memberId: string, role: string) {
    setActionLoading(memberId)
    try {
      await updateMemberRole({
        data: {
          slug: workspace.slug,
          memberId,
          role: role as 'workspace_admin' | 'manager' | 'member',
        },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update role')
    } finally {
      setActionLoading(null)
    }
  }

  async function handleRemove(memberId: string) {
    if (!confirm('Are you sure you want to remove this member?')) return
    setActionLoading(memberId)
    try {
      await removeMember({ data: { slug: workspace.slug, memberId } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to remove member')
    } finally {
      setActionLoading(null)
    }
  }

  async function handleCancelInvite(invitationId: string) {
    setActionLoading(invitationId)
    try {
      await cancelInvitation({
        data: { slug: workspace.slug, invitationId },
      })
      router.invalidate()
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Failed to cancel invitation',
      )
    } finally {
      setActionLoading(null)
    }
  }

  async function handleResendInvite(invitationId: string) {
    setActionLoading(invitationId)
    try {
      await resendInvitation({
        data: { slug: workspace.slug, invitationId },
      })
      router.invalidate()
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Failed to resend invitation',
      )
    } finally {
      setActionLoading(null)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="People"
          count={members.length}
          action={
            isAdmin ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => setShowImportModal(true)}
                >
                  <Upload className="size-3.5" />
                  Import
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => { setShowProvisionForm(!showProvisionForm); setShowInviteForm(false) }}
                >
                  <UserCog className="size-3.5" />
                  Add Account
                </Button>
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => { setShowInviteForm(!showInviteForm); setShowProvisionForm(false) }}
                >
                  <UserPlus className="size-3.5" />
                  Invite
                </Button>
              </div>
            ) : undefined
          }
          className="mb-8"
        />

        {/* Invite form */}
        {showInviteForm && (
          <div className="mb-6 rounded-xl border border-border bg-card p-4">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-caption font-medium text-muted-foreground">
                  Email address
                </label>
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@company.com"
                  onKeyDown={(e) => e.key === 'Enter' && handleInvite()}
                />
              </div>
              <div className="w-36">
                <label className="mb-1 block text-caption font-medium text-muted-foreground">
                  Role
                </label>
                <select aria-label="Invite role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
                >
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                size="sm"
                onClick={handleInvite}
                disabled={inviting || !inviteEmail.trim()}
              >
                {inviting ? 'Sending…' : 'Send'}
              </Button>
            </div>
          </div>
        )}

        {/* Provision form */}
        {showProvisionForm && (
          <div className="mb-6 rounded-xl border border-border bg-card p-4">
            <div className="grid gap-3">
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Email address
                  </label>
                  <Input
                    type="email"
                    value={provisionEmail}
                    onChange={(e) => setProvisionEmail(e.target.value)}
                    placeholder="employee@company.com"
                  />
                </div>
                <div className="flex-1">
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Full name
                  </label>
                  <Input
                    type="text"
                    value={provisionName}
                    onChange={(e) => setProvisionName(e.target.value)}
                    placeholder="Jane Doe"
                  />
                </div>
                <div className="w-36">
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Role
                  </label>
                  <select aria-label="Role"
                    value={provisionRole}
                    onChange={(e) => setProvisionRole(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Department <span className="font-normal text-muted-foreground/60">(optional)</span>
                  </label>
                  <Input
                    type="text"
                    value={provisionDepartment}
                    onChange={(e) => setProvisionDepartment(e.target.value)}
                    placeholder="e.g. Engineering"
                  />
                </div>
                <div className="flex-1">
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Job title <span className="font-normal text-muted-foreground/60">(optional)</span>
                  </label>
                  <Input
                    type="text"
                    value={provisionJobTitle}
                    onChange={(e) => setProvisionJobTitle(e.target.value)}
                    placeholder="e.g. Software Engineer"
                  />
                </div>
                <Button
                  size="sm"
                  onClick={handleProvision}
                  disabled={provisioning || !provisionEmail.trim() || !provisionName.trim()}
                >
                  {provisioning ? 'Adding…' : 'Add'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Filter bar */}
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50" />
            <Input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people…"
              className="pl-9"
            />
          </div>
          {departments.length > 0 && (
            <FilterDropdown
              label="Department"
              icon={Building2}
              selected={deptFilter}
              onToggle={(v) => toggleFrom(setDeptFilter, v)}
              options={departments.map((d) => ({
                value: d.id,
                label: d.name,
                count: d.memberCount,
              }))}
            />
          )}
          {teams.length > 0 && (
            <FilterDropdown
              label="Team"
              icon={Users2}
              selected={teamFilter}
              onToggle={(v) => toggleFrom(setTeamFilter, v)}
              options={teams.map((t) => ({
                value: t.id,
                label: t.name,
                count: t.memberCount,
              }))}
            />
          )}
          {isAdmin && (
            <FilterDropdown
              label="Access"
              icon={ShieldCheck}
              selected={accessFilter}
              onToggle={(v) => toggleFrom(setAccessFilter, v)}
              options={ROLES.map((r) => ({ value: r.value, label: r.label }))}
            />
          )}
        </div>

        {/* Active filter chips */}
        {hasFilters && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-caption font-semibold text-muted-foreground">
              {filtered.length} of {members.length}
            </span>
            {[...deptFilter].map((id) => (
              <FilterChip
                key={`d-${id}`}
                label={deptById.get(id) ?? 'Department'}
                onRemove={() => toggleFrom(setDeptFilter, id)}
              />
            ))}
            {[...teamFilter].map((id) => (
              <FilterChip
                key={`t-${id}`}
                label={teamById.get(id) ?? 'Team'}
                onRemove={() => toggleFrom(setTeamFilter, id)}
              />
            ))}
            {[...accessFilter].map((v) => (
              <FilterChip
                key={`a-${v}`}
                label={accessLabel(v)}
                onRemove={() => toggleFrom(setAccessFilter, v)}
              />
            ))}
            <button
              type="button"
              onClick={clearAllFilters}
              className="text-caption font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground"
            >
              Clear all
            </button>
          </div>
        )}

        {/* Members table */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search || hasFilters ? 'No people match your filters' : 'No people yet'}
            description={search || hasFilters ? 'Try a different search term or filter.' : undefined}
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-body">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-eyebrow uppercase text-muted-foreground">
                    Name
                  </th>
                  <th className="hidden px-4 py-3 text-eyebrow uppercase text-muted-foreground sm:table-cell">
                    Title
                  </th>
                  <th className="hidden px-4 py-3 text-eyebrow uppercase text-muted-foreground md:table-cell">
                    Department
                  </th>
                  <th className="hidden px-4 py-3 text-eyebrow uppercase text-muted-foreground lg:table-cell">
                    Teams
                  </th>
                  {isAdmin && (
                    <th className="px-4 py-3 text-eyebrow uppercase text-muted-foreground">
                      Access
                    </th>
                  )}
                  {(isAdmin || canCreateCard) && (
                    <th className="w-16 px-4 py-3" />
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((m) => {
                  const isOwner = m.userId === workspace.ownerId
                  const isSelf = m.id === currentMember.id
                  return (
                    <tr
                      key={m.id}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar src={m.userImage} name={m.userName} size="md" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {m.userName ?? 'Unknown'}
                              {isSelf && (
                                <span className="ml-1 text-caption text-muted-foreground">
                                  (you)
                                </span>
                              )}
                              {isOwner && (
                                <span className="ml-1.5 rounded bg-warning-soft px-1.5 py-0.5 text-micro font-semibold text-warning-strong">
                                  Owner
                                </span>
                              )}
                              {m.status === 'pending_claim' && (
                                <span className="ml-1.5 rounded bg-orange-100 px-1.5 py-0.5 text-micro font-semibold text-orange-700">
                                  Pending setup
                                </span>
                              )}
                            </p>
                            <p className="truncate text-caption text-muted-foreground">
                              {m.userEmail}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">
                        {m.jobTitle ?? '—'}
                      </td>
                      <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">
                        {m.departmentName ?? '—'}
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        {m.teams.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {m.teams.map((t) => (
                              <span
                                key={t.teamId}
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-micro font-medium',
                                  t.role === 'lead'
                                    ? 'bg-brand/10 text-brand-strong'
                                    : 'bg-muted text-muted-foreground',
                                )}
                              >
                                {t.teamName}
                                {t.role === 'lead' && ' ★'}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-micro font-medium capitalize',
                              m.role === 'workspace_admin'
                                ? 'bg-info-soft text-info-strong'
                                : m.role === 'manager'
                                  ? 'bg-contributor-soft text-contributor-strong'
                                  : 'bg-muted text-muted-foreground',
                            )}
                          >
                            {(m.role ?? 'member').replace('_', ' ')}
                          </span>
                        </td>
                      )}
                      {(isAdmin || canCreateCard) && (
                        <td className="px-4 py-3 text-right">
                          {!isSelf && (
                            <div className="flex items-center justify-end gap-0.5">
                              {isAdmin && !isOwner && m.status !== 'pending_claim' && (
                                <button
                                  type="button"
                                  onClick={() => setEditingMemberId(m.id)}
                                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                  title="Edit profile"
                                >
                                  <Pencil className="size-3.5" />
                                </button>
                              )}
                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
                                  disabled={actionLoading === m.id}
                                >
                                  <MoreHorizontal className="size-4" />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  {canCreateCard && m.status !== 'pending_claim' && (
                                    <DropdownMenuItem
                                      onClick={() => setCardRecipientMember(m)}
                                    >
                                      <PenLine className="mr-2 size-3.5" />
                                      Create a Card
                                    </DropdownMenuItem>
                                  )}
                                  {isAdmin && !isOwner && (
                                    <>
                                      {m.status === 'pending_claim' ? (
                                        <>
                                          <DropdownMenuItem
                                            onClick={() => handleResendClaim(m.id)}
                                          >
                                            <RefreshCw className="mr-2 size-3.5" />
                                            Resend setup email
                                          </DropdownMenuItem>
                                          <DropdownMenuItem
                                            className="text-destructive focus:text-destructive"
                                            onClick={() => handleRemove(m.id)}
                                          >
                                            <X className="mr-2 size-3.5" />
                                            Remove
                                          </DropdownMenuItem>
                                        </>
                                      ) : (
                                        <>
                                          {ROLES.filter((r) => r.value !== m.role).map((r) => (
                                            <DropdownMenuItem
                                              key={r.value}
                                              onClick={() => handleRoleChange(m.id, r.value)}
                                            >
                                              <r.icon className="mr-2 size-3.5" />
                                              Make {r.label}
                                            </DropdownMenuItem>
                                          ))}
                                          <DropdownMenuItem
                                            className="text-destructive focus:text-destructive"
                                            onClick={() => handleRemove(m.id)}
                                          >
                                            <X className="mr-2 size-3.5" />
                                            Remove
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </>
                                  )}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pending invitations */}
        {isAdmin && invitations.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-3 text-body font-semibold text-foreground">
              Pending Invitations
              <Badge variant="count" shape="pill" className="ml-2">
                {invitations.length}
              </Badge>
            </h2>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <table className="w-full text-left text-body">
                <tbody className="divide-y divide-border">
                  {invitations.map((inv) => (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-caption font-medium text-muted-foreground">
                            <Mail className="size-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {inv.email}
                            </p>
                            <p className="text-caption text-muted-foreground">
                              Invited by {inv.inviterName} ·{' '}
                              {inv.createdAt
                                ? new Date(inv.createdAt).toLocaleDateString()
                                : '—'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="secondary" shape="pill" className="capitalize">
                          {(inv.role ?? 'member').replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            title="Resend"
                            onClick={() => handleResendInvite(inv.id)}
                            disabled={actionLoading === inv.id}
                          >
                            <RefreshCw className="size-3.5" />
                          </button>
                          <button
                            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-destructive"
                            title="Cancel"
                            onClick={() => handleCancelInvite(inv.id)}
                            disabled={actionLoading === inv.id}
                          >
                            <X className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Edit member drawer */}
      {editingMemberId && (
        <MemberEditDrawer
          slug={workspace.slug}
          memberId={editingMemberId}
          members={members}
          departments={departments}
          teams={teams}
          ownerId={workspace.ownerId}
          onClose={() => setEditingMemberId(null)}
          onSaved={() => {
            setEditingMemberId(null)
            router.invalidate()
          }}
        />
      )}

      {/* CSV import modal */}
      {showImportModal && (
        <Suspense fallback={null}>
          <CsvImportModal
            slug={workspace.slug}
            onClose={() => setShowImportModal(false)}
            onComplete={() => router.invalidate()}
          />
        </Suspense>
      )}

      {/* Create card dialog */}
      {cardRecipientMember && (
        <Suspense fallback={null}>
          <CreateCardDialog
            slug={workspace.slug}
            currentUserId={user.id}
            members={pickableMembers}
            memberIdMap={memberIdMap}
            prefillRecipient={{
              userId: cardRecipientMember.userId,
              userName: cardRecipientMember.userName,
              userEmail: cardRecipientMember.userEmail,
              userImage: cardRecipientMember.userImage,
              jobTitle: cardRecipientMember.jobTitle,
              department: cardRecipientMember.department,
            }}
            onClose={() => setCardRecipientMember(null)}
          />
        </Suspense>
      )}
    </div>
  )
}

// ── Filter dropdown (searchable multi-select) ───────────────────────────

function FilterDropdown({
  label,
  icon: Icon,
  options,
  selected,
  onToggle,
}: {
  label: string
  icon: typeof Building2
  options: { value: string; label: string; count?: number }[]
  selected: Set<string>
  onToggle: (value: string) => void
}) {
  const [q, setQ] = useState('')
  const searchable = options.length > 8
  const shown = searchable
    ? options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()))
    : options

  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          'flex h-9 items-center gap-2 rounded-lg border px-3 text-body font-medium transition-colors',
          selected.size > 0
            ? 'border-brand bg-accent text-brand-strong'
            : 'border-border text-foreground hover:bg-muted/50',
        )}
      >
        <Icon className="size-3.5" />
        {label}
        {selected.size > 0 && (
          <span className="rounded-full bg-brand px-1.5 text-micro font-bold text-white">
            {selected.size}
          </span>
        )}
        <ChevronDown className="size-3.5 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-0">
        {searchable && (
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="size-3.5 text-muted-foreground/60" />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Filter ${label.toLowerCase()}…`}
              className="w-full bg-transparent text-body outline-none placeholder:text-muted-foreground/60"
            />
          </div>
        )}
        <div className="max-h-64 overflow-y-auto py-1">
          {shown.length === 0 ? (
            <p className="px-3 py-4 text-center text-caption text-muted-foreground">
              No matches
            </p>
          ) : (
            shown.map((o) => {
              const checked = selected.has(o.value)
              return (
                <button
                  key={o.value}
                  type="button"
                  onClick={() => onToggle(o.value)}
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-body hover:bg-muted/60"
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded border-[1.5px] transition-colors',
                      checked
                        ? 'border-brand bg-brand text-white'
                        : 'border-border',
                    )}
                  >
                    {checked && <Check className="size-3" />}
                  </span>
                  <span className="flex-1 truncate">{o.label}</span>
                  {o.count !== undefined && (
                    <span className="text-caption text-muted-foreground">{o.count}</span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function FilterChip({
  label,
  onRemove,
}: {
  label: string
  onRemove: () => void
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-accent py-1 pl-2.5 pr-1 text-caption font-medium text-brand-strong">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="flex size-4 items-center justify-center rounded-full hover:bg-brand/20"
        aria-label={`Remove ${label} filter`}
      >
        <X className="size-3" />
      </button>
    </span>
  )
}

// ── Member Edit Drawer ──────────────────────────────────────────────────

type DepartmentOption = { id: string; name: string; memberCount: number }
type TeamOption = { id: string; name: string; memberCount: number }
type MemberTeamInfo = { teamId: string; teamName: string; role: string | null }

function MemberEditDrawer({
  slug,
  memberId,
  members,
  departments,
  teams,
  ownerId,
  onClose,
  onSaved,
}: {
  slug: string
  memberId: string
  members: Member[]
  departments: DepartmentOption[]
  teams: TeamOption[]
  ownerId: string
  onClose: () => void
  onSaved: () => void
}) {
  const member = members.find((m) => m.id === memberId)
  const isOwnerMember = member?.userId === ownerId
  const initialRole = member?.role ?? 'member'

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [jobTitle, setJobTitle] = useState('')
  const [departmentId, setDepartmentId] = useState<string | null>(null)
  const [access, setAccess] = useState<string>(initialRole)
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [employmentStartDate, setEmploymentStartDate] = useState('')
  const [memberTeams, setMemberTeams] = useState<MemberTeamInfo[]>([])
  const initialTeamIds = useRef<Set<string>>(new Set())

  useEffect(() => {
    getMemberAdminProfile({ data: { slug, memberId } })
      .then((profile) => {
        setJobTitle(profile.jobTitle ?? '')
        setDepartmentId(profile.departmentId ?? null)
        setDateOfBirth(profile.dateOfBirth ?? '')
        setEmploymentStartDate(profile.employmentStartDate ?? '')
        setMemberTeams(profile.teams ?? [])
        initialTeamIds.current = new Set(
          (profile.teams ?? []).map((t) => t.teamId),
        )
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [slug, memberId])

  async function handleSave() {
    setSaving(true)
    try {
      await updateMemberAdminProfile({
        data: {
          slug,
          memberId,
          jobTitle: jobTitle || null,
          departmentId: departmentId || null,
          dateOfBirth: dateOfBirth || null,
          employmentStartDate: employmentStartDate || null,
        },
      })

      if (!isOwnerMember && access !== initialRole) {
        await updateMemberRole({
          data: {
            slug,
            memberId,
            role: access as 'workspace_admin' | 'manager' | 'member',
          },
        })
      }

      const currentTeamIds = new Set(memberTeams.map((t) => t.teamId))
      const toAdd = [...currentTeamIds].filter(
        (id) => !initialTeamIds.current.has(id),
      )
      const toRemove = [...initialTeamIds.current].filter(
        (id) => !currentTeamIds.has(id),
      )
      await Promise.all([
        ...toAdd.map((teamId) => addTeamMember({ data: { slug, teamId, memberId } })),
        ...toRemove.map((teamId) =>
          removeTeamMember({ data: { slug, teamId, memberId } }),
        ),
      ])

      onSaved()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSaving(false)
    }
  }

  const availableTeams = teams.filter(
    (t) => !memberTeams.some((mt) => mt.teamId === t.id),
  )

  function addToTeam(t: TeamOption) {
    setMemberTeams((prev) => [
      ...prev,
      { teamId: t.id, teamName: t.name, role: 'member' },
    ])
  }
  function removeFromTeam(teamId: string) {
    setMemberTeams((prev) => prev.filter((t) => t.teamId !== teamId))
  }

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent onClose={onClose} className="w-[420px] max-w-[92vw]">
        <SheetHeader>
          <div className="flex items-center gap-3 pr-8">
            <Avatar src={member?.userImage} name={member?.userName} size="md" />
            <div className="min-w-0">
              <SheetTitle className="truncate text-body-lg">
                {member?.userName ?? 'Member'}
              </SheetTitle>
              <p className="truncate text-caption text-muted-foreground">
                {member?.userEmail}
              </p>
            </div>
          </div>
        </SheetHeader>

        {loading ? (
          <div className="py-12 text-center text-body text-muted-foreground">
            Loading…
          </div>
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div>
                <label className="mb-1 block text-caption font-medium text-muted-foreground">
                  Job Title
                </label>
                <Input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Software Engineer"
                />
              </div>

              <div>
                <label className="mb-1 block text-caption font-medium text-muted-foreground">
                  Department{' '}
                  <span className="font-normal text-muted-foreground/60">· one only</span>
                </label>
                <select
                  aria-label="Department"
                  value={departmentId ?? ''}
                  onChange={(e) => setDepartmentId(e.target.value || null)}
                  className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
                >
                  <option value="">No department</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
                  Teams / Squads{' '}
                  <span className="font-normal text-muted-foreground/60">· many</span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  {memberTeams.map((t) => (
                    <span
                      key={t.teamId}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full py-1 pl-2.5 pr-1 text-caption font-medium',
                        t.role === 'lead'
                          ? 'bg-accent text-brand-strong'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {t.teamName}
                      {t.role === 'lead' && ' ★'}
                      <button
                        type="button"
                        onClick={() => removeFromTeam(t.teamId)}
                        className="flex size-4 items-center justify-center rounded-full hover:bg-foreground/10"
                        aria-label={`Remove from ${t.teamName}`}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                  {availableTeams.length > 0 && (
                    <Popover>
                      <PopoverTrigger className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-caption font-medium text-muted-foreground hover:text-foreground">
                        <UserPlus className="size-3" /> Add to team
                      </PopoverTrigger>
                      <PopoverContent align="start" className="w-56 p-0">
                        <div className="max-h-56 overflow-y-auto py-1">
                          {availableTeams.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => addToTeam(t)}
                              className="flex w-full items-center justify-between px-3 py-1.5 text-left text-body hover:bg-muted/60"
                            >
                              <span className="truncate">{t.name}</span>
                              <span className="text-caption text-muted-foreground">
                                {t.memberCount}
                              </span>
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>
                  )}
                  {memberTeams.length === 0 && availableTeams.length === 0 && (
                    <span className="text-caption text-muted-foreground">No teams</span>
                  )}
                </div>
              </div>

              {!isOwnerMember && (
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Access{' '}
                    <span className="font-normal text-muted-foreground/60">· permission</span>
                  </label>
                  <select
                    aria-label="Access"
                    value={access}
                    onChange={(e) => setAccess(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Date of Birth
                  </label>
                  <Input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-caption font-medium text-muted-foreground">
                    Start Date
                  </label>
                  <Input
                    type="date"
                    value={employmentStartDate}
                    onChange={(e) => setEmploymentStartDate(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 border-t border-border px-5 py-4">
              <Button variant="outline" onClick={onClose} className="flex-1">
                Cancel
              </Button>
              <Button
                variant="brand"
                onClick={handleSave}
                disabled={saving}
                className="flex-1"
              >
                {saving ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
