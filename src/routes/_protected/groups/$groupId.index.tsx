import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Bell, Check, Eye, Gift, Heart, MessageSquare, SlidersHorizontal } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { getGroupNod, sendNudge } from '@/lib/group-nods.functions'
import { approveContribution } from '@/lib/group-contributions.functions'
import { cancelScheduledSend } from '@/lib/group-publish.functions'
import { sendTimeLabel } from '@/lib/group-send'
import { GroupSendSheet } from '@/components/nods/group-send-sheet'
import { deadlineLabel, groupChecklist, waitingGuests, type ChecklistStep } from '@/lib/group-checklist'
import { resolveOccasionKey } from '@/lib/occasions'
import { GroupCardThumb, PendingTile } from '@/components/nods/group-card-thumb'
import { GroupCardPreview } from '@/components/nods/group-card-preview'
import { GroupSettingsSheet, type ManualReminder } from '@/components/nods/group-settings-sheet'
import { cn, formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/_protected/groups/$groupId/')({
  loader: ({ params }) => getGroupNod({ data: params.groupId }),
  component: GroupCardDashboard,
})

type GroupData = Awaited<ReturnType<typeof getGroupNod>>
type Contributor = GroupData['contributors'][number]

const accentButton =
  'inline-flex items-center justify-center gap-1.5 rounded-full bg-[var(--gather-accent)] font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-50'
const outlineButton =
  'inline-flex items-center justify-center gap-1.5 rounded-full border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] font-medium text-[var(--gather-ink)] transition-colors hover:border-[var(--gather-accent)]/40'
const panel = 'rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]'

function GroupCardDashboard() {
  const data = Route.useLoaderData()
  const { isOrganizer, collectiveGift, totalPledged } = data

  const [group, setGroup] = useState(data.group)
  const [contributors, setContributors] = useState(data.contributors)
  const [recipient, setRecipient] = useState(data.recipient)
  const [cover, setCover] = useState(data.cover)

  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsFocus, setSettingsFocus] = useState<'people' | null>(null)
  const [sendOpen, setSendOpen] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [approvingId, setApprovingId] = useState<string | null>(null)

  // People a reminder couldn't email — the organizer reminds them on WhatsApp.
  const [manualReminders, setManualReminders] = useState<ManualReminder[]>([])
  const addManualReminders = (people: ManualReminder[]) =>
    setManualReminders((prev) => [...prev.filter((p) => !people.some((n) => n.id === p.id)), ...people])

  // --- Derived state ------------------------------------------------------
  const name = recipient?.recipientName?.trim() || null
  const occasion = resolveOccasionKey(group.occasion)
  const sent = group.status === 'published'
  const draftOrganizer = isOrganizer && group.status === 'draft'

  const signed = contributors.filter((c) => c.nodId !== null)
  const organizerRow = contributors.find((c) => c.userId === group.organizerId)
  const organizerSigned = !!organizerRow?.nodId
  const guests = contributors.filter((c) => c.userId !== group.organizerId)
  const { waiting, opened, invited } = waitingGuests(contributors, group.organizerId)
  const pendingApproval = signed.filter((c) => !c.isApproved)

  // The organizer's card opens the reveal, so it leads here too.
  const cards = [...signed]
    .filter((c) => isOrganizer || c.isApproved)
    .sort((a, b) => Number(b.userId === group.organizerId) - Number(a.userId === group.organizerId))

  const steps = groupChecklist({ invitedCount: guests.length, organizerSigned, sent })
  const progress = contributors.length > 0 ? (signed.length / contributors.length) * 100 : 0
  const timeLeft = sent ? null : deadlineLabel(group.submissionDeadline)

  const openPeople = () => {
    setSettingsFocus('people')
    setSettingsOpen(true)
  }

  const handleApprove = async (id: string) => {
    setError(null)
    setApprovingId(id)
    try {
      await approveContribution({ data: id })
      setContributors((prev) => prev.map((c) => (c.id === id ? { ...c, isApproved: true } : c)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve the card')
    } finally {
      setApprovingId(null)
    }
  }

  return (
    <div className="gathering-surface flex min-h-screen flex-col" data-occasion={occasion ?? undefined}>
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/groups"
            aria-label="Back to your group cards"
            className={cn(outlineButton, 'h-8 shrink-0 bg-transparent px-3.5 text-xs')}
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Group cards</span>
          </Link>
          <h1 className="truncate font-heading text-lg font-normal tracking-tight text-[var(--gather-ink)] md:text-xl">
            {name ? `${name}’s card` : group.title || 'Group card'}
          </h1>
          {sent && (
            <span className="shrink-0 rounded-full bg-[var(--gather-ink)]/8 px-2.5 py-1 text-[11px] font-semibold text-[var(--gather-ink)]">
              Sent
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {draftOrganizer && (
            <>
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className={cn(outlineButton, 'h-9 px-3 text-xs sm:px-4 sm:text-sm')}
              >
                <Eye className="size-3.5" />
                <span className="hidden sm:inline">Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setSendOpen(true)}
                disabled={signed.length === 0}
                className={cn(accentButton, 'hidden h-9 px-4 text-sm lg:inline-flex')}
              >
                Review &amp; send
              </button>
            </>
          )}
          {isOrganizer && sent && (
            <Link to="/n/group/$groupId" params={{ groupId: group.id }} className={cn(outlineButton, 'h-9 px-4 text-xs')}>
              <Eye className="size-3.5" />
              <span className="hidden sm:inline">See what {name ?? 'they'} opened</span>
            </Link>
          )}
          {isOrganizer && (
            <button
              type="button"
              aria-label="Card settings"
              onClick={() => {
                setSettingsFocus(null)
                setSettingsOpen(true)
              }}
              className={cn(outlineButton, 'size-9 bg-transparent')}
            >
              <SlidersHorizontal className="size-4" />
            </button>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 md:px-8 md:py-8">
        {error && (
          <p role="alert" className="mb-5 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-8">
          {/* ===== Left: progress, next step, reminders, gift ===== */}
          <div className="min-w-0 space-y-4">
            <section className={cn(panel, 'p-4')} aria-label="Progress">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm text-[var(--gather-ink)]">
                  <span className="font-heading text-2xl">{signed.length}</span>
                  <span className="text-[var(--gather-ink-soft)]"> of {contributors.length} signed</span>
                </p>
                {timeLeft && (
                  <span
                    className={cn(
                      'text-xs font-medium',
                      timeLeft === 'Deadline passed' ? 'text-destructive' : 'text-[var(--gather-accent)]',
                    )}
                  >
                    {timeLeft}
                  </span>
                )}
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--gather-seat-dim)]"
                role="progressbar"
                aria-valuenow={signed.length}
                aria-valuemin={0}
                aria-valuemax={contributors.length}
                aria-label="Signed so far"
              >
                <div className="h-full rounded-full bg-[var(--gather-accent)] transition-all duration-500" style={{ width: `${progress}%` }} />
              </div>
              {isOrganizer && pendingApproval.length > 0 && (
                <p className="mt-2 text-xs font-medium text-[var(--gather-accent)]">
                  {pendingApproval.length} card{pendingApproval.length === 1 ? '' : 's'} need{pendingApproval.length === 1 ? 's' : ''} your ok
                </p>
              )}
            </section>

            {sent && group.thankYouNote && (
              <section className={cn(panel, 'p-4')} aria-labelledby="thanks-heading" data-testid="thank-you-note">
                <h2 id="thanks-heading" className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-[var(--gather-accent)]">
                  <Heart className="size-3.5 fill-current" />
                  {name ? `${name} says thank you` : 'A thank you'}
                </h2>
                <p className="mt-2 whitespace-pre-wrap break-words font-heading text-lg leading-snug text-[var(--gather-ink)]">
                  {group.thankYouNote}
                </p>
              </section>
            )}

            {isOrganizer && (
              <Checklist
                steps={steps}
                groupId={group.id}
                name={name}
                invitedCount={guests.length}
                signedCount={signed.length}
                draft={draftOrganizer}
                scheduledAt={group.scheduledPublishAt}
                onSend={() => setSendOpen(true)}
                onCancelSchedule={async () => {
                  setError(null)
                  try {
                    await cancelScheduledSend({ data: group.id })
                    setGroup((g) => ({ ...g, scheduledPublishAt: null }))
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Failed to cancel the scheduled send')
                  }
                }}
              />
            )}

            {draftOrganizer && waiting.length > 0 && (
              <RemindPanel
                groupId={group.id}
                waiting={waiting}
                lastNudgeAt={group.lastManualNudgeAt}
                onNudged={() => setGroup((g) => ({ ...g, lastManualNudgeAt: new Date() }))}
                manualReminders={manualReminders}
                onManualReminders={addManualReminders}
              />
            )}

            {group.giftMode === 'collective' && (
              <GiftPool
                productName={collectiveGift?.name ?? null}
                productImage={collectiveGift?.imageUrl ?? null}
                items={group.customGiftItems ?? null}
                pledged={totalPledged}
                target={group.collectiveGiftTarget ?? null}
              />
            )}
            {group.giftMode === 'individual' && (
              <p className={cn(panel, 'flex items-center gap-2 px-4 py-3 text-sm text-[var(--gather-ink-soft)]')}>
                <Gift className="size-4 shrink-0 text-[var(--gather-accent)]" />
                Everyone can attach their own gift when they sign.
              </p>
            )}
          </div>

          {/* ===== Right: the cards ===== */}
          <section className="min-w-0" aria-labelledby="cards-heading">
            <h2 id="cards-heading" className="mb-3 text-sm font-medium text-[var(--gather-ink)]">
              {sent ? 'The cards' : 'Cards so far'}
            </h2>
            {cards.length === 0 && waiting.length === 0 ? (
              <div className={cn(panel, 'px-6 py-10 text-center')}>
                <p className="font-heading text-lg text-[var(--gather-ink)]">No cards yet</p>
                <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
                  {draftOrganizer ? 'Invite people, or sign it first to set the tone.' : 'Cards appear here as people sign.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {cards.map((c) => (
                  <GroupCardThumb
                    key={c.id}
                    name={c.contributorName}
                    excerpt={c.messagePreview}
                    style={c.card?.style ?? null}
                    voiceSecs={c.card?.voiceSecs ?? null}
                    giftNote={c.ownGiftNote}
                    reactions={c.card?.reactions}
                    isYou={c.userId === group.organizerId && isOrganizer}
                    needsApproval={isOrganizer && !c.isApproved}
                    approving={approvingId === c.id}
                    onApprove={() => handleApprove(c.id)}
                  />
                ))}
                {waiting.length > 0 && (
                  <PendingTile
                    waiting={waiting.length}
                    opened={opened}
                    invited={invited}
                    onClick={isOrganizer ? openPeople : undefined}
                  />
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      {isOrganizer && (
        <GroupSettingsSheet
          open={settingsOpen}
          onOpenChange={setSettingsOpen}
          focus={settingsFocus}
          group={group}
          onGroupChange={(patch) => setGroup((g) => ({ ...g, ...patch }))}
          contributors={contributors}
          onContributorsChange={setContributors}
          recipient={recipient}
          onRecipientChange={(patch) => setRecipient((r) => (r ? { ...r, ...patch } : r))}
          cover={cover}
          onCoverChange={setCover}
          onManualReminders={addManualReminders}
        />
      )}

      {isOrganizer && sendOpen && (
        <GroupSendSheet
          open={sendOpen}
          onOpenChange={setSendOpen}
          groupId={group.id}
          name={name}
          email={recipient?.email ?? null}
          phone={recipient?.phoneNumber ?? null}
          deadline={group.submissionDeadline}
          scheduledAt={group.scheduledPublishAt}
          cards={signed.filter((c) => c.isApproved).length}
          unapproved={pendingApproval}
          waiting={waiting}
          voiceNotes={signed.filter((c) => c.isApproved && c.card?.voiceSecs != null).length}
          pledged={group.giftMode === 'collective' ? totalPledged : 0}
          onScheduled={(at, contact) => {
            setGroup((g) => ({ ...g, scheduledPublishAt: new Date(at) }))
            setRecipient((r) => (r ? { ...r, email: contact.email || r.email } : r))
          }}
          onSent={() => setGroup((g) => ({ ...g, status: 'published', scheduledPublishAt: null }))}
        />
      )}

      {isOrganizer && draftOrganizer && (
        <GroupCardPreview
          groupId={group.id}
          open={previewOpen}
          onOpenChange={setPreviewOpen}
        />
      )}
    </div>
  )
}

// --- Checklist ----------------------------------------------------------------

function Checklist({
  steps,
  groupId,
  name,
  invitedCount,
  signedCount,
  draft,
  scheduledAt,
  onSend,
  onCancelSchedule,
}: {
  steps: ChecklistStep[]
  groupId: string
  name: string | null
  invitedCount: number
  signedCount: number
  draft: boolean
  scheduledAt: Date | string | null
  onSend: () => void
  onCancelSchedule: () => void
}) {
  const label: Record<ChecklistStep['key'], string> = {
    create: 'Create the card',
    invite: 'Invite people',
    sign: 'Sign it yourself',
    send: `Send to ${name ?? 'them'}`,
  }
  const detail: Partial<Record<ChecklistStep['key'], string>> = {
    invite: invitedCount > 0 ? `${invitedCount} invited` : undefined,
    send: scheduledAt ? `Scheduled for ${sendTimeLabel(scheduledAt)}` : undefined,
  }

  const action = (step: ChecklistStep) => {
    if (!draft) return null
    const size = step.next ? 'h-8 px-3.5 text-xs' : 'h-7 px-3 text-[11px]'
    const style = step.next ? accentButton : outlineButton
    switch (step.key) {
      case 'invite':
        return (
          <Link to="/groups/$groupId/invite" params={{ groupId }} className={cn(style, size)}>
            {step.done ? 'Invite more' : 'Invite'}
          </Link>
        )
      case 'sign':
        return step.done ? (
          <Link
            to="/groups/$groupId/contribute"
            params={{ groupId }}
            search={{ rewrite: true }}
            className={cn(outlineButton, 'h-7 px-3 text-[11px]')}
          >
            Rewrite
          </Link>
        ) : (
          <Link to="/groups/$groupId/contribute" params={{ groupId }} className={cn(style, size)}>
            Sign the card
          </Link>
        )
      case 'send':
        return scheduledAt ? (
          <span className="flex shrink-0 gap-1.5">
            <button type="button" onClick={onSend} className={cn(outlineButton, 'h-7 px-3 text-[11px]')}>
              Change
            </button>
            <button type="button" onClick={onCancelSchedule} className={cn(outlineButton, 'h-7 px-3 text-[11px]')}>
              Cancel
            </button>
          </span>
        ) : (
          <button type="button" onClick={onSend} disabled={signedCount === 0} className={cn(style, size)}>
            Review &amp; send
          </button>
        )
      default:
        return null
    }
  }

  return (
    <section className={cn(panel, 'p-2')} aria-label="Checklist">
      <ol>
        {steps.map((step, i) => (
          <li
            key={step.key}
            aria-current={step.next ? 'step' : undefined}
            data-testid={`step-${step.key}`}
            data-state={step.next ? 'next' : step.done ? 'done' : 'todo'}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5',
              step.next && 'bg-[var(--gather-accent)]/[0.08] ring-1 ring-[var(--gather-accent)]/40',
            )}
          >
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                step.done
                  ? 'bg-[var(--gather-accent)] text-white'
                  : step.next
                    ? 'border-2 border-[var(--gather-accent)] text-[var(--gather-accent)]'
                    : 'border border-[var(--gather-seat-dim)] text-[var(--gather-ink-soft)]',
              )}
              aria-hidden="true"
            >
              {step.done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'truncate text-sm',
                  step.done ? 'text-[var(--gather-ink-soft)] line-through' : 'font-medium text-[var(--gather-ink)]',
                )}
              >
                {label[step.key]}
                {step.done && <span className="sr-only"> (done)</span>}
              </p>
              {detail[step.key] && <p className="text-xs text-[var(--gather-ink-soft)]">{detail[step.key]}</p>}
              {step.key === 'send' && step.next && signedCount === 0 && (
                <p className="text-xs text-[var(--gather-ink-soft)]">Needs at least one card first.</p>
              )}
            </div>
            {action(step)}
          </li>
        ))}
      </ol>
    </section>
  )
}

// --- Remind -------------------------------------------------------------------

const REMIND_COOLDOWN_MS = 24 * 60 * 60 * 1000

function RemindPanel({
  groupId,
  waiting,
  lastNudgeAt,
  onNudged,
  manualReminders,
  onManualReminders,
}: {
  groupId: string
  waiting: Contributor[]
  lastNudgeAt: Date | string | null
  onNudged: () => void
  manualReminders: ManualReminder[]
  onManualReminders: (people: ManualReminder[]) => void
}) {
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const last = lastNudgeAt ? new Date(lastNudgeAt) : null
  const coolingDown = !!last && Date.now() - last.getTime() < REMIND_COOLDOWN_MS
  const label =
    waiting.length === 1 ? `Remind ${waiting[0]!.contributorName.split(' ')[0]}` : `Remind ${waiting.length} people`

  const handleRemind = async () => {
    setError(null)
    setResult(null)
    setSending(true)
    try {
      const res = await sendNudge({ data: groupId })
      onManualReminders(res.needsManual)
      if (res.sentCount > 0) {
        onNudged()
        setResult(`Emailed ${res.sentCount} ${res.sentCount === 1 ? 'person' : 'people'}`)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send reminders')
    } finally {
      setSending(false)
    }
  }

  return (
    <section className={cn(panel, 'p-4')} aria-label="Reminders">
      <button
        type="button"
        onClick={handleRemind}
        disabled={sending || coolingDown}
        className={cn(outlineButton, 'h-10 w-full text-sm')}
      >
        {sending ? <Spinner size="sm" /> : <><Bell className="size-4" />{label}</>}
      </button>
      {result && (
        <p className="mt-2 flex items-center justify-center gap-1 text-xs text-[var(--gather-ink-soft)]">
          <Check className="size-3.5" />
          {result}
        </p>
      )}
      {error && <p className="mt-2 text-center text-xs text-destructive">{error}</p>}
      {coolingDown && !result && last && (
        <p className="mt-2 text-center text-[11px] text-[var(--gather-ink-soft)]">
          Reminded {last.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. You can remind
          everyone again a day later.
        </p>
      )}

      {manualReminders.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-xl border border-[var(--gather-seat-dim)] p-3">
          <p className="text-[11px] text-[var(--gather-ink-soft)]">
            We couldn&rsquo;t email {manualReminders.length === 1 ? 'this person' : 'these people'}. Remind them yourself:
          </p>
          {manualReminders.map((p) => (
            <div key={p.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="min-w-0 truncate font-medium text-[var(--gather-ink)]">{p.name}</span>
              {p.whatsappUrl ? (
                <a
                  href={p.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1 font-medium text-[var(--gather-accent)] hover:underline"
                >
                  <MessageSquare className="size-3.5" />
                  WhatsApp
                </a>
              ) : (
                <span className="shrink-0 text-[var(--gather-ink-soft)]">No contact saved</span>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// --- Gift pool ------------------------------------------------------------------

function GiftPool({
  productName,
  productImage,
  items,
  pledged,
  target,
}: {
  productName: string | null
  productImage: string | null
  items: { name: string; imageUrl?: string }[] | null
  pledged: number
  target: number | null
}) {
  const itemName = productName ?? items?.[0]?.name ?? 'A shared gift'
  const more = !productName && items && items.length > 1 ? ` + ${items.length - 1} more` : ''
  const image = productImage ?? items?.[0]?.imageUrl ?? null

  return (
    <section className={cn(panel, 'p-4')} aria-label="Gift pool">
      <div className="flex items-center gap-3">
        {image ? (
          <img src={image} alt="" className="size-11 shrink-0 rounded-lg object-cover" />
        ) : (
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[var(--gather-accent)]/10 text-[var(--gather-accent)]">
            <Gift className="size-5" />
          </span>
        )}
        <p className="min-w-0 truncate text-sm font-medium text-[var(--gather-ink)]">
          {itemName}
          {more}
        </p>
      </div>
      {target && target > 0 ? (
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--gather-seat-dim)]">
          <div
            className="h-full rounded-full bg-[var(--gather-accent)] transition-all duration-500"
            style={{ width: `${Math.min(100, (pledged / target) * 100)}%` }}
          />
        </div>
      ) : null}
      <p className="mt-2 text-xs text-[var(--gather-ink-soft)]">
        <span className="font-medium text-[var(--gather-ink)]">{formatPrice(String(pledged), 'NGN')}</span>
        {target ? ` of ${formatPrice(String(target), 'NGN')}` : ''} pledged · pledges, not payments
      </p>
    </section>
  )
}
