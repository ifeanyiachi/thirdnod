import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { useRouter } from '@tanstack/react-router'
import { Loader2 } from 'lucide-react'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { FeedComposer } from '@/components/workspace/feed/feed-composer'

type OpenOpts = { recipientUserId?: string }

type ModalData = {
  members: Awaited<ReturnType<typeof getWorkspaceMembers>>
  values: Awaited<ReturnType<typeof listValues>>
  points: Awaited<ReturnType<typeof getMyPoints>>
}

const SendNodContext = createContext<(opts?: OpenOpts) => void>(() => {})

export function useSendNod() {
  return useContext(SendNodContext)
}

export function SendNodProvider({
  slug,
  currentUser,
  children,
}: {
  slug: string
  currentUser: { id: string; name?: string | null; image?: string | null }
  children: React.ReactNode
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [presetRecipientId, setPresetRecipientId] = useState<string | undefined>()
  const [data, setData] = useState<ModalData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openModal = useCallback((opts?: OpenOpts) => {
    setPresetRecipientId(opts?.recipientUserId)
    setOpen(true)
  }, [])

  // Fetch fresh data each time the modal opens (points allowance may change).
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([
      getWorkspaceMembers({ data: { slug } }),
      listValues({ data: { slug, activeOnly: true } }),
      getMyPoints({ data: { slug } }),
    ])
      .then(([members, values, points]) => {
        if (!cancelled) setData({ members, values, points })
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, slug])

  const handlePosted = () => {
    setOpen(false)
    router.invalidate()
  }

  return (
    <SendNodContext.Provider value={openModal}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg bg-transparent p-0 shadow-none">
          {loading || !data ? (
            <div className="flex items-center justify-center rounded-xl border border-border bg-white py-16 shadow-sm">
              {error ? (
                <p className="text-body text-destructive">{error}</p>
              ) : (
                <Loader2 className="size-6 animate-spin text-muted-foreground" />
              )}
            </div>
          ) : (
            <FeedComposer
              slug={slug}
              members={data.members}
              values={data.values}
              points={data.points}
              currentUser={currentUser}
              forceExpanded
              initialRecipientId={presetRecipientId}
              onClose={() => setOpen(false)}
              onPostCreated={handlePosted}
            />
          )}
        </DialogContent>
      </Dialog>
    </SendNodContext.Provider>
  )
}
