import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState, useEffect, lazy, Suspense } from 'react'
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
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
  '/_protected/workspace/$slug/members',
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
  const { workspace, member: currentMember, user } = Route.useRouteContext()
  const router = useRouter()

  const isAdmin = currentMember.role === 'workspace_admin'
  const [search, setSearch] = useState('')
  const [deptFilter, setDeptFilter] = useState<string | null>(null)
  const [teamFilter, setTeamFilter] = useState<string | null>(null)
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
    currentMember.role === 'team_lead' ||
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
    if (deptFilter && m.departmentId !== deptFilter) return false
    if (teamFilter && !m.teams.some((t) => t.teamId === teamFilter)) return false
    if (
      search &&
      !m.userName?.toLowerCase().includes(search.toLowerCase()) &&
      !m.userEmail?.toLowerCase().includes(search.toLowerCase())
    )
      return false
    return true
  })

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
          title="Members"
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
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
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
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Role
                </label>
                <select aria-label="Invite role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Role
                  </label>
                  <select aria-label="Role"
                    value={provisionRole}
                    onChange={(e) => setProvisionRole(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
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
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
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

        {/* Search */}
        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/50" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members…"
            className="pl-9"
          />
        </div>

        {/* Department filter */}
        {departments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            <span className="flex items-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 mr-1">
              Dept
            </span>
            <button
              type="button"
              onClick={() => setDeptFilter(null)}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                !deptFilter
                  ? 'bg-foreground text-background'
                  : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              All
            </button>
            {departments.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() =>
                  setDeptFilter(deptFilter === d.id ? null : d.id)
                }
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                  deptFilter === d.id
                    ? 'bg-foreground text-background'
                    : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {d.name}{' '}
                <span className="opacity-60">{d.memberCount}</span>
              </button>
            ))}
          </div>
        )}

        {/* Team filter */}
        {teams.length > 0 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            <span className="flex items-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 mr-1">
              Team
            </span>
            <button
              type="button"
              onClick={() => setTeamFilter(null)}
              className={cn(
                'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                !teamFilter
                  ? 'bg-foreground text-background'
                  : 'bg-muted text-muted-foreground hover:text-foreground',
              )}
            >
              All
            </button>
            {teams.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setTeamFilter(teamFilter === t.id ? null : t.id)
                }
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                  teamFilter === t.id
                    ? 'bg-foreground text-background'
                    : 'bg-muted text-muted-foreground hover:text-foreground',
                )}
              >
                {t.name}{' '}
                <span className="opacity-60">{t.memberCount}</span>
              </button>
            ))}
          </div>
        )}

        {/* Members table */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search || deptFilter || teamFilter ? 'No members match your filters' : 'No members yet'}
            description={search || deptFilter || teamFilter ? 'Try a different search term or filter.' : undefined}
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
                  <th className="hidden px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground md:table-cell">
                    Department
                  </th>
                  <th className="hidden px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground lg:table-cell">
                    Teams
                  </th>
                  <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Role
                  </th>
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
                                <span className="ml-1 text-xs text-muted-foreground">
                                  (you)
                                </span>
                              )}
                              {isOwner && (
                                <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700">
                                  Owner
                                </span>
                              )}
                              {m.status === 'pending_claim' && (
                                <span className="ml-1.5 rounded bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">
                                  Pending setup
                                </span>
                              )}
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
                                  'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                  t.role === 'lead'
                                    ? 'bg-brand/10 text-brand'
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
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-[11px] font-medium capitalize',
                            m.role === 'workspace_admin'
                              ? 'bg-blue-100 text-blue-700'
                              : m.role === 'manager'
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {(m.role ?? 'member').replace('_', ' ')}
                        </span>
                      </td>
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
            <h2 className="mb-3 text-sm font-semibold text-foreground">
              Pending Invitations
              <Badge variant="count" shape="pill" className="ml-2">
                {invitations.length}
              </Badge>
            </h2>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <table className="w-full text-left text-sm">
                <tbody className="divide-y divide-border">
                  {invitations.map((inv) => (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                            <Mail className="size-3.5" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-medium text-foreground">
                              {inv.email}
                            </p>
                            <p className="text-xs text-muted-foreground">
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

      {/* Edit member dialog */}
      {editingMemberId && (
        <MemberEditDialog
          slug={workspace.slug}
          memberId={editingMemberId}
          members={members}
          departments={departments}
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

// ── Member Edit Dialog ──────────────────────────────────────────────────

type DepartmentOption = { id: string; name: string; memberCount: number }
type MemberTeamInfo = { teamId: string; teamName: string; role: string | null }

function MemberEditDialog({
  slug,
  memberId,
  members,
  departments,
  onClose,
  onSaved,
}: {
  slug: string
  memberId: string
  members: Member[]
  departments: DepartmentOption[]
  onClose: () => void
  onSaved: () => void
}) {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [jobTitle, setJobTitle] = useState('')
  const [departmentId, setDepartmentId] = useState<string | null>(null)
  const [managerMemberId, setManagerMemberId] = useState<string | null>(null)
  const [dateOfBirth, setDateOfBirth] = useState('')
  const [employmentStartDate, setEmploymentStartDate] = useState('')
  const [memberTeams, setMemberTeams] = useState<MemberTeamInfo[]>([])

  useEffect(() => {
    getMemberAdminProfile({ data: { slug, memberId } })
      .then((profile) => {
        setJobTitle(profile.jobTitle ?? '')
        setDepartmentId(profile.departmentId ?? null)
        setManagerMemberId(profile.managerMemberId ?? null)
        setDateOfBirth(profile.dateOfBirth ?? '')
        setEmploymentStartDate(profile.employmentStartDate ?? '')
        setMemberTeams(profile.teams ?? [])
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
          managerMemberId: managerMemberId || null,
          dateOfBirth: dateOfBirth || null,
          employmentStartDate: employmentStartDate || null,
        },
      })
      onSaved()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSaving(false)
    }
  }

  const member = members.find((m) => m.id === memberId)
  const managerOptions = members.filter((m) => m.id !== memberId)

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle>Edit Member</DialogTitle>
          <DialogDescription>
            {member?.userName ?? 'Member'} · {member?.userEmail}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading…
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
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
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Department
              </label>
              <select aria-label="Filter by department"
                value={departmentId ?? ''}
                onChange={(e) => setDepartmentId(e.target.value || null)}
                className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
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
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Manager
              </label>
              <select aria-label="Manager"
                value={managerMemberId ?? ''}
                onChange={(e) =>
                  setManagerMemberId(e.target.value || null)
                }
                className="h-9 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
              >
                <option value="">No manager</option>
                {managerOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.userName ?? m.userEmail}
                  </option>
                ))}
              </select>
            </div>

            {memberTeams.length > 0 && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                  Teams
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {memberTeams.map((t) => (
                    <span
                      key={t.teamId}
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-medium',
                        t.role === 'lead'
                          ? 'bg-brand/10 text-brand'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      {t.teamName}
                      {t.role === 'lead' && ' ★'}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Date of Birth
                </label>
                <Input
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  Start Date
                </label>
                <Input
                  type="date"
                  value={employmentStartDate}
                  onChange={(e) => setEmploymentStartDate(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={onClose}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                variant="brand"
                onClick={handleSave}
                disabled={saving}
                className="flex-1"
              >
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
