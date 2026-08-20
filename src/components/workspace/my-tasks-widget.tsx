import { useState, useEffect } from 'react'
import { Link } from '@tanstack/react-router'
import { ClipboardList, AlertCircle } from 'lucide-react'
import { getMyTasks } from '@/lib/workspace-projects.functions'
import { formatShortDate } from '@/lib/utils'

type TaskItem = Awaited<ReturnType<typeof getMyTasks>>[number]

const PRIORITY_DOTS: Record<string, string> = {
  low: 'bg-gray-400',
  medium: 'bg-blue-500',
  high: 'bg-amber-500',
  urgent: 'bg-red-500',
}

export function MyTasksWidget({ slug }: { slug: string }) {
  const [tasks, setTasks] = useState<TaskItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    getMyTasks({ data: { slug } })
      .then((data) => setTasks(data))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [slug])

  if (!loading && tasks.length === 0) return null

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ClipboardList className="size-4 text-brand" />
          <h3 className="text-xs font-semibold text-foreground">My Tasks</h3>
        </div>
        <Link
          to="/workspace/$slug/projects"
          params={{ slug }}
          className="text-[10px] font-medium text-brand hover:underline"
        >
          View all
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-8 animate-pulse rounded bg-muted" />
          ))}
        </div>
      ) : (
        <div className="space-y-1.5">
          {tasks.map((t) => (
            <Link
              key={t.id}
              to="/workspace/$slug/projects/$projectId"
              params={{ slug, projectId: t.projectId }}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-muted"
            >
              <span className={`size-1.5 shrink-0 rounded-full ${PRIORITY_DOTS[t.priority]}`} />
              <span className={`flex-1 truncate ${t.isOverdue ? 'font-medium text-red-600' : 'text-foreground'}`}>
                {t.title}
              </span>
              {t.isOverdue && <AlertCircle className="size-3 shrink-0 text-red-500" />}
              {t.dueDate && (
                <span className={`shrink-0 text-[10px] ${t.isOverdue ? 'text-red-500' : 'text-muted-foreground'}`}>
                  {formatShortDate(t.dueDate)}
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
