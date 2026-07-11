import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Eye } from 'lucide-react'
import { updateWorkspace } from '@/lib/workspace.functions'
import { Switch } from '@/components/ui/switch'
import type { WorkspaceCtx } from './types'

export function FeaturesSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [savingWall, setSavingWall] = useState(false)
  const [savingLb, setSavingLb] = useState(false)

  const wallEnabled = workspace.allowPublicWall !== false
  const lbEnabled = workspace.showLeaderboard !== false

  async function toggleWall() {
    setSavingWall(true)
    try {
      await updateWorkspace({
        data: { slug: workspace.slug, allowPublicWall: !wallEnabled },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingWall(false)
    }
  }

  async function toggleLeaderboard() {
    setSavingLb(true)
    try {
      await updateWorkspace({
        data: { slug: workspace.slug, showLeaderboard: !lbEnabled },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingLb(false)
    }
  }

  return (
    <div className="mt-10 rounded-xl border border-border bg-card p-6">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Eye className="size-4" />
        Features
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Control which features are visible to workspace members.
      </p>

      <div className="mt-5 space-y-4">
        {/* Recognition Wall toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">Recognition Wall</p>
            <p className="text-xs text-muted-foreground">
              Show the wall where published nods are displayed
            </p>
          </div>
          <Switch
            checked={wallEnabled}
            onCheckedChange={() => toggleWall()}
            disabled={savingWall}
          />
        </div>

        {/* Leaderboard toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-foreground">Leaderboard</p>
            <p className="text-xs text-muted-foreground">
              Show member rankings by nods sent and received
            </p>
          </div>
          <Switch
            checked={lbEnabled}
            onCheckedChange={() => toggleLeaderboard()}
            disabled={savingLb}
          />
        </div>
      </div>
    </div>
  )
}
