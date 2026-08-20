import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, useCallback } from 'react'
import {
  ArrowLeft,
  Plus,
  Users,
  Calendar,
  MessageSquare,
  Loader2,
  X,
  UserPlus,
  Trash2,
  List,
  LayoutGrid,
  Send,
} from 'lucide-react'
import {
  getProject,
  createTask,
  updateTask,
  deleteTask,
  addProjectMember,
  removeProjectMember,
  addTaskComment,
  getTaskComments,
} from '@/lib/workspace-projects.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Card } from '@/components/ui/card'
import { cn, formatShortDate } from '@/lib/utils'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/projects/$projectId',
)({
  loader: async ({ params }) => {
    const [project, allMembers] = await Promise.all([
      getProject({ data: { slug: params.slug, projectId: params.projectId } }),
      getWorkspaceMembers({ data: { slug: params.slug } }),
    ])
    return { project, allMembers }
  },
  component: ProjectDetailPage,
})

const STATUS_COLUMNS = ['todo', 'in_progress', 'in_review', 'done', 'blocked'] as const
const STATUS_LABELS: Record<string, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  blocked: 'Blocked',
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

type Task = Awaited<ReturnType<typeof getProject>>['tasks'][number]

function ProjectDetailPage() {
  const { project: initialProject, allMembers } = Route.useLoaderData()
  const { slug, projectId } = Route.useParams()

  const [project, setProject] = useState(initialProject)
  const [view, setView] = useState<'kanban' | 'list'>('kanban')
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [showAddTask, setShowAddTask] = useState<string | null>(null)
  const [newTaskTitle, setNewTaskTitle] = useState('')
  const [creating, setCreating] = useState(false)
  const [showMembers, setShowMembers] = useState(false)
  const [addMemberId, setAddMemberId] = useState('')

  const progress = project.totalTasks > 0 ? Math.round((project.doneTasks / project.totalTasks) * 100) : 0

  const refresh = useCallback(async () => {
    const updated = await getProject({ data: { slug, projectId } })
    setProject(updated)
  }, [slug, projectId])

  async function handleCreateTask(status: string) {
    if (!newTaskTitle.trim()) return
    setCreating(true)
    try {
      await createTask({
        data: {
          slug,
          projectId,
          title: newTaskTitle.trim(),
          status: status as 'todo' | 'in_progress' | 'in_review' | 'done' | 'blocked',
        },
      })
      await refresh()
      setNewTaskTitle('')
      setShowAddTask(null)
    } finally {
      setCreating(false)
    }
  }

  async function handleTaskStatusChange(taskId: string, newStatus: string) {
    await updateTask({
      data: {
        slug,
        projectId,
        taskId,
        status: newStatus as 'todo' | 'in_progress' | 'in_review' | 'done' | 'blocked',
      },
    })
    await refresh()
    if (selectedTask?.id === taskId) {
      setSelectedTask((prev) => prev ? { ...prev, status: newStatus as typeof prev.status } : null)
    }
  }

  async function handleDeleteTask(taskId: string) {
    await deleteTask({ data: { slug, projectId, taskId } })
    await refresh()
    if (selectedTask?.id === taskId) setSelectedTask(null)
  }

  async function handleAddMember() {
    if (!addMemberId) return
    await addProjectMember({ data: { slug, projectId, memberId: addMemberId } })
    await refresh()
    setAddMemberId('')
  }

  async function handleRemoveMember(memberId: string) {
    await removeProjectMember({ data: { slug, projectId, memberId } })
    await refresh()
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <Link
          to="/workspace/$slug/projects"
          params={{ slug }}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Projects
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2">
            <h1 className="text-xl font-bold text-foreground">{project.name}</h1>
            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-medium', STATUS_COLORS[project.status])}>
              {project.status.replace('_', ' ')}
            </span>
          </div>
          {project.description && (
            <p className="text-sm text-muted-foreground">{project.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Avatar src={project.ownerImage} name={project.ownerName} size="xs" />
              {project.ownerName}
            </span>
            {project.dueDate && (
              <span className="flex items-center gap-1">
                <Calendar className="size-3.5" />
                Due {new Date(project.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            )}
            <span>{project.totalTasks} tasks · {progress}% complete</span>
          </div>
          <div className="mt-2 h-1.5 max-w-xs overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMembers(true)}
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <Users className="size-3.5" />
            {project.members.length} members
          </button>
          <div className="flex rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setView('kanban')}
              className={cn('rounded-l-lg px-2.5 py-1.5', view === 'kanban' ? 'bg-brand text-white' : 'text-muted-foreground hover:text-foreground')}
            >
              <LayoutGrid className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setView('list')}
              className={cn('rounded-r-lg px-2.5 py-1.5', view === 'list' ? 'bg-brand text-white' : 'text-muted-foreground hover:text-foreground')}
            >
              <List className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Kanban / List */}
      {project.tasks.length === 0 && view === 'kanban' ? (
        <Card className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted">
            <LayoutGrid className="size-6 text-muted-foreground" />
          </div>
          <h3 className="text-sm font-semibold text-foreground">No tasks yet</h3>
          <p className="mt-1 max-w-xs text-xs text-muted-foreground">
            Add your first task by clicking the + button on any column header below, or switch to the kanban view.
          </p>
        </Card>
      ) : view === 'kanban' ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:gap-3 sm:overflow-x-auto sm:pb-4">
          {STATUS_COLUMNS.map((col) => {
            const tasks = project.tasks.filter((t) => t.status === col)
            return (
              <div key={col} className="w-full sm:w-64 sm:shrink-0">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                    {STATUS_LABELS[col]} <span className="text-muted-foreground/60">({tasks.length})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddTask(col)}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
                <div className="space-y-2">
                  {tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onClick={() => setSelectedTask(task)}
                    />
                  ))}
                  {showAddTask === col && (
                    <Card className="p-2">
                      <Input
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Task title"
                        className="mb-2 text-xs"
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCreateTask(col)
                          if (e.key === 'Escape') { setShowAddTask(null); setNewTaskTitle('') }
                        }}
                      />
                      <div className="flex gap-1">
                        <Button size="sm" className="h-7 text-xs" onClick={() => handleCreateTask(col)} disabled={creating}>
                          {creating ? <Loader2 className="size-3 animate-spin" /> : 'Add'}
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => { setShowAddTask(null); setNewTaskTitle('') }}>
                          Cancel
                        </Button>
                      </div>
                    </Card>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="px-4 py-2 font-medium">Title</th>
                <th className="px-4 py-2 font-medium">Status</th>
                <th className="px-4 py-2 font-medium">Priority</th>
                <th className="px-4 py-2 font-medium">Assignee</th>
                <th className="px-4 py-2 font-medium">Due</th>
              </tr>
            </thead>
            <tbody>
              {project.tasks.map((task) => (
                <tr
                  key={task.id}
                  className="cursor-pointer border-b border-border/50 hover:bg-muted/50"
                  onClick={() => setSelectedTask(task)}
                >
                  <td className="px-4 py-2 font-medium text-foreground">{task.title}</td>
                  <td className="px-4 py-2">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                      {STATUS_LABELS[task.status]}
                    </span>
                  </td>
                  <td className="px-4 py-2">
                    <span className={cn('inline-block size-2 rounded-full', PRIORITY_DOTS[task.priority])} />
                    <span className="ml-1.5 capitalize">{task.priority}</span>
                  </td>
                  <td className="px-4 py-2">{task.assigneeName ?? '—'}</td>
                  <td className="px-4 py-2">
                    {task.dueDate
                      ? formatShortDate(task.dueDate)
                      : '—'}
                  </td>
                </tr>
              ))}
              {project.tasks.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    No tasks yet. Click + on a column to add one.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}

      {/* Task Detail Slide-out */}
      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          slug={slug}
          projectId={projectId}
          allMembers={allMembers}
          onStatusChange={handleTaskStatusChange}
          onDelete={handleDeleteTask}
          onClose={() => setSelectedTask(null)}
          onUpdate={refresh}
        />
      )}

      {/* Members Dialog */}
      <Dialog open={showMembers} onOpenChange={setShowMembers}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Project Members</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {project.members.map((m) => (
              <div key={m.id} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Avatar src={m.image} name={m.name} size="sm" />
                  <span className="text-sm text-foreground">{m.name}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium capitalize">{m.role}</span>
                </div>
                {project.canEdit && m.role !== 'owner' && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m.memberId)}
                    className="text-muted-foreground hover:text-red-500"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {project.canEdit && (
            <div className="mt-4 flex items-center gap-2">
              <select aria-label="Add member"
                value={addMemberId}
                onChange={(e) => setAddMemberId(e.target.value)}
                className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
              >
                <option value="">Select member...</option>
                {allMembers
                  .filter((m) => !project.members.some((pm) => pm.memberId === m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>{m.userName}</option>
                  ))}
              </select>
              <Button size="sm" onClick={handleAddMember} disabled={!addMemberId}>
                <UserPlus className="mr-1 size-3.5" />
                Add
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function TaskCard({ task, onClick }: { task: Task; onClick: () => void }) {
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'done'

  return (
    <Card
      className="cursor-pointer p-3 transition-shadow hover:shadow-md"
      onClick={onClick}
    >
      <p className="mb-1.5 text-xs font-medium text-foreground">{task.title}</p>
      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className={cn('size-1.5 rounded-full', PRIORITY_DOTS[task.priority])} />
          {task.assigneeName && (
            <span className="flex items-center gap-1">
              <Avatar src={task.assigneeImage} name={task.assigneeName} size="xs" />
            </span>
          )}
        </div>
        {task.dueDate && (
          <span className={cn(isOverdue && 'text-red-500 font-medium')}>
            {formatShortDate(task.dueDate)}
          </span>
        )}
      </div>
    </Card>
  )
}

type AllMembers = Awaited<ReturnType<typeof getWorkspaceMembers>>

function TaskDetailPanel({
  task,
  slug,
  projectId,
  allMembers,
  onStatusChange,
  onDelete,
  onClose,
  onUpdate,
}: {
  task: Task
  slug: string
  projectId: string
  allMembers: AllMembers
  onStatusChange: (taskId: string, status: string) => Promise<void>
  onDelete: (taskId: string) => Promise<void>
  onClose: () => void
  onUpdate: () => Promise<void>
}) {
  const [comments, setComments] = useState<Awaited<ReturnType<typeof getTaskComments>> | null>(null)
  const [newComment, setNewComment] = useState('')
  const [loadingComments, setLoadingComments] = useState(false)
  const [sendingComment, setSendingComment] = useState(false)

  async function loadComments() {
    setLoadingComments(true)
    const c = await getTaskComments({ data: { slug, projectId, taskId: task.id } })
    setComments(c)
    setLoadingComments(false)
  }

  async function handleSendComment() {
    if (!newComment.trim()) return
    setSendingComment(true)
    await addTaskComment({ data: { slug, projectId, taskId: task.id, content: newComment.trim() } })
    setNewComment('')
    await loadComments()
    setSendingComment(false)
  }

  async function handleAssigneeChange(assigneeId: string) {
    await updateTask({
      data: { slug, projectId, taskId: task.id, assigneeId: assigneeId || null },
    })
    await onUpdate()
  }

  async function handlePriorityChange(priority: string) {
    await updateTask({
      data: {
        slug,
        projectId,
        taskId: task.id,
        priority: priority as 'low' | 'medium' | 'high' | 'urgent',
      },
    })
    await onUpdate()
  }

  async function handleDueDateChange(dueDate: string) {
    await updateTask({
      data: { slug, projectId, taskId: task.id, dueDate: dueDate || null },
    })
    await onUpdate()
  }

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md border-l bg-background shadow-xl">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">Task Details</h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onDelete(task.id)}
              className="text-muted-foreground hover:text-red-500"
            >
              <Trash2 className="size-4" />
            </button>
            <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-foreground">{task.title}</h3>
            {task.description && (
              <p className="mt-1 text-sm text-muted-foreground">{task.description}</p>
            )}
          </div>

          <div className="grid gap-3">
            <div>
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Status</label>
              <select aria-label="Status"
                value={task.status}
                onChange={(e) => onStatusChange(task.id, e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
              >
                {STATUS_COLUMNS.map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Priority</label>
              <select aria-label="Priority"
                value={task.priority}
                onChange={(e) => handlePriorityChange(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Assignee</label>
              <select aria-label="Assignee"
                value={task.assigneeId ?? ''}
                onChange={(e) => handleAssigneeChange(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
              >
                <option value="">Unassigned</option>
                {allMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.userName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wide text-muted-foreground">Due Date</label>
              <Input
                type="date"
                value={task.dueDate ?? ''}
                onChange={(e) => handleDueDateChange(e.target.value)}
              />
            </div>
          </div>

          <div className="border-t pt-4">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <MessageSquare className="size-3.5" />
                Comments
              </h4>
              {comments === null && (
                <button
                  type="button"
                  onClick={loadComments}
                  className="text-xs text-brand hover:underline"
                >
                  {loadingComments ? 'Loading...' : 'Load comments'}
                </button>
              )}
            </div>

            {comments && (
              <div className="space-y-3">
                {comments.length === 0 && (
                  <p className="text-xs text-muted-foreground">No comments yet</p>
                )}
                {comments.map((c) => (
                  <div key={c.id} className="flex gap-2">
                    <Avatar src={c.authorImage} name={c.authorName} size="xs" />
                    <div>
                      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        <span className="font-medium text-foreground">{c.authorName}</span>
                        {c.createdAt && (
                          <span>{formatShortDate(c.createdAt)}</span>
                        )}
                      </div>
                      <p className="text-xs text-foreground">{c.content}</p>
                    </div>
                  </div>
                ))}

                <div className="flex gap-2">
                  <Input
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Add a comment..."
                    className="text-xs"
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSendComment() }}
                  />
                  <Button size="sm" onClick={handleSendComment} disabled={sendingComment || !newComment.trim()}>
                    <Send className="size-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
