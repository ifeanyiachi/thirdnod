import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  UserPlus,
  DoorOpen,
  Heart,
  PartyPopper,
  HandHeart,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Save,
  Send,
  Loader2,
  Calendar,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { MemberMultiPicker } from '@/components/workspace/member-multi-picker'
import type { PickableMember } from '@/components/workspace/member-picker'
import { CARD_THEMES, getThemeForEvent } from '@/components/workspace/feed/card-themes'
import { createCard, openCard } from '@/lib/workspace-cards.functions'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

type OccasionType =
  | 'welcome'
  | 'farewell'
  | 'get_well'
  | 'congratulations'
  | 'thank_you'
  | 'custom'

type Step = 'occasion' | 'theme' | 'review'

const OCCASIONS: {
  type: OccasionType
  label: string
  icon: typeof Sparkles
  titleTemplate: string
}[] = [
  {
    type: 'welcome',
    label: 'Welcome',
    icon: UserPlus,
    titleTemplate: 'Welcome to the Team, {name}!',
  },
  {
    type: 'farewell',
    label: 'Farewell',
    icon: DoorOpen,
    titleTemplate: "We'll Miss You, {name}!",
  },
  {
    type: 'get_well',
    label: 'Get Well',
    icon: Heart,
    titleTemplate: 'Get Well Soon, {name}!',
  },
  {
    type: 'congratulations',
    label: 'Congratulations',
    icon: PartyPopper,
    titleTemplate: 'Congratulations, {name}!',
  },
  {
    type: 'thank_you',
    label: 'Thank You',
    icon: HandHeart,
    titleTemplate: 'Thank You, {name}!',
  },
  {
    type: 'custom',
    label: 'Custom',
    icon: Sparkles,
    titleTemplate: '',
  },
]

const SCOPE_OPTIONS = [
  { value: 'company', label: 'Entire Company' },
  { value: 'department', label: 'Department' },
  { value: 'team', label: 'Team' },
] as const

export function CreateCardDialog({
  slug,
  currentUserId,
  members,
  memberIdMap,
  prefillRecipient,
  onClose,
}: {
  slug: string
  currentUserId: string
  members: PickableMember[]
  memberIdMap: Record<string, string>
  prefillRecipient?: PickableMember
  onClose: () => void
}) {
  const router = useRouter()
  const [step, setStep] = useState<Step>('occasion')
  const [saving, setSaving] = useState(false)

  // Step 1 — Occasion & Recipients
  const [occasionType, setOccasionType] = useState<OccasionType | null>(null)
  const [title, setTitle] = useState('')
  const [titleEdited, setTitleEdited] = useState(false)
  const [personalNote, setPersonalNote] = useState('')
  const [recipients, setRecipients] = useState<PickableMember[]>(
    prefillRecipient ? [prefillRecipient] : [],
  )

  // Step 2 — Theme & Settings
  const [cardTheme, setCardTheme] = useState('classic')
  const [scope, setScope] = useState<'company' | 'department' | 'team'>(
    'company',
  )
  const [hasDeadline, setHasDeadline] = useState(false)
  const [closesAt, setClosesAt] = useState('')
  const [pointsToAward, setPointsToAward] = useState(0)

  const selectedOccasion = OCCASIONS.find((o) => o.type === occasionType)

  function generateTitle() {
    if (!selectedOccasion || !selectedOccasion.titleTemplate) return ''
    const firstName =
      recipients.length === 1
        ? (recipients[0].userName?.split(' ')[0] ?? 'Team Member')
        : 'Everyone'
    return selectedOccasion.titleTemplate.replace('{name}', firstName)
  }

  function handleOccasionSelect(type: OccasionType) {
    setOccasionType(type)
    if (!titleEdited) {
      const occasion = OCCASIONS.find((o) => o.type === type)
      if (occasion?.titleTemplate && recipients.length > 0) {
        const firstName =
          recipients.length === 1
            ? (recipients[0].userName?.split(' ')[0] ?? 'Team Member')
            : 'Everyone'
        setTitle(occasion.titleTemplate.replace('{name}', firstName))
      } else if (type === 'custom') {
        setTitle('')
      }
    }
  }

  function handleRecipientsChange(newRecipients: PickableMember[]) {
    setRecipients(newRecipients)
    if (!titleEdited && occasionType && occasionType !== 'custom') {
      const occasion = OCCASIONS.find((o) => o.type === occasionType)
      if (occasion?.titleTemplate && newRecipients.length > 0) {
        const firstName =
          newRecipients.length === 1
            ? (newRecipients[0].userName?.split(' ')[0] ?? 'Team Member')
            : 'Everyone'
        setTitle(occasion.titleTemplate.replace('{name}', firstName))
      }
    }
  }

  function canAdvanceFromOccasion() {
    return occasionType && recipients.length > 0 && title.trim().length > 0
  }

  function canAdvanceFromTheme() {
    return true
  }

  async function handleSaveDraft() {
    if (!occasionType) return
    setSaving(true)
    try {
      await createCard({
        data: {
          slug,
          occasionType,
          title: title.trim(),
          personalNote: personalNote.trim() || null,
          cardTheme,
          scope,
          recipientMemberIds: recipients.map((r) => memberIdMap[r.userId]).filter(Boolean),
          closesAt: hasDeadline && closesAt ? new Date(closesAt).toISOString() : null,
          pointsToAward,
        },
      })
      router.invalidate()
      onClose()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save card')
    } finally {
      setSaving(false)
    }
  }

  async function handleOpenForSigning() {
    if (!occasionType) return
    setSaving(true)
    try {
      const card = await createCard({
        data: {
          slug,
          occasionType,
          title: title.trim(),
          personalNote: personalNote.trim() || null,
          cardTheme,
          scope,
          recipientMemberIds: recipients.map((r) => memberIdMap[r.userId]).filter(Boolean),
          closesAt: hasDeadline && closesAt ? new Date(closesAt).toISOString() : null,
          pointsToAward,
        },
      })
      await openCard({ data: { slug, cardEventId: card.id } })
      router.invalidate()
      onClose()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to open card')
    } finally {
      setSaving(false)
    }
  }

  const theme = getThemeForEvent(cardTheme)

  const stepTitles: Record<Step, string> = {
    occasion: 'Occasion & Recipients',
    theme: 'Theme & Settings',
    review: 'Review',
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent
        onClose={onClose}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col p-0"
      >
        {/* Header */}
        <div className="border-b border-border px-6 py-4">
          <DialogHeader>
            <DialogTitle>Create a Card</DialogTitle>
            <DialogDescription>{stepTitles[step]}</DialogDescription>
          </DialogHeader>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {/* ── Step 1: Occasion & Recipients ── */}
          {step === 'occasion' && (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-body font-medium text-foreground">
                  What's the occasion?
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {OCCASIONS.map((o) => {
                    const Icon = o.icon
                    const selected = occasionType === o.type
                    return (
                      <button
                        key={o.type}
                        type="button"
                        onClick={() => handleOccasionSelect(o.type)}
                        className={cn(
                          'flex flex-col items-center gap-1.5 rounded-xl border p-3 text-caption font-medium transition-colors',
                          selected
                            ? 'border-brand bg-brand/5 text-brand-strong'
                            : 'border-border text-muted-foreground hover:border-brand/40 hover:bg-muted/50',
                        )}
                      >
                        <Icon className="size-5" />
                        {o.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-body font-medium text-foreground">
                  Recipients
                </label>
                <MemberMultiPicker
                  members={members}
                  currentUserId={currentUserId}
                  selected={recipients}
                  onSelect={handleRecipientsChange}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-body font-medium text-foreground">
                  Card Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    setTitleEdited(true)
                  }}
                  placeholder={
                    occasionType === 'custom'
                      ? 'Enter a custom title...'
                      : generateTitle() || 'Select an occasion first'
                  }
                  maxLength={200}
                  className="w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-body font-medium text-foreground">
                  Personal Note{' '}
                  <span className="font-normal text-muted-foreground">
                    (optional — visible on delivered card only)
                  </span>
                </label>
                <Textarea
                  value={personalNote}
                  onChange={(e) => setPersonalNote(e.target.value)}
                  placeholder="Add a personal message from you..."
                  maxLength={2000}
                  rows={3}
                  className="resize-none"
                />
              </div>
            </div>
          )}

          {/* ── Step 2: Theme & Settings ── */}
          {step === 'theme' && (
            <div className="space-y-5">
              <div>
                <label className="mb-2 block text-body font-medium text-foreground">
                  Card Theme
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {Object.values(CARD_THEMES).map((t) => (
                    <button
                      key={t.slug}
                      type="button"
                      onClick={() => setCardTheme(t.slug)}
                      className={cn(
                        'flex flex-col items-center gap-1.5 rounded-xl border p-3 text-caption font-medium transition-colors',
                        cardTheme === t.slug
                          ? 'border-brand bg-brand/5 text-brand-strong'
                          : 'border-border text-muted-foreground hover:border-brand/40',
                      )}
                    >
                      <div
                        className={cn(
                          'size-8 rounded-lg',
                          t.background,
                        )}
                      />
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-body font-medium text-foreground">
                  Who can sign?
                </label>
                <div className="flex gap-2">
                  {SCOPE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setScope(opt.value)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-caption font-medium transition-colors',
                        scope === opt.value
                          ? 'border-brand bg-brand/5 text-brand-strong'
                          : 'border-border text-muted-foreground hover:border-brand/40',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-body font-medium text-foreground">
                    Set a Deadline
                  </p>
                  <p className="text-caption text-muted-foreground">
                    Auto-close the card at a specific date
                  </p>
                </div>
                <Switch
                  checked={hasDeadline}
                  onCheckedChange={setHasDeadline}
                />
              </div>

              {hasDeadline && (
                <div>
                  <label className="mb-1.5 block text-body font-medium text-foreground">
                    Closes at
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="datetime-local"
                      value={closesAt}
                      onChange={(e) => setClosesAt(e.target.value)}
                      min={new Date().toISOString().slice(0, 16)}
                      className="w-full rounded-lg border border-border bg-transparent py-2 pl-9 pr-3 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-body font-medium text-foreground">
                  Points per Signer{' '}
                  <span className="font-normal text-muted-foreground">
                    (awarded on delivery)
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={pointsToAward}
                  onChange={(e) =>
                    setPointsToAward(Math.max(0, parseInt(e.target.value) || 0))
                  }
                  className="w-32 rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ring/50"
                />
              </div>
            </div>
          )}

          {/* ── Step 3: Review ── */}
          {step === 'review' && (
            <div className="space-y-5">
              {/* Card preview */}
              <div
                className={cn(
                  'overflow-hidden rounded-2xl border p-6',
                  theme.background,
                )}
              >
                <div
                  className={cn(
                    'rounded-xl p-4 shadow-sm',
                    theme.cardBg,
                  )}
                >
                  <div className="flex items-center gap-3">
                    {selectedOccasion && (
                      <div
                        className={cn(
                          'flex size-10 items-center justify-center rounded-xl',
                          theme.iconBg,
                        )}
                      >
                        <selectedOccasion.icon className="size-5" />
                      </div>
                    )}
                    <div>
                      <p
                        className={cn(
                          'text-title-sm font-semibold',
                          theme.accent,
                        )}
                      >
                        {title}
                      </p>
                      <p className="text-caption text-muted-foreground">
                        {selectedOccasion?.label} Card
                      </p>
                    </div>
                  </div>
                  {personalNote && (
                    <p className="mt-3 text-body text-muted-foreground italic">
                      "{personalNote}"
                    </p>
                  )}
                </div>
              </div>

              {/* Summary */}
              <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                <h3 className="text-body font-semibold text-foreground">
                  Summary
                </h3>
                <div className="space-y-2 text-body">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Recipients</span>
                    <span className="font-medium text-foreground">
                      {recipients
                        .map(
                          (r) =>
                            r.userName?.split(' ')[0] ?? r.userEmail,
                        )
                        .join(', ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Theme</span>
                    <span className="font-medium text-foreground">
                      {CARD_THEMES[cardTheme]?.name ?? 'Classic'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Scope</span>
                    <span className="font-medium text-foreground">
                      {SCOPE_OPTIONS.find((s) => s.value === scope)?.label}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Deadline</span>
                    <span className="font-medium text-foreground">
                      {hasDeadline && closesAt
                        ? new Date(closesAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })
                        : 'Manual close'}
                    </span>
                  </div>
                  {pointsToAward > 0 && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Points per signer
                      </span>
                      <span className="font-medium text-foreground">
                        {pointsToAward}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border px-6 py-4">
          <div>
            {step !== 'occasion' && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setStep(step === 'review' ? 'theme' : 'occasion')
                }
                disabled={saving}
              >
                <ArrowLeft className="mr-1 size-4" />
                Back
              </Button>
            )}
          </div>

          <div className="flex gap-2">
            {step === 'occasion' && (
              <Button
                size="sm"
                onClick={() => setStep('theme')}
                disabled={!canAdvanceFromOccasion()}
              >
                Next
                <ArrowRight className="ml-1 size-4" />
              </Button>
            )}

            {step === 'theme' && (
              <Button
                size="sm"
                onClick={() => setStep('review')}
                disabled={!canAdvanceFromTheme()}
              >
                Next
                <ArrowRight className="ml-1 size-4" />
              </Button>
            )}

            {step === 'review' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleSaveDraft}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="mr-1 size-4 animate-spin" />
                  ) : (
                    <Save className="mr-1 size-4" />
                  )}
                  Save as Draft
                </Button>
                <Button
                  size="sm"
                  onClick={handleOpenForSigning}
                  disabled={saving}
                >
                  {saving ? (
                    <Loader2 className="mr-1 size-4 animate-spin" />
                  ) : (
                    <Send className="mr-1 size-4" />
                  )}
                  Open for Signing
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
