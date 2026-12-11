import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { deleteWorkspace } from '@/lib/workspace.functions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { inputClass } from './types'

export function DangerZoneSection({
  slug,
  onDeleted,
}: {
  slug: string
  onDeleted: () => void
}) {
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deleting, setDeleting] = useState(false)

  async function handleDelete() {
    if (deleteConfirm !== 'DELETE') return
    setDeleting(true)
    try {
      await deleteWorkspace({
        data: { slug, confirmation: 'DELETE' },
      })
      onDeleted()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to delete workspace')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
      <h2 className="text-body font-semibold text-destructive">
        Danger Zone
      </h2>
      <p className="mt-1 text-caption text-muted-foreground">
        Deleting this workspace will permanently remove all members and
        invitations. This action cannot be undone.
      </p>

      {!showDeleteDialog ? (
        <Button
          variant="outline"
          size="sm"
          className="mt-4 border-destructive/30 text-destructive hover:bg-destructive/10"
          onClick={() => setShowDeleteDialog(true)}
        >
          <Trash2 className="mr-1.5 size-3.5" />
          Delete Workspace
        </Button>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-caption font-medium text-foreground">
            Type <span className="font-mono font-bold">DELETE</span> to
            confirm:
          </p>
          <input
            type="text"
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            className={cn(inputClass, 'w-48')}
            placeholder="DELETE"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteConfirm !== 'DELETE' || deleting}
            >
              {deleting ? 'Deleting...' : 'Confirm Delete'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setShowDeleteDialog(false)
                setDeleteConfirm('')
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
