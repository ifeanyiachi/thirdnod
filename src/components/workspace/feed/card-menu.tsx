import { useState, useRef, useEffect } from 'react'
import {
  MoreHorizontal,
  Pin,
  PinOff,
  Trash2,
  Pencil,
  Flag,
  Loader2,
  EyeOff,
  Eye,
} from 'lucide-react'
import {
  pinFeedPost,
  unpinFeedPost,
  deleteFeedPost,
  hideFeedPost,
  unhideFeedPost,
} from '@/lib/workspace-feed.functions'
import { cn } from '@/lib/utils'

const PIN_DURATIONS = [
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '7 days', days: 7 },
  { label: '14 days', days: 14 },
  { label: '30 days', days: 30 },
] as const

export function CardMenu({
  slug,
  postId,
  isPinned,
  isOwner,
  isAdmin,
  isEditable,
  isHidden,
  onEdit,
  onReport,
  onDeleted,
  onPinChanged,
  onHiddenChanged,
}: {
  slug: string
  postId: string
  isPinned: boolean
  isOwner: boolean
  isAdmin: boolean
  isEditable: boolean
  isHidden: boolean
  onEdit: () => void
  onReport: () => void
  onDeleted: () => void
  onPinChanged: (pinnedUntil: string | null) => void
  onHiddenChanged: (hidden: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  const [showPinPicker, setShowPinPicker] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [loading, setLoading] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
        setShowPinPicker(false)
        setShowDeleteConfirm(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  const handlePin = async (days: number) => {
    if (loading) return
    setLoading(true)
    try {
      const result = await pinFeedPost({ data: { slug, postId, durationDays: days } })
      onPinChanged(result.pinnedUntil)
      setOpen(false)
      setShowPinPicker(false)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  const handleUnpin = async () => {
    if (loading) return
    setLoading(true)
    try {
      await unpinFeedPost({ data: { slug, postId } })
      onPinChanged(null)
      setOpen(false)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async () => {
    if (loading) return
    setLoading(true)
    try {
      await deleteFeedPost({ data: { slug, postId } })
      onDeleted()
      setOpen(false)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  const handleHide = async () => {
    if (loading) return
    setLoading(true)
    try {
      await hideFeedPost({ data: { slug, postId } })
      onHiddenChanged(true)
      setOpen(false)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  const handleUnhide = async () => {
    if (loading) return
    setLoading(true)
    try {
      await unhideFeedPost({ data: { slug, postId } })
      onHiddenChanged(false)
      setOpen(false)
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  const canDelete = isOwner || isAdmin
  const hasActions = canDelete || (isOwner && isEditable) || isAdmin

  if (!hasActions && !isOwner) {
    return (
      <button
        type="button"
        onClick={() => {
          onReport()
        }}
        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        <Flag className="size-3.5" />
      </button>
    )
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        <MoreHorizontal className="size-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-border bg-white py-1 shadow-lg">
          {/* Owner actions */}
          {isOwner && isEditable && (
            <MenuItem
              icon={Pencil}
              label="Edit post"
              onClick={() => {
                onEdit()
                setOpen(false)
              }}
            />
          )}

          {/* Admin actions */}
          {isAdmin && !isPinned && (
            <MenuItem
              icon={Pin}
              label="Pin post"
              onClick={() => setShowPinPicker(!showPinPicker)}
            />
          )}
          {isAdmin && isPinned && (
            <MenuItem
              icon={PinOff}
              label="Unpin post"
              onClick={handleUnpin}
              loading={loading}
            />
          )}

          {isAdmin && !isOwner && !isHidden && (
            <MenuItem
              icon={EyeOff}
              label="Hide from feed"
              onClick={handleHide}
              loading={loading}
            />
          )}
          {isAdmin && isHidden && (
            <MenuItem
              icon={Eye}
              label="Unhide post"
              onClick={handleUnhide}
              loading={loading}
            />
          )}

          {/* Pin duration picker */}
          {showPinPicker && (
            <div className="border-t border-border px-2 py-1.5">
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Pin duration
              </p>
              {PIN_DURATIONS.map((d) => (
                <button
                  key={d.days}
                  type="button"
                  onClick={() => handlePin(d.days)}
                  disabled={loading}
                  className="w-full rounded-md px-2 py-1 text-left text-xs text-foreground transition-colors hover:bg-muted/60 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : (
                    d.label
                  )}
                </button>
              ))}
            </div>
          )}

          {/* Report — for non-owners */}
          {!isOwner && (
            <MenuItem
              icon={Flag}
              label="Report post"
              onClick={() => {
                onReport()
                setOpen(false)
              }}
            />
          )}

          {/* Delete */}
          {canDelete && !showDeleteConfirm && (
            <MenuItem
              icon={Trash2}
              label="Delete post"
              destructive
              onClick={() => setShowDeleteConfirm(true)}
            />
          )}

          {showDeleteConfirm && (
            <div className="border-t border-border px-2 py-2">
              <p className="mb-2 text-xs text-muted-foreground">
                Delete this post? Points will be reversed.
              </p>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 rounded-md border border-border px-2 py-1 text-xs text-foreground transition-colors hover:bg-muted/60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={loading}
                  className="flex-1 rounded-md bg-destructive px-2 py-1 text-xs text-white transition-colors hover:bg-destructive/90 disabled:opacity-50"
                >
                  {loading ? (
                    <Loader2 className="mx-auto size-3 animate-spin" />
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  destructive,
  loading: isLoading,
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  onClick: () => void
  destructive?: boolean
  loading?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isLoading}
      className={cn(
        'flex w-full items-center gap-2 px-3 py-1.5 text-xs transition-colors hover:bg-muted/60 disabled:opacity-50',
        destructive
          ? 'text-destructive hover:text-destructive'
          : 'text-foreground',
      )}
    >
      {isLoading ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Icon className="size-3.5" />
      )}
      {label}
    </button>
  )
}
