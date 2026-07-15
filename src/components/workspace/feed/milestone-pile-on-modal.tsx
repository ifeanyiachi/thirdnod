import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { MessageSquarePlus } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { addMilestoneMessage } from '@/lib/workspace-milestones.functions'

type ExistingMessage = {
  id: string
  authorName: string
  authorAvatarUrl: string | null
  messageBody: string
  gifUrl: string | null
}

export function MilestonePileOnModal({
  slug,
  milestoneEventId,
  celebrantName,
  milestoneType,
  existingMessages,
  onClose,
}: {
  slug: string
  milestoneEventId: string
  celebrantName: string
  milestoneType: string
  existingMessages?: ExistingMessage[]
  onClose: () => void
}) {
  const router = useRouter()
  const [messageBody, setMessageBody] = useState('')
  const [gifUrl, setGifUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const label = milestoneType === 'birthday' ? 'birthday' : 'milestone'

  async function handleSubmit() {
    if (!messageBody.trim()) return
    setSaving(true)
    setError(null)
    try {
      await addMilestoneMessage({
        data: {
          slug,
          milestoneEventId,
          messageBody: messageBody.trim(),
          gifUrl: gifUrl.trim() || null,
        },
      })
      router.invalidate()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add message')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageSquarePlus className="size-4" />
            Add your message
          </DialogTitle>
          <DialogDescription>
            Write a {label} message for {celebrantName}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {existingMessages && existingMessages.length > 0 && (
            <div className="max-h-40 space-y-2 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
              <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                Messages so far
              </p>
              {existingMessages.map((msg) => (
                <div key={msg.id} className="flex gap-2">
                  <Avatar src={msg.authorAvatarUrl} name={msg.authorName} size="xs" />
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-foreground">{msg.authorName}</span>
                    <p className="text-xs text-foreground/80">{msg.messageBody}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Your message
            </label>
            <textarea
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder={`Happy ${label}, ${celebrantName}!`}
              rows={3}
              maxLength={5000}
              className="w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              GIF URL (optional)
            </label>
            <input
              type="url"
              value={gifUrl}
              onChange={(e) => setGifUrl(e.target.value)}
              placeholder="https://media.giphy.com/..."
              className="w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50"
            />
          </div>

          {error && (
            <p className="text-xs text-red-600">{error}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="brand"
            onClick={handleSubmit}
            disabled={saving || !messageBody.trim()}
          >
            {saving ? 'Sending…' : 'Add Message'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
