import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState, useEffect, useRef } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import {
  Award,
  Plus,
  Calendar,
  Users,
  Trophy,
  Loader2,
  Pause,
  Play,
  Archive,
  Crown,
  Send,
  Inbox,
  Mail,
  ImagePlus,
  X,
} from 'lucide-react'
import {
  getAwardPrograms,
  createAwardProgram,
  activateProgram,
  pauseProgram,
  resumeProgram,
  deleteAwardProgram,
  getMyNominations,
} from '@/lib/workspace-awards.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { uploadAwardImage } from '@/lib/upload.functions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute('/_protected/workspace/$slug/awards')({
  loader: async ({ params }) => {
    const [programs, myNominations] = await Promise.all([
      getAwardPrograms({ data: { slug: params.slug } }),
      getMyNominations({ data: { slug: params.slug } }),
    ])
    return { programs, myNominations }
  },
  component: AwardsPage,
})

type Program = Awaited<ReturnType<typeof getAwardPrograms>>[number]
type MyNominations = Awaited<ReturnType<typeof getMyNominations>>
type TabValue = 'all' | 'active' | 'completed' | 'draft' | 'archived' | 'my_nominations'

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-muted text-muted-foreground' },
  active: { label: 'Active', className: 'bg-success-soft text-success-strong' },
  paused: { label: 'Paused', className: 'bg-warning-soft text-warning-strong' },
  archived: { label: 'Archived', className: 'bg-muted text-muted-foreground' },
}

const CYCLE_STATUS_LABELS: Record<string, string> = {
  nominations_open: 'Nominations Open',
  voting_open: 'Voting Open',
  judging: 'Judging',
  completed: 'Completed',
}

const RECURRENCE_LABELS: Record<string, string> = {
  one_time: 'One-time',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
}

function AwardsPage() {
  const { programs, myNominations } = Route.useLoaderData()
  const { member, isOwner } = Route.useRouteContext()
  const { slug } = Route.useParams()
  const [tab, setTab] = useState<TabValue>('all')
  const [showCreateDialog, setShowCreateDialog] = useState(false)

  const { isAdmin } = usePermissions(member.role, isOwner)

  const filtered = programs.filter((p) => {
    if (tab === 'all') return true
    if (tab === 'completed') return p.currentCycle?.status === 'completed'
    if (tab === 'my_nominations') return true
    return p.status === tab
  })

  const tabOptions: { value: TabValue; label: string }[] = [
    { value: 'all', label: `All (${programs.length})` },
    { value: 'active', label: 'Active' },
    ...(isAdmin ? [{ value: 'draft' as const, label: 'Draft' }] : []),
    ...(isAdmin ? [{ value: 'archived' as const, label: 'Archived' }] : []),
    { value: 'my_nominations', label: 'My Nominations' },
  ]

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Awards"
          subtitle="Formal recognition programs and nominations"
          count={programs.length}
          action={
            <div className="flex items-center gap-2">
              <Link
                to="/workspace/$slug/awards/hall-of-fame"
                params={{ slug }}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-caption font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Crown className="size-3.5" />
                Hall of Fame
              </Link>
              {isAdmin && (
                <Button variant="brand" size="sm" onClick={() => setShowCreateDialog(true)}>
                  <Plus className="size-4" />
                  Create Program
                </Button>
              )}
            </div>
          }
          className="mb-8"
        />

        <div className="mb-6">
          <FilterBar options={tabOptions} value={tab} onChange={setTab} />
        </div>

        {tab === 'my_nominations' ? (
          <MyNominationsSection nominations={myNominations} slug={slug} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Award}
            title={tab === 'all' ? 'No award programs yet' : `No ${tab} programs`}
            description={
              isAdmin
                ? 'Create your first award program to start recognizing outstanding contributions.'
                : 'Your workspace admin hasn\'t set up any award programs yet.'
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filtered.map((program) => (
              <ProgramCard key={program.id} program={program} slug={slug} isAdmin={isAdmin} />
            ))}
          </div>
        )}

        {showCreateDialog && (
          <CreateProgramDialog slug={slug} onClose={() => setShowCreateDialog(false)} />
        )}
      </div>
    </div>
  )
}

function ProgramCard({
  program,
  slug,
  isAdmin,
}: {
  program: Program
  slug: string
  isAdmin: boolean
}) {
  const router = useRouter()
  const [acting, setActing] = useState(false)
  const statusStyle = STATUS_STYLES[program.status ?? 'draft']

  async function handleAction(action: 'activate' | 'pause' | 'resume' | 'archive') {
    setActing(true)
    try {
      const fns = {
        activate: activateProgram,
        pause: pauseProgram,
        resume: resumeProgram,
        archive: deleteAwardProgram,
      }
      await fns[action]({ data: { slug, programId: program.id } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setActing(false)
    }
  }

  return (
    <Link
      to="/workspace/$slug/awards/$programId"
      params={{ slug, programId: program.id }}
      className="block rounded-xl border border-border bg-card p-5 shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          {program.imageUrl ? (
            <img
              src={program.imageUrl}
              alt={program.name}
              className="size-10 rounded-lg object-cover"
            />
          ) : (
            <span
              className="flex size-10 items-center justify-center rounded-lg"
              style={{ backgroundColor: program.themeColor ? `${program.themeColor}20` : undefined }}
            >
              <Trophy className="size-5" style={{ color: program.themeColor || '#d97706' }} />
            </span>
          )}
          <div className="min-w-0">
            <h3 className="font-semibold text-foreground">{program.name}</h3>
            <p className="text-caption text-muted-foreground">
              {RECURRENCE_LABELS[program.recurrence ?? 'one_time']} &middot;{' '}
              {program.selectionMode === 'judge_panel' ? 'Judge Panel' : 'Open Vote'}
            </p>
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2.5 py-0.5 text-micro font-medium',
            statusStyle?.className,
          )}
        >
          {statusStyle?.label}
        </span>
      </div>

      {program.description && (
        <p className="mt-3 line-clamp-2 text-body text-muted-foreground">{program.description}</p>
      )}

      {program.currentCycle && (
        <div className="mt-3 flex items-center gap-4 text-caption text-muted-foreground">
          <span className="flex items-center gap-1">
            <Calendar className="size-3.5" />
            {CYCLE_STATUS_LABELS[program.currentCycle.status ?? ''] ?? program.currentCycle.status}
          </span>
          <span className="flex items-center gap-1">
            <Users className="size-3.5" />
            {program.nominationCount} nomination{program.nominationCount !== 1 ? 's' : ''}
          </span>
        </div>
      )}

      {(program.pointsForWinner ?? 0) > 0 && (
        <div className="mt-2 flex items-center gap-1 text-caption text-muted-foreground">
          <Trophy className="size-3.5 text-brand" />
          <span>{program.pointsForWinner} pts for winner</span>
        </div>
      )}

      {isAdmin && (
        <div
          className="mt-3 flex items-center gap-1.5 border-t border-border pt-3"
          onClick={(e) => e.preventDefault()}
        >
          {program.status === 'draft' && (
            <Button size="xs" variant="outline" onClick={() => handleAction('activate')} disabled={acting}>
              <Play className="size-3" />
              Activate
            </Button>
          )}
          {program.status === 'active' && (
            <Button size="xs" variant="outline" onClick={() => handleAction('pause')} disabled={acting}>
              <Pause className="size-3" />
              Pause
            </Button>
          )}
          {program.status === 'paused' && (
            <>
              <Button size="xs" variant="outline" onClick={() => handleAction('resume')} disabled={acting}>
                <Play className="size-3" />
                Resume
              </Button>
              <Button size="xs" variant="destructive" onClick={() => handleAction('archive')} disabled={acting}>
                <Archive className="size-3" />
                Archive
              </Button>
            </>
          )}
          {acting && <Loader2 className="ml-1 size-3.5 animate-spin text-muted-foreground" />}
        </div>
      )}
    </Link>
  )
}

type ValueItem = { id: string; name: string; color: string | null }

function CreateProgramDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [themeColor, setThemeColor] = useState('')
  const [valueId, setValueId] = useState<string | null>(null)
  const [values, setValues] = useState<ValueItem[]>([])
  const [selectionMode, setSelectionMode] = useState<'judge_panel' | 'open_vote'>('open_vote')
  const [recurrence, setRecurrence] = useState<'one_time' | 'monthly' | 'quarterly' | 'annual'>('one_time')
  const [maxNoms, setMaxNoms] = useState('1')
  const [selfNomination, setSelfNomination] = useState(false)
  const [pointsWinner, setPointsWinner] = useState('0')
  const [pointsNominees, setPointsNominees] = useState('0')
  const [feedbackShareMode, setFeedbackShareMode] = useState<'manual' | 'auto_on_announce' | 'disabled'>('manual')
  const [feedbackDefaultAttribution, setFeedbackDefaultAttribution] = useState<'attributed' | 'anonymous'>('attributed')
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    listValues({ data: { slug, activeOnly: true } })
      .then((v) => setValues(v.map((x) => ({ id: x.id, name: x.name, color: x.color }))))
      .catch(() => {})
  }, [slug])

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const result = await uploadAwardImage({ data: formData })
      setImageUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed')
    } finally {
      setUploading(false)
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!name.trim()) { setError('Name is required'); return }

    setSaving(true)
    setError(null)
    try {
      await createAwardProgram({
        data: {
          slug,
          name: name.trim(),
          description: description.trim() || undefined,
          imageUrl: imageUrl || undefined,
          themeColor: themeColor || undefined,
          valueId: valueId || undefined,
          selectionMode,
          recurrence,
          maxNominationsPerMember: parseInt(maxNoms, 10) || 1,
          selfNominationAllowed: selfNomination,
          pointsForWinner: parseInt(pointsWinner, 10) || 0,
          pointsForNominees: parseInt(pointsNominees, 10) || 0,
          feedbackShareMode,
          feedbackDefaultAttribution,
        },
      })
      onClose()
      router.invalidate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create program')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create Award Program</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Name <span className="text-destructive-strong">*</span>
            </label>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Employee of the Month" maxLength={255} required />
          </div>

          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Description</label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this award recognizes"
              maxLength={2000}
              rows={2}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Award Image</label>
            <div className="flex items-center gap-3">
              {imageUrl ? (
                <div className="relative">
                  <img src={imageUrl} alt="Award" className="size-14 rounded-lg object-cover" />
                  <button
                    type="button"
                    onClick={() => setImageUrl(null)}
                    className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground/80 p-0.5 text-background hover:bg-foreground"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="flex size-14 items-center justify-center rounded-lg border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-brand hover:text-brand"
                >
                  {uploading ? <Loader2 className="size-5 animate-spin" /> : <ImagePlus className="size-5" />}
                </button>
              )}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              <p className="text-micro text-muted-foreground">Upload a custom image for this award (optional)</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Theme Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={themeColor || '#d97706'}
                  onChange={(e) => setThemeColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border border-border"
                />
                <Input
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                  placeholder="#d97706"
                  maxLength={7}
                  className="flex-1"
                />
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Company Value</label>
              <select aria-label="Company value"
                value={valueId ?? ''}
                onChange={(e) => setValueId(e.target.value || null)}
                className="w-full rounded-lg border-[1.5px] border-border bg-transparent px-3 py-2 text-body text-foreground focus-visible:border-brand focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand/20"
              >
                <option value="">None</option>
                {values.map((v) => (
                  <option key={v.id} value={v.id}>{v.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Selection Mode</label>
            <div className="flex gap-2">
              {(['open_vote', 'judge_panel'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setSelectionMode(mode)}
                  className={cn(
                    'flex-1 rounded-lg border px-3 py-2 text-caption font-medium transition-colors',
                    selectionMode === mode
                      ? 'border-brand bg-brand/5 text-brand-strong'
                      : 'border-border text-muted-foreground hover:border-foreground/30',
                  )}
                >
                  {mode === 'open_vote' ? 'Open Vote' : 'Judge Panel'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Recurrence</label>
            <div className="flex flex-wrap gap-2">
              {(['one_time', 'monthly', 'quarterly', 'annual'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRecurrence(r)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors',
                    recurrence === r
                      ? 'border-brand bg-brand/5 text-brand-strong'
                      : 'border-border text-muted-foreground hover:border-foreground/30',
                  )}
                >
                  {RECURRENCE_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Max Nominations</label>
              <Input type="number" value={maxNoms} onChange={(e) => setMaxNoms(e.target.value)} min={1} max={20} />
            </div>
            <div className="flex items-end pb-0.5">
              <label className="flex cursor-pointer items-center gap-2 text-caption text-muted-foreground">
                <input type="checkbox" checked={selfNomination} onChange={(e) => setSelfNomination(e.target.checked)} className="rounded" />
                Allow self-nomination
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Points for Winner</label>
              <Input type="number" value={pointsWinner} onChange={(e) => setPointsWinner(e.target.value)} min={0} max={100000} />
            </div>
            <div>
              <label className="mb-1.5 block text-caption font-medium text-muted-foreground">Points for Nominees</label>
              <Input type="number" value={pointsNominees} onChange={(e) => setPointsNominees(e.target.value)} min={0} max={100000} />
            </div>
          </div>

          {/* Feedback Sharing */}
          <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
            <p className="text-caption font-semibold text-foreground">Nominee Feedback Sharing</p>
            <div>
              <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
                When to share feedback
              </label>
              <div className="flex flex-wrap gap-2">
                {([
                  { value: 'manual' as const, label: 'Manual' },
                  { value: 'auto_on_announce' as const, label: 'Auto on Announce' },
                  { value: 'disabled' as const, label: 'Disabled' },
                ]).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFeedbackShareMode(opt.value)}
                    className={cn(
                      'rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors',
                      feedbackShareMode === opt.value
                        ? 'border-brand bg-brand/5 text-brand-strong'
                        : 'border-border text-muted-foreground hover:border-foreground/30',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="mt-1 text-micro text-muted-foreground">
                {feedbackShareMode === 'manual' && 'Admin manually shares feedback after each cycle.'}
                {feedbackShareMode === 'auto_on_announce' && 'Feedback is automatically shared when the winner is announced.'}
                {feedbackShareMode === 'disabled' && 'Feedback sharing is turned off for this program.'}
              </p>
            </div>
            {feedbackShareMode !== 'disabled' && (
              <div>
                <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
                  Default attribution
                </label>
                <div className="flex gap-2">
                  {(['attributed', 'anonymous'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setFeedbackDefaultAttribution(mode)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors',
                        feedbackDefaultAttribution === mode
                          ? 'border-brand bg-brand/5 text-brand-strong'
                          : 'border-border text-muted-foreground hover:border-foreground/30',
                      )}
                    >
                      {mode === 'attributed' ? 'Attributed' : 'Anonymous'}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-micro text-muted-foreground">
                  {feedbackDefaultAttribution === 'attributed'
                    ? 'Nominator names are included in the feedback notification.'
                    : 'Nominator names are hidden — feedback is shared anonymously.'}
                </p>
              </div>
            )}
          </div>

          {error && <p className="text-body text-destructive-strong">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="brand" disabled={saving}>
              {saving ? 'Creating...' : 'Create Program'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function MyNominationsSection({
  nominations,
  slug: _slug,
}: {
  nominations: MyNominations
  slug: string
}) {
  const { given, received } = nominations
  const [view, setView] = useState<'given' | 'received'>('received')

  return (
    <div>
      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setView('received')}
          className={cn(
            'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors',
            view === 'received'
              ? 'border-brand bg-brand/5 text-brand-strong'
              : 'border-border text-muted-foreground hover:border-foreground/30',
          )}
        >
          <Inbox className="size-3" />
          Received ({received.length})
        </button>
        <button
          onClick={() => setView('given')}
          className={cn(
            'flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors',
            view === 'given'
              ? 'border-brand bg-brand/5 text-brand-strong'
              : 'border-border text-muted-foreground hover:border-foreground/30',
          )}
        >
          <Send className="size-3" />
          Given ({given.length})
        </button>
      </div>

      {view === 'given' ? (
        given.length === 0 ? (
          <EmptyState
            icon={Award}
            title="No nominations given yet"
            description="Nominate a colleague for an award program to see your nominations here."
          />
        ) : (
          <div className="space-y-3">
            {given.map((item) => (
              <NominationItem key={item.id} item={item} personLabel={<>Nominated <strong>{item.nomineeName}</strong></>} />
            ))}
          </div>
        )
      ) : received.length === 0 ? (
        <EmptyState
          icon={Award}
          title="No nominations received yet"
          description="When someone nominates you for an award, it will appear here."
        />
      ) : (
        <div className="space-y-3">
          {received.map((item) => (
            <NominationItem key={item.id} item={item} personLabel={<>Nominated by <strong>{item.nominatorName}</strong></>} />
          ))}
        </div>
      )}
    </div>
  )
}

function NominationItem({
  item,
  personLabel,
}: {
  item: { id: string; programName: string; programImageUrl?: string | null; cycleNumber: number; cycleStatus: string | null; reason: string; status: string | null; feedbackShared?: boolean | null; createdAt: Date | null }
  personLabel: React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          {item.programImageUrl ? (
            <img src={item.programImageUrl} alt={item.programName} className="size-7 rounded object-cover" />
          ) : (
            <Trophy className="size-5 text-warning-strong" />
          )}
          <div>
            <p className="text-body font-medium text-foreground">{item.programName}</p>
            <p className="text-caption text-muted-foreground">
              Cycle {item.cycleNumber} · {CYCLE_STATUS_LABELS[item.cycleStatus ?? ''] ?? item.cycleStatus}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {item.feedbackShared && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-success-soft px-2 py-0.5 text-micro font-medium text-success-strong" title="Your nominator's feedback was shared with you">
              <Mail className="size-2.5" /> Feedback shared
            </span>
          )}
          <NominationStatusBadge status={item.status} />
        </div>
      </div>
      <p className="mt-2 text-body text-muted-foreground">{personLabel}</p>
      <p className="mt-1 line-clamp-2 text-body text-muted-foreground">{item.reason}</p>
      {item.createdAt && (
        <p className="mt-2 text-caption text-muted-foreground">
          {new Date(item.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      )}
    </div>
  )
}

function NominationStatusBadge({ status }: { status: string | null }) {
  const styles: Record<string, { label: string; className: string }> = {
    pending: { label: 'Pending', className: 'bg-muted text-muted-foreground' },
    shortlisted: { label: 'Shortlisted', className: 'bg-info-soft text-info-strong' },
    winner: { label: 'Winner', className: 'bg-warning-soft text-warning-strong' },
    rejected: { label: 'Rejected', className: 'bg-destructive-soft text-destructive-strong' },
  }
  const s = styles[status ?? 'pending']
  return (
    <span className={cn('rounded-full px-2.5 py-0.5 text-micro font-medium', s?.className)}>
      {s?.label ?? status}
    </span>
  )
}
