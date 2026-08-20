import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Bell,
  Heart,
  SmilePlus,
  MessageSquare,
  Coins,
  TrendingUp,
  Star,
  Cake,
  BarChart3,
  UserCheck,
  Trophy,
  ClipboardCheck,
  ClipboardList,
  PenLine,
  Clock,
  Gift,
} from 'lucide-react'
import {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  getUnreadCount,
} from '@/lib/notification.functions'
import { cn } from '@/lib/utils'

type Notification = {
  id: string
  type: string
  title: string
  body: string | null
  data: Record<string, unknown> | null
  isRead: boolean
  createdAt: string
}

const ICON_MAP: Record<string, typeof Bell> = {
  recognition_received: Heart,
  reaction: SmilePlus,
  response: MessageSquare,
  points_received: Coins,
  points_voted: TrendingUp,
  highlight_received: Star,
  highlight_pending: Star,
  highlight_approved: Star,
  highlight_rejected: Star,
  highlight_published: Star,
  milestone_pile_on_reminder: Cake,
  milestone_upcoming: Cake,
  milestone_manager_nudge: Cake,
  milestone_team_nudge: Cake,
  team_engagement_weekly: BarChart3,
  recognition_gap_nudge: UserCheck,
  team_milestone: Trophy,
  manager_effectiveness_monthly: BarChart3,
  project_task_overdue: ClipboardCheck,
  project_task_assigned: ClipboardList,
  card_signing_invite: PenLine,
  card_signing_reminder: Clock,
  card_delivered: Gift,
  card_new_signature: PenLine,
}

function timeAgo(dateStr: string): string {
  const seconds = Math.floor(
    (Date.now() - new Date(dateStr).getTime()) / 1000,
  )
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  return `${days}d`
}

export function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [loading, setLoading] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  const fetchUnreadCount = useCallback(async () => {
    try {
      const result = await getUnreadCount()
      setUnreadCount(result.count)
    } catch {
      // silent
    }
  }, [])

  useEffect(() => {
    fetchUnreadCount()
    const interval = setInterval(fetchUnreadCount, 60_000)
    return () => clearInterval(interval)
  }, [fetchUnreadCount])

  useEffect(() => {
    if (!open) return
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [open])

  async function handleOpen() {
    setOpen((prev) => !prev)
    if (!open) {
      setLoading(true)
      try {
        const result = await getNotifications({ data: { limit: 20 } })
        setNotifications(result.items as Notification[])
        setUnreadCount(result.unreadCount)
      } catch {
        // silent
      } finally {
        setLoading(false)
      }
    }
  }

  async function handleMarkAllRead() {
    try {
      await markAllNotificationsRead()
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
      setUnreadCount(0)
    } catch {
      // silent
    }
  }

  async function handleNotificationClick(notif: Notification) {
    if (!notif.isRead) {
      try {
        await markNotificationRead({ data: { notificationId: notif.id } })
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, isRead: true } : n)),
        )
        setUnreadCount((prev) => Math.max(0, prev - 1))
      } catch {
        // silent
      }
    }

    const data = notif.data as Record<string, unknown> | null
    if (data?.projectId && data?.workspaceSlug) {
      setOpen(false)
      navigate({
        to: '/workspace/$slug/projects/$projectId',
        params: {
          slug: data.workspaceSlug as string,
          projectId: data.projectId as string,
        },
      })
    } else if (data?.nodId && data?.workspaceSlug) {
      setOpen(false)
      navigate({
        to: '/workspace/$slug/nods/$nodId',
        params: {
          slug: data.workspaceSlug as string,
          nodId: data.nodId as string,
        },
      })
    } else if (data?.navigateTo === 'my-team' && data?.workspaceSlug) {
      setOpen(false)
      navigate({
        to: '/workspace/$slug/team',
        params: { slug: data.workspaceSlug as string },
      })
    } else if (data?.navigateTo === 'insights' && data?.workspaceSlug) {
      setOpen(false)
      navigate({
        to: '/workspace/$slug/insights',
        params: { slug: data.workspaceSlug as string },
      })
    } else if (data?.workspaceSlug) {
      setOpen(false)
      navigate({
        to: '/workspace/$slug/feed',
        params: { slug: data.workspaceSlug as string },
      })
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        onClick={handleOpen}
        className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="size-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold leading-none text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-border bg-white shadow-lg">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">
              Notifications
            </h3>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="text-xs font-medium text-brand hover:text-brand/80"
              >
                Mark all read
              </button>
            )}
          </div>

          {/* List */}
          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-8">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-foreground" />
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10">
                <Bell className="size-8 text-muted-foreground/40" />
                <p className="text-sm text-muted-foreground">
                  No notifications yet
                </p>
              </div>
            ) : (
              notifications.map((notif) => {
                const Icon = ICON_MAP[notif.type] ?? Bell
                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => handleNotificationClick(notif)}
                    className={cn(
                      'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50',
                      !notif.isRead && 'bg-brand/[0.03]',
                    )}
                  >
                    <div className="relative mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                      <Icon className="size-4 text-muted-foreground" />
                      {!notif.isRead && (
                        <span className="absolute -left-0.5 -top-0.5 size-2.5 rounded-full bg-brand" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground">
                        {notif.title}
                      </p>
                      {notif.body && (
                        <p className="truncate text-xs text-muted-foreground">
                          {notif.body}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-muted-foreground/70">
                        {timeAgo(notif.createdAt)}
                      </p>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
