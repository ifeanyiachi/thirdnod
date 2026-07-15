import { useState, useRef, useEffect } from 'react'
import {
  Trophy,
  Target,
  Calendar,
  Gift,
  Users,
  ClipboardCheck,
  ChevronRight,
  ChevronLeft,
  X,
  Check,
  ImageIcon,
} from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { createChallenge, updateChallenge } from '@/lib/workspace-challenges.functions'
import { uploadChallengeImage } from '@/lib/upload.functions'
import { getBadgeDefinitions } from '@/lib/workspace-badges.functions'
import { listDepartments } from '@/lib/workspace-directory.functions'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50'

const selectClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50'

type ChallengeType = 'individual' | 'team' | 'habit'
type TrackingMode = 'self_report' | 'admin_verify'

type WizardData = {
  name: string
  description: string
  imageUrl: string
  challengeType: ChallengeType
  goalDescription: string
  goalMetric: string
  goalTarget: number
  trackingMode: TrackingMode
  approvalRequired: boolean
  startDate: string
  endDate: string
  isOngoing: boolean
  pointsReward: number
  participationPoints: number
  teamWinnerBonusPoints: number
  badgeDefinitionId: string
  maxParticipants: string
  departmentFilter: string[]
}

const STEPS = [
  { key: 'basics', label: 'Basics', icon: Trophy },
  { key: 'goal', label: 'Goal', icon: Target },
  { key: 'timing', label: 'Timing', icon: Calendar },
  { key: 'rewards', label: 'Rewards', icon: Gift },
  { key: 'eligibility', label: 'Eligibility', icon: Users },
  { key: 'review', label: 'Review', icon: ClipboardCheck },
] as const

const CHALLENGE_TYPE_OPTIONS: { value: ChallengeType; label: string; description: string }[] = [
  { value: 'individual', label: 'Individual', description: 'Each person works toward the goal independently' },
  { value: 'team', label: 'Team', description: 'Members form teams and compete together' },
  { value: 'habit', label: 'Habit', description: 'Daily habit tracking (max 1 log per day)' },
]

type BadgeDef = { id: string; name: string; emoji: string | null }
type DeptRow = { department: string; count: number }

export function CreateChallengeWizard({
  slug,
  onClose,
  onCreated,
}: {
  slug: string
  onClose: () => void
  onCreated: () => void
}) {
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [badges, setBadges] = useState<BadgeDef[]>([])
  const [departments, setDepartments] = useState<DeptRow[]>([])
  const fileRef = useRef<HTMLInputElement>(null)

  const [data, setData] = useState<WizardData>({
    name: '',
    description: '',
    imageUrl: '',
    challengeType: 'individual',
    goalDescription: '',
    goalMetric: '',
    goalTarget: 1,
    trackingMode: 'self_report',
    approvalRequired: false,
    startDate: '',
    endDate: '',
    isOngoing: false,
    pointsReward: 0,
    participationPoints: 0,
    teamWinnerBonusPoints: 0,
    badgeDefinitionId: '',
    maxParticipants: '',
    departmentFilter: [],
  })

  useEffect(() => {
    getBadgeDefinitions({ data: { slug, includeRetired: false } })
      .then((res) =>
        setBadges(res.map((b: { id: string; name: string; emoji: string | null }) => ({ id: b.id, name: b.name, emoji: b.emoji }))),
      )
      .catch(() => {})

    listDepartments({ data: { slug } })
      .then((res) =>
        setDepartments(
          res
            .filter((d: { department: string; memberCount: number }) => d.department)
            .map((d: { department: string; memberCount: number }) => ({ department: d.department, count: d.memberCount })),
        ),
      )
      .catch(() => {})
  }, [slug])

  const update = <K extends keyof WizardData>(key: K, value: WizardData[K]) => {
    setData((prev) => ({ ...prev, [key]: value }))
  }

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadChallengeImage({ data: formData })
      update('imageUrl', result.publicUrl)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const validateStep = (): string | null => {
    switch (step) {
      case 0:
        if (!data.name.trim()) return 'Challenge name is required'
        return null
      case 1:
        if (data.goalTarget < 1) return 'Goal target must be at least 1'
        return null
      case 2:
        if (!data.startDate) return 'Start date is required'
        if (!data.isOngoing && data.endDate && new Date(data.endDate) <= new Date(data.startDate))
          return 'End date must be after start date'
        return null
      default:
        return null
    }
  }

  const handleNext = () => {
    const error = validateStep()
    if (error) {
      alert(error)
      return
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  const handleBack = () => setStep((s) => Math.max(s - 1, 0))

  const handleSubmit = async (activate: boolean) => {
    setSaving(true)
    try {
      const payload = {
        slug,
        name: data.name.trim(),
        description: data.description.trim() || undefined,
        imageUrl: data.imageUrl || undefined,
        challengeType: data.challengeType,
        startDate: new Date(data.startDate).toISOString(),
        endDate: !data.isOngoing && data.endDate ? new Date(data.endDate).toISOString() : undefined,
        isOngoing: data.isOngoing,
        goalDescription: data.goalDescription.trim() || undefined,
        goalMetric: data.goalMetric.trim() || undefined,
        goalTarget: data.goalTarget,
        trackingMode: data.trackingMode,
        approvalRequired: data.approvalRequired,
        pointsReward: data.pointsReward,
        participationPoints: data.participationPoints,
        teamWinnerBonusPoints: data.challengeType === 'team' ? data.teamWinnerBonusPoints : 0,
        badgeDefinitionId: data.badgeDefinitionId || undefined,
        maxParticipants: data.maxParticipants ? parseInt(data.maxParticipants) : undefined,
        departmentFilter: data.departmentFilter.length > 0 ? data.departmentFilter : undefined,
      }

      const created = await createChallenge({ data: payload })

      if (activate && created) {
        await updateChallenge({
          data: { slug, challengeId: created.id, status: 'active' },
        })
      }

      onCreated()
      onClose()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create challenge')
    } finally {
      setSaving(false)
    }
  }

  const toggleDepartment = (dept: string) => {
    setData((prev) => ({
      ...prev,
      departmentFilter: prev.departmentFilter.includes(dept)
        ? prev.departmentFilter.filter((d) => d !== dept)
        : [...prev.departmentFilter, dept],
    }))
  }

  const selectedBadge = badges.find((b) => b.id === data.badgeDefinitionId)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="flex max-h-[85vh] w-full max-w-2xl flex-col p-0" onClose={onClose}>
        {/* Header with step indicators */}
        <div className="shrink-0 border-b border-border px-6 py-4">
          <h2 className="font-heading text-lg text-foreground">Create Challenge</h2>
          <div className="mt-3 flex items-center gap-1">
            {STEPS.map((s, i) => {
              const Icon = s.icon
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => {
                    if (i < step) setStep(i)
                  }}
                  className={cn(
                    'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                    i === step
                      ? 'bg-brand/10 text-brand'
                      : i < step
                        ? 'text-foreground hover:bg-muted cursor-pointer'
                        : 'text-muted-foreground/50 cursor-default',
                  )}
                >
                  {i < step ? (
                    <Check className="size-3" />
                  ) : (
                    <Icon className="size-3" />
                  )}
                  <span className="hidden sm:inline">{s.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Step 1: Basics */}
          {step === 0 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Challenge Name <span className="text-red-500">*</span>
                </label>
                <input
                  className={inputClass}
                  value={data.name}
                  onChange={(e) => update('name', e.target.value)}
                  placeholder="e.g. 30 Days of Gratitude"
                  maxLength={255}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">Description</label>
                <textarea
                  className={cn(inputClass, 'min-h-[80px] resize-none')}
                  value={data.description}
                  onChange={(e) => update('description', e.target.value)}
                  placeholder="Describe what this challenge is about..."
                  rows={3}
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">Cover Image</label>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={handleImageUpload}
                />
                {data.imageUrl ? (
                  <div className="relative mt-1 w-full overflow-hidden rounded-xl">
                    <img
                      src={data.imageUrl}
                      alt="Challenge cover"
                      className="h-36 w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => update('imageUrl', '')}
                      className="absolute right-2 top-2 rounded-full bg-black/50 p-1 text-white transition-colors hover:bg-black/70"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-8 text-sm text-muted-foreground transition-colors hover:border-brand/40 hover:text-foreground disabled:opacity-50"
                  >
                    {uploading ? (
                      'Uploading...'
                    ) : (
                      <>
                        <ImageIcon className="size-5" />
                        Upload cover image
                      </>
                    )}
                  </button>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">Challenge Type</label>
                <div className="mt-1 grid gap-2 sm:grid-cols-3">
                  {CHALLENGE_TYPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('challengeType', opt.value)}
                      className={cn(
                        'rounded-xl border p-3 text-left transition-all',
                        data.challengeType === opt.value
                          ? 'border-brand bg-brand/5 ring-1 ring-brand/30'
                          : 'border-border hover:border-border/80 hover:bg-muted/30',
                      )}
                    >
                      <span className="text-sm font-medium text-foreground">{opt.label}</span>
                      <p className="mt-0.5 text-xs text-muted-foreground">{opt.description}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Goal */}
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Goal Description</label>
                <textarea
                  className={cn(inputClass, 'min-h-[60px] resize-none')}
                  value={data.goalDescription}
                  onChange={(e) => update('goalDescription', e.target.value)}
                  placeholder="e.g. Give recognition to 10 different colleagues"
                  rows={2}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Metric Label</label>
                  <input
                    className={inputClass}
                    value={data.goalMetric}
                    onChange={(e) => update('goalMetric', e.target.value)}
                    placeholder="e.g. recognitions, steps, entries"
                    maxLength={100}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">
                    Target Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    className={inputClass}
                    value={data.goalTarget}
                    onChange={(e) => update('goalTarget', Math.max(1, parseInt(e.target.value) || 1))}
                    min={1}
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">Tracking Mode</label>
                <select
                  className={selectClass}
                  value={data.trackingMode}
                  onChange={(e) => update('trackingMode', e.target.value as TrackingMode)}
                >
                  <option value="self_report">Self-report</option>
                  <option value="admin_verify">Admin verification required</option>
                </select>
              </div>

              {data.trackingMode === 'self_report' && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={data.approvalRequired}
                    onChange={(e) => update('approvalRequired', e.target.checked)}
                    className="size-4 rounded border-border accent-brand"
                  />
                  <span className="text-sm text-foreground">Require admin approval before progress counts</span>
                </label>
              )}
            </div>
          )}

          {/* Step 3: Timing */}
          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">
                  Start Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  className={inputClass}
                  value={data.startDate}
                  onChange={(e) => update('startDate', e.target.value)}
                />
              </div>

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={data.isOngoing}
                  onChange={(e) => {
                    update('isOngoing', e.target.checked)
                    if (e.target.checked) update('endDate', '')
                  }}
                  className="size-4 rounded border-border accent-brand"
                />
                <span className="text-sm text-foreground">Ongoing challenge (no end date)</span>
              </label>

              {!data.isOngoing && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground">End Date</label>
                  <input
                    type="date"
                    className={inputClass}
                    value={data.endDate}
                    onChange={(e) => update('endDate', e.target.value)}
                    min={data.startDate || undefined}
                  />
                </div>
              )}
            </div>
          )}

          {/* Step 4: Rewards */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Completion Reward (points)</label>
                <input
                  type="number"
                  className={inputClass}
                  value={data.pointsReward}
                  onChange={(e) => update('pointsReward', Math.max(0, parseInt(e.target.value) || 0))}
                  min={0}
                />
                <p className="mt-1 text-xs text-muted-foreground">Points awarded when a participant completes the challenge</p>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">Participation Points</label>
                <input
                  type="number"
                  className={inputClass}
                  value={data.participationPoints}
                  onChange={(e) => update('participationPoints', Math.max(0, parseInt(e.target.value) || 0))}
                  min={0}
                />
                <p className="mt-1 text-xs text-muted-foreground">Points for participating (even without completing)</p>
              </div>

              {data.challengeType === 'team' && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Team Winner Bonus</label>
                  <input
                    type="number"
                    className={inputClass}
                    value={data.teamWinnerBonusPoints}
                    onChange={(e) => update('teamWinnerBonusPoints', Math.max(0, parseInt(e.target.value) || 0))}
                    min={0}
                  />
                  <p className="mt-1 text-xs text-muted-foreground">Bonus points for members of the winning team</p>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-muted-foreground">Completion Badge</label>
                {badges.length > 0 ? (
                  <select
                    className={selectClass}
                    value={data.badgeDefinitionId}
                    onChange={(e) => update('badgeDefinitionId', e.target.value)}
                  >
                    <option value="">None</option>
                    {badges.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.emoji || '🏅'} {b.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="mt-1 text-xs text-muted-foreground">
                    No badges available. Create badges in Settings first.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Step 5: Eligibility */}
          {step === 4 && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Max Participants</label>
                <input
                  type="number"
                  className={inputClass}
                  value={data.maxParticipants}
                  onChange={(e) => update('maxParticipants', e.target.value)}
                  min={1}
                  placeholder="Unlimited"
                />
                <p className="mt-1 text-xs text-muted-foreground">Leave blank for unlimited</p>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground">Department Filter</label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Restrict to specific departments. Leave all unchecked for no restriction.
                </p>
                {departments.length > 0 ? (
                  <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                    {departments.map((d) => (
                      <label
                        key={d.department}
                        className="flex items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/50"
                      >
                        <input
                          type="checkbox"
                          checked={data.departmentFilter.includes(d.department)}
                          onChange={() => toggleDepartment(d.department)}
                          className="size-4 rounded border-border accent-brand"
                        />
                        <span className="text-sm text-foreground">{d.department}</span>
                        <span className="ml-auto text-xs text-muted-foreground">{d.count} members</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    No departments found. All members will be eligible.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Step 6: Review */}
          {step === 5 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-border bg-muted/20 p-4">
                {data.imageUrl && (
                  <img
                    src={data.imageUrl}
                    alt="Challenge cover"
                    className="mb-3 h-28 w-full rounded-lg object-cover"
                  />
                )}
                <h3 className="font-heading text-base text-foreground">{data.name || 'Untitled Challenge'}</h3>
                {data.description && (
                  <p className="mt-1 text-sm text-muted-foreground">{data.description}</p>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <ReviewField label="Type" value={data.challengeType} />
                <ReviewField label="Goal Target" value={`${data.goalTarget} ${data.goalMetric || 'units'}`} />
                <ReviewField
                  label="Tracking"
                  value={data.trackingMode === 'self_report' ? 'Self-report' : 'Admin verification'}
                />
                {data.approvalRequired && <ReviewField label="Approval" value="Required" />}
                <ReviewField label="Start Date" value={data.startDate ? formatDate(data.startDate) : '—'} />
                <ReviewField
                  label="End Date"
                  value={data.isOngoing ? 'Ongoing' : data.endDate ? formatDate(data.endDate) : '—'}
                />
                <ReviewField label="Completion Points" value={`${data.pointsReward} pts`} />
                <ReviewField label="Participation Points" value={`${data.participationPoints} pts`} />
                {data.challengeType === 'team' && (
                  <ReviewField label="Team Winner Bonus" value={`${data.teamWinnerBonusPoints} pts`} />
                )}
                {selectedBadge && (
                  <ReviewField label="Badge" value={`${selectedBadge.emoji || '🏅'} ${selectedBadge.name}`} />
                )}
                <ReviewField
                  label="Max Participants"
                  value={data.maxParticipants || 'Unlimited'}
                />
                {data.departmentFilter.length > 0 && (
                  <ReviewField
                    label="Departments"
                    value={data.departmentFilter.join(', ')}
                  />
                )}
              </div>

              {data.goalDescription && (
                <div>
                  <span className="text-xs font-medium text-muted-foreground">Goal Description</span>
                  <p className="mt-0.5 text-sm text-foreground">{data.goalDescription}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-border px-6 py-3">
          <div>
            {step > 0 && (
              <button
                type="button"
                onClick={handleBack}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <ChevronLeft className="size-3.5" />
                Back
              </button>
            )}
          </div>

          <div className="flex gap-2">
            {step < STEPS.length - 1 ? (
              <>
                <Button variant="outline" onClick={onClose}>Cancel</Button>
                <Button variant="brand" onClick={handleNext}>
                  Next
                  <ChevronRight className="ml-1 size-3.5" />
                </Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={() => handleSubmit(false)} disabled={saving}>
                  {saving ? 'Saving...' : 'Save as Draft'}
                </Button>
                <Button variant="brand" onClick={() => handleSubmit(true)} disabled={saving}>
                  {saving ? 'Activating...' : 'Activate'}
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function ReviewField({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <p className="text-sm text-foreground">{value}</p>
    </div>
  )
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}
