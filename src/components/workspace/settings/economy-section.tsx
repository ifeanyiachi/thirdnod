import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { setPointsPolicy } from '@/lib/workspace-points.functions'
import { Button } from '@/components/ui/button'
import { inputClass, type WorkspaceCtx } from './types'

export function EconomySection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [recMode, setRecMode] = useState(workspace.recognitionMode ?? 'points')
  const [pointVal, setPointVal] = useState(workspace.pointValue ?? '')
  const [allowance, setAllowance] = useState(String(workspace.monthlyPointsAllowance ?? 0))
  const [voteMode, setVoteMode] = useState(workspace.voteCostMode ?? 'allowance')
  const [maxVotes, setMaxVotes] = useState(String(workspace.maxVotesPerRecognition ?? ''))
  const [expireMonths, setExpireMonths] = useState(String(workspace.pointsExpireMonths ?? ''))
  const [peerPtsReq, setPeerPtsReq] = useState(workspace.peerRecognitionPointsRequirement ?? 'optional')

  async function handleSave() {
    setSaving(true)
    try {
      await setPointsPolicy({
        data: {
          slug: workspace.slug,
          recognitionMode: recMode as 'cash' | 'points' | 'hybrid',
          pointValue: pointVal ? Number(pointVal) : undefined,
          monthlyPointsAllowance: allowance ? Number(allowance) : undefined,
          voteCostMode: voteMode as 'allowance' | 'free_capped' | 'free',
          maxVotesPerRecognition: maxVotes ? Number(maxVotes) : null,
          pointsExpireMonths: expireMonths ? Number(expireMonths) : null,
          peerRecognitionPointsRequirement: peerPtsReq as 'required' | 'optional' | 'disabled',
        },
      })
      router.invalidate()
    } finally {
      setSaving(false)
    }
  }

  const selectClass =
    'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-border'

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-body font-semibold text-foreground">Points Economy</h2>
        <p className="mt-0.5 text-caption text-muted-foreground">
          Configure how points are earned, given, and voted on.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-caption font-medium text-foreground">
            Recognition Mode
          </label>
          <select aria-label="Recognition mode"
            value={recMode}
            onChange={(e) => setRecMode(e.target.value)}
            className={selectClass}
          >
            <option value="points">Points</option>
            <option value="cash">Cash</option>
            <option value="hybrid">Hybrid</option>
          </select>
        </div>

        {recMode !== 'cash' && (
          <>
            <div>
              <label className="mb-1.5 block text-caption font-medium text-foreground">
                Point Value (cash equivalent)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={pointVal}
                onChange={(e) => setPointVal(e.target.value)}
                placeholder="e.g. 0.50"
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-caption font-medium text-foreground">
                Monthly Points Allowance
              </label>
              <input
                type="number"
                min="0"
                value={allowance}
                onChange={(e) => setAllowance(e.target.value)}
                placeholder="e.g. 50"
                className={inputClass}
              />
              <p className="mt-1 text-micro text-muted-foreground">
                Points each member can give per month. Resets monthly.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-caption font-medium text-foreground">
                Vote Cost Model
              </label>
              <select aria-label="Vote mode"
                value={voteMode}
                onChange={(e) => setVoteMode(e.target.value)}
                className={selectClass}
              >
                <option value="allowance">Allowance (costs 1 pt)</option>
                <option value="free_capped">Free but capped</option>
                <option value="free">Free &amp; unlimited</option>
              </select>
            </div>

            {voteMode === 'free_capped' && (
              <div>
                <label className="mb-1.5 block text-caption font-medium text-foreground">
                  Max Votes Per Recognition
                </label>
                <input
                  type="number"
                  min="1"
                  value={maxVotes}
                  onChange={(e) => setMaxVotes(e.target.value)}
                  placeholder="e.g. 10"
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-caption font-medium text-foreground">
                Peer Recognition Points
              </label>
              <select aria-label="Peer points requirement"
                value={peerPtsReq}
                onChange={(e) => setPeerPtsReq(e.target.value)}
                className={selectClass}
              >
                <option value="required">Required (must attach points)</option>
                <option value="optional">Optional (can attach points)</option>
                <option value="disabled">Disabled (no points on posts)</option>
              </select>
              <p className="mt-1 text-micro text-muted-foreground">
                Controls whether members must, may, or cannot attach points to peer recognition posts.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-caption font-medium text-foreground">
                Points Expiry (months)
              </label>
              <input
                type="number"
                min="1"
                value={expireMonths}
                onChange={(e) => setExpireMonths(e.target.value)}
                placeholder="Never (leave empty)"
                className={inputClass}
              />
              <p className="mt-1 text-micro text-muted-foreground">
                Months until redeemable points expire. Leave empty for no expiry.
              </p>
            </div>
          </>
        )}
      </div>

      <Button
        size="sm"
        onClick={handleSave}
        disabled={saving}
      >
        {saving ? 'Saving...' : 'Save Economy Settings'}
      </Button>
    </div>
  )
}
