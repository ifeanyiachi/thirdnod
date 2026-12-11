import { useRouter } from '@tanstack/react-router'
import { useState, useEffect } from 'react'
import { Eye, LayoutDashboard } from 'lucide-react'
import { updateWorkspace } from '@/lib/workspace.functions'
import { getBonusSettings, updateBonusSettings } from '@/lib/workspace-bonus.functions'
import { Switch } from '@/components/ui/switch'
import type { WorkspaceCtx } from './types'

type DashboardConfigKey =
  | 'showNodsSent'
  | 'showNodsReceived'
  | 'showTotalRecognition'
  | 'showMemberCount'
  | 'showUpcomingMilestones'
  | 'showMilestoneLeaderboard'
  | 'showRecentNods'

const DASHBOARD_WIDGETS: {
  key: DashboardConfigKey
  label: string
  description: string
}[] = [
  { key: 'showNodsSent', label: 'Nods Sent', description: 'Show the count of nods sent by the member' },
  { key: 'showNodsReceived', label: 'Nods Received', description: 'Show the count of nods received by the member' },
  { key: 'showTotalRecognition', label: 'Total Recognition', description: 'Show the total recognition count across the workspace' },
  { key: 'showMemberCount', label: 'Member Count', description: 'Show the total number of workspace members' },
  { key: 'showUpcomingMilestones', label: 'Upcoming Milestones', description: 'Show upcoming birthdays and work anniversaries' },
  { key: 'showMilestoneLeaderboard', label: 'Milestone Leaderboard', description: 'Show top contributors to milestone celebrations' },
  { key: 'showRecentNods', label: 'Recent Nods', description: 'Show a list of the latest recognition nods' },
]

export function FeaturesSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [savingWall, setSavingWall] = useState(false)
  const [savingLb, setSavingLb] = useState(false)
  const [savingBonus, setSavingBonus] = useState(false)
  const [bonusEnabled, setBonusEnabled] = useState(false)
  const [savingCardCreation, setSavingCardCreation] = useState(false)
  const [savingWidget, setSavingWidget] = useState<string | null>(null)

  const wallEnabled = workspace.allowPublicWall !== false
  const lbEnabled = workspace.showLeaderboard !== false
  const cardCreationEnabled = workspace.allowMemberCardCreation === true
  const config = workspace.dashboardConfig ?? {}

  useEffect(() => {
    getBonusSettings({ data: { slug: workspace.slug } })
      .then((s) => setBonusEnabled(s.enabled ?? false))
      .catch(() => {})
  }, [workspace.slug])

  function isWidgetEnabled(key: DashboardConfigKey) {
    return config[key] !== false
  }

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

  async function toggleBonus() {
    setSavingBonus(true)
    try {
      await updateBonusSettings({
        data: { slug: workspace.slug, enabled: !bonusEnabled },
      })
      setBonusEnabled(!bonusEnabled)
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingBonus(false)
    }
  }

  async function toggleCardCreation() {
    setSavingCardCreation(true)
    try {
      await updateWorkspace({
        data: { slug: workspace.slug, allowMemberCardCreation: !cardCreationEnabled },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingCardCreation(false)
    }
  }

  async function toggleWidget(key: DashboardConfigKey) {
    setSavingWidget(key)
    try {
      await updateWorkspace({
        data: {
          slug: workspace.slug,
          dashboardConfig: { ...config, [key]: !isWidgetEnabled(key) },
        },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setSavingWidget(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
          <Eye className="size-4" />
          Features
        </h2>
        <p className="mt-1 text-caption text-muted-foreground">
          Control which features are visible to workspace members.
        </p>

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-body font-medium text-foreground">Recognition Wall</p>
              <p className="text-caption text-muted-foreground">
                Show the wall where published nods are displayed
              </p>
            </div>
            <Switch
              checked={wallEnabled}
              onCheckedChange={() => toggleWall()}
              disabled={savingWall}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-body font-medium text-foreground">Leaderboard</p>
              <p className="text-caption text-muted-foreground">
                Show member rankings by nods sent and received
              </p>
            </div>
            <Switch
              checked={lbEnabled}
              onCheckedChange={() => toggleLeaderboard()}
              disabled={savingLb}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-body font-medium text-foreground">Bonuses</p>
              <p className="text-caption text-muted-foreground">
                Allow managers to give instant point bonuses
              </p>
            </div>
            <Switch
              checked={bonusEnabled}
              onCheckedChange={() => toggleBonus()}
              disabled={savingBonus}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-body font-medium text-foreground">Member Card Creation</p>
              <p className="text-caption text-muted-foreground">
                Allow any member to create cards for colleagues. When off, only admins, managers, and team leads can create cards.
              </p>
            </div>
            <Switch
              checked={cardCreationEnabled}
              onCheckedChange={() => toggleCardCreation()}
              disabled={savingCardCreation}
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-6">
        <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
          <LayoutDashboard className="size-4" />
          Dashboard Widgets
        </h2>
        <p className="mt-1 text-caption text-muted-foreground">
          Choose which stats and widgets are displayed on the member dashboard.
        </p>

        <div className="mt-5 space-y-4">
          {DASHBOARD_WIDGETS.map((widget) => (
            <div key={widget.key} className="flex items-center justify-between">
              <div>
                <p className="text-body font-medium text-foreground">{widget.label}</p>
                <p className="text-caption text-muted-foreground">{widget.description}</p>
              </div>
              <Switch
                checked={isWidgetEnabled(widget.key)}
                onCheckedChange={() => toggleWidget(widget.key)}
                disabled={savingWidget === widget.key}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
