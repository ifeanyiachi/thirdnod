import { useState } from 'react'
import { Settings, RotateCcw } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

type EngagementWeights = {
  nodsSent: number
  reactionsComments: number
  pointsActivity: number
  streakHealth: number
  milestoneNomination: number
  badgeProgression: number
  recency: number
}

const WEIGHT_LABELS: Record<keyof EngagementWeights, string> = {
  nodsSent: 'Nods Sent',
  reactionsComments: 'Reactions & Comments',
  pointsActivity: 'Points Activity',
  streakHealth: 'Streak Health',
  milestoneNomination: 'Milestones & Nominations',
  badgeProgression: 'Badge Progression',
  recency: 'Recency Bonus',
}

export function ScoreCalibrationPanel({
  weights,
  isCustom,
  isAdmin,
  onSave,
  onReset,
}: {
  weights: EngagementWeights
  isCustom: boolean
  isAdmin: boolean
  onSave: (weights: EngagementWeights) => Promise<void>
  onReset: () => Promise<void>
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(weights)
  const [saving, setSaving] = useState(false)

  const totalWeight = Object.values(draft).reduce((a, b) => a + b, 0)
  const isBalanced = Math.abs(totalWeight - 1) < 0.01

  async function handleSave() {
    setSaving(true)
    try {
      await onSave(draft)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  async function handleReset() {
    setSaving(true)
    try {
      await onReset()
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  if (!editing) {
    return (
      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-body font-semibold text-foreground">
            <Settings className="size-4 text-muted-foreground" />
            Score Calibration
          </h3>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setDraft(weights)
                setEditing(true)
              }}
              className="rounded-md px-2.5 py-1 text-micro font-medium text-brand-strong transition-colors hover:bg-brand/10"
            >
              {isCustom ? 'Edit Weights' : 'Customize'}
            </button>
          )}
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {(Object.keys(WEIGHT_LABELS) as (keyof EngagementWeights)[]).map((key) => (
            <div key={key} className="flex items-center justify-between rounded bg-muted/40 px-3 py-1.5">
              <span className="text-micro text-muted-foreground">{WEIGHT_LABELS[key]}</span>
              <span className="text-micro font-medium tabular-nums text-foreground">
                {Math.round(weights[key] * 100)}%
              </span>
            </div>
          ))}
        </div>
        {isCustom && (
          <p className="mt-2 text-micro text-muted-foreground">
            Using custom weights. Scores will update on next weekly snapshot.
          </p>
        )}
      </Card>
    )
  }

  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-body font-semibold text-foreground">
          <Settings className="size-4 text-muted-foreground" />
          Calibrate Engagement Weights
        </h3>
        <div className="flex items-center gap-2">
          {isCustom && (
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-micro font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <RotateCcw className="size-3" />
              Reset
            </button>
          )}
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-md px-2 py-1 text-micro font-medium text-muted-foreground transition-colors hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !isBalanced}
            className="rounded-md bg-brand px-3 py-1 text-micro font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>

      <p className="mt-2 text-micro text-muted-foreground">
        Adjust how each signal contributes to the engagement score. Weights must total 100%.
      </p>

      <div className="mt-4 space-y-3">
        {(Object.keys(WEIGHT_LABELS) as (keyof EngagementWeights)[]).map((key) => {
          const pct = Math.round(draft[key] * 100)
          return (
            <div key={key} className="flex items-center gap-3">
              <span className="w-40 shrink-0 text-caption text-foreground">{WEIGHT_LABELS[key]}</span>
              <input
                type="range"
                min={0}
                max={50}
                value={pct}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, [key]: Number(e.target.value) / 100 }))
                }
                className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-muted accent-brand"
              />
              <span className="w-10 text-right text-caption font-medium tabular-nums text-foreground">
                {pct}%
              </span>
            </div>
          )
        })}
      </div>

      <div className="mt-3 flex items-center justify-between rounded bg-muted/40 px-3 py-2">
        <span className="text-micro text-muted-foreground">Total</span>
        <span
          className={cn(
            'text-caption font-semibold tabular-nums',
            isBalanced ? 'text-success-strong' : 'text-destructive-strong',
          )}
        >
          {Math.round(totalWeight * 100)}%
        </span>
      </div>
      {!isBalanced && (
        <p className="mt-1 text-micro text-destructive-strong">
          Weights must total 100%. Currently {Math.round(totalWeight * 100)}%.
        </p>
      )}
    </Card>
  )
}
