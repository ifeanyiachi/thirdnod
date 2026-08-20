import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import {
  FolderKanban,
  Plus,
  Calendar,
  Users,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import {
  listProjects,
  createProject,
} from '@/lib/workspace-projects.functions'
import { listDepartments, listTeamsForFilter } from '@/lib/workspace-directory.functions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Card } from '@/components/ui/card'
import { PageHeader } from '@/components/workspace/page-header'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn, formatShortDate } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/projects',
)({
  loader: async ({ params }) => {
    const slug = params.slug
    const [projects, deptList, teamList] = await Promise.all([
      listProjects({ data: { slug } }),
      listDepartments({ data: { slug } }),
      listTeamsForFilter({ data: { slug } }),
    ])
    return { projects, deptList, teamList }
  },
  component: ProjectsPage,
})

const STATUS_LABELS: Record<string, string> = {
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
  archived: 'Archived',
}

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-700',
  on_hold: 'bg-amber-100 text-amber-700',
  completed: 'bg-blue-100 text-blue-700',
  archived: 'bg-gray-100 text-gray-500',
}

const PRIORITY_DOTS: Record<string, string> = {
  low: 'bg-gray-400',
  medium: 'bg-blue-500',
  high: 'bg-amber-500',
  urgent: 'bg-red-500',
}

function ProjectsPage() {
  const { projects: initialProjects, deptList, teamList } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { member, isOwner } = Route.useRouteContext()
  const [projects, setProjects] = useState(initialProjects)
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newPriority, setNewPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium')
  const [newDueDate, setNewDueDate] = useState('')
  const [newDeptId, setNewDeptId] = useState('')
  const [newTeamId, setNewTeamId] = useState('')

  const { isManager } = usePermissions(member.role, isOwner)

  const filtered = statusFilter
    ? projects.filter((p) => p.status === statusFilter)
    : projects

  async function handleCreate() {
    if (!newName.trim()) return
    setCreating(true)
    try {
      await createProject({
        data: {
          slug,
          name: newName.trim(),
          description: newDesc.trim() || undefined,
          priority: newPriority,
          dueDate: newDueDate || undefined,
          departmentId: newDeptId || undefined,
          teamId: newTeamId || undefined,
        },
      })
      const updated = await listProjects({ data: { slug } })
      setProjects(updated)
      setShowCreate(false)
      setNewName('')
      setNewDesc('')
      setNewPriority('medium')
      setNewDueDate('')
      setNewDeptId('')
      setNewTeamId('')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <PageHeader
        title="Projects"
        subtitle="Track projects and tasks across your workspace"
      />

      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
          <option value="archived">Archived</option>
        </select>

        <div className="flex-1" />

        {isManager && (
          <Button size="sm" onClick={() => setShowCreate(true)}>
            <Plus className="mr-1.5 size-4" />
            New Project
          </Button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description={isManager ? 'Create your first project to start tracking work.' : 'You haven\'t been added to any projects yet.'}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <ProjectCard key={p.id} project={p} slug={slug} />
          ))}
        </div>
      )}

      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Project</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">Name</label>
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Project name"
                maxLength={255}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">Description</label>
              <Textarea
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Optional description"
                className="bg-background"
                rows={3}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Priority</label>
                <select aria-label="Priority"
                  value={newPriority}
                  onChange={(e) => setNewPriority(e.target.value as typeof newPriority)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">Due Date</label>
                <Input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {deptList.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">Department</label>
                  <select aria-label="Department"
                    value={newDeptId}
                    onChange={(e) => setNewDeptId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
                  >
                    <option value="">None</option>
                    {deptList.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}
              {teamList.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-foreground">Team</label>
                  <select aria-label="Team"
                    value={newTeamId}
                    onChange={(e) => setNewTeamId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
                  >
                    <option value="">None</option>
                    {teamList.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={creating || !newName.trim()}>
              {creating && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

type Project = Awaited<ReturnType<typeof listProjects>>[number]

function ProjectCard({ project: p, slug }: { project: Project; slug: string }) {
  const progress = p.totalTasks > 0 ? Math.round((p.doneTasks / p.totalTasks) * 100) : 0
  const isOverdue = p.dueDate && new Date(p.dueDate) < new Date() && p.status === 'active'

  return (
    <Link
      to="/workspace/$slug/projects/$projectId"
      params={{ slug, projectId: p.id }}
      className="block"
    >
      <Card className="p-4 transition-shadow hover:shadow-md">
        <div className="mb-2 flex items-start justify-between">
          <h3 className="line-clamp-1 text-sm font-semibold text-foreground">{p.name}</h3>
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium', STATUS_COLORS[p.status])}>
            {STATUS_LABELS[p.status]}
          </span>
        </div>

        {p.description && (
          <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">{p.description}</p>
        )}

        <div className="mb-3">
          <div className="mb-1 flex items-center justify-between text-[10px] text-muted-foreground">
            <span>{p.doneTasks}/{p.totalTasks} tasks</span>
            <span>{progress}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Avatar src={p.ownerImage} name={p.ownerName} size="xs" />
            <span className="truncate">{p.ownerName}</span>
          </div>

          <div className="flex items-center gap-3">
            <span className={cn('size-2 rounded-full', PRIORITY_DOTS[p.priority])} title={p.priority} />

            {p.memberCount > 0 && (
              <span className="flex items-center gap-0.5">
                <Users className="size-3" />
                {p.memberCount}
              </span>
            )}

            {p.dueDate && (
              <span className={cn('flex items-center gap-0.5', isOverdue && 'text-red-500 font-medium')}>
                {isOverdue && <AlertCircle className="size-3" />}
                <Calendar className="size-3" />
                {formatShortDate(p.dueDate)}
              </span>
            )}
          </div>
        </div>
      </Card>
    </Link>
  )
}
