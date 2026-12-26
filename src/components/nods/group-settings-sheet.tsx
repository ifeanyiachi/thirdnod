import { useNavigate } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Spinner } from '@/components/ui/spinner'
import { NodCover } from '@/components/nods/group-cover'
import { coverFromChoice, type CoverChoice } from '@/components/nods/group-cover-picker'
import { flow, NodDesigner } from '@/components/nods/group-flow'
import { GIFT_MODE_LABELS, GiftStep } from '@/components/nods/group-gift-step'
import { useAutosave } from '@/components/nods/use-autosave'
import { buildGiftBoxPayload, giftBoxFromGroup, giftLabel, type GiftBox, type GiftMode } from '@/lib/group-gift-payload'
import { formatSignBy, isEmail } from '@/lib/group-invite-links'
import { deleteGroupNod, getGroupCoverOptions, getGroupNod, toggleAutoNudge, updateGroupNod } from '@/lib/group-nods.functions'
import { resolveOccasionKey } from '@/lib/occasions'
import { cn, formatPrice } from '@/lib/utils'

type SettingsData = Awaited<ReturnType<typeof getGroupNod>> & { coverOptions: Awaited<ReturnType<typeof getGroupCoverOptions>> }
type Update = Omit<Parameters<typeof updateGroupNod>[0]['data'], 'groupId'>
type Section = 'date' | 'link' | 'remind' | 'gift' | 'design' | 'send'

const textButton = 'min-h-11 cursor-pointer px-2.5 text-body-lg font-semibold'

const localDay = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * The nod's options in a side panel over its dashboard. Changes save as they
 * are made; closing waits for them, and stays open if one didn't save. Must
 * render inside the dashboard's `.gathering-surface`. Mount it to open it.
 */
export function GroupSettingsSheet({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const autosave = useAutosave()
  const { status, error, flush } = autosave
  const [data, setData] = useState<SettingsData | null>(null)
  const [loadError, setLoadError] = useState(false)

  // Loaded on every open, so it never starts from an old copy.
  useEffect(() => {
    let gone = false
    Promise.all([getGroupNod({ data: groupId }), getGroupCoverOptions()]).then(
      ([nod, coverOptions]) => !gone && setData({ ...nod, coverOptions }),
      () => !gone && setLoadError(true),
    )
    return () => {
      gone = true
    }
  }, [groupId])

  const close = async () => {
    if (await flush()) onClose()
  }

  return (
    <Sheet open onOpenChange={close}>
      <SheetContent className="w-full max-w-[460px] bg-card text-foreground">
        <div className="flex items-center gap-4 border-b border-border py-3 pl-6 pr-3">
          <SheetTitle className="flex-1 text-title">Settings</SheetTitle>
          <span aria-live="polite" className="text-body-lg font-semibold text-success-strong">
            {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : ''}
          </span>
          <button
            type="button"
            aria-label="Close settings"
            onClick={close}
            className="grid size-11 cursor-pointer place-items-center text-muted-foreground"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pb-8">
          {(error || loadError) && (
            <p role="alert" className={cn(flow.error, 'pt-4')}>
              {error ?? 'Settings didn’t load. Close this and try again.'}
            </p>
          )}
          {data ? (
            <Settings data={data} autosave={autosave} />
          ) : (
            !loadError && (
              <div className="grid flex-1 place-items-center">
                <Spinner />
              </div>
            )
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Settings({ data, autosave }: { data: SettingsData; autosave: ReturnType<typeof useAutosave> }) {
  const navigate = useNavigate()
  const { status, save, later, cancel } = autosave
  const [group, setGroup] = useState(data.group)
  const groupId = group.id
  const draft = group.status === 'draft'
  const occasion = resolveOccasionKey(group.occasion)
  const name = data.recipient?.recipientName?.trim() || null

  const update = (patch: Update) => () => updateGroupNod({ data: { groupId, ...patch } })

  const [open, setOpen] = useState<Section | null>(null)
  const [deleting, setDeleting] = useState(false)

  // --- Sign by ---
  const [signBy, setSignBy] = useState(group.submissionDeadline ? new Date(group.submissionDeadline).toISOString().slice(0, 10) : '')
  const [pastSignBy, setPastSignBy] = useState(false)
  const changeSignBy = (day: string) => {
    setSignBy(day)
    const past = !!day && day < localDay()
    setPastSignBy(past)
    // A half-typed year is a date long past, so it is never saved.
    if (past) return cancel('date')
    // The whole sign-by day counts.
    later('date', update({ submissionDeadline: day ? `${day}T23:59:59.000Z` : null }))
  }

  // --- Gift ---
  const [giftMode, setGiftMode] = useState<GiftMode>(group.giftMode ?? 'none')
  const [giftBox, setGiftBox] = useState<GiftBox>(() => giftBoxFromGroup(group, data.collectiveGift))
  const [droppingPledges, setDroppingPledges] = useState<GiftMode | null>(null)
  const [pledged, setPledged] = useState(data.totalPledged)
  const saveGift = (mode: GiftMode, box: GiftBox) => {
    // An empty box is nothing to chip in on yet; what was saved stays until something is added.
    if (mode === 'collective' && box.items.length === 0) return cancel('gift')
    later('gift', update(buildGiftBoxPayload(mode, box)))
  }
  const changeGiftMode = (mode: GiftMode) => {
    setGiftMode(mode)
    saveGift(mode, giftBox)
  }

  // --- Design ---
  const [cover, setCover] = useState<CoverChoice>({
    designId: group.coverDesignId,
    accent: group.coverAccent,
    fontId: group.coverFontId,
    photoUrl: group.coverPhotoUrl,
  })
  const changeCover = (patch: Partial<CoverChoice>) => {
    const next = { ...cover, ...patch }
    setCover(next)
    void save(
      update({ coverDesignId: next.designId, coverAccent: next.accent, coverFontId: next.fontId, coverPhotoUrl: next.photoUrl }),
    )
  }
  const shownCover = coverFromChoice(cover, data.coverOptions)

  // --- Where it goes ---
  const [email, setEmail] = useState(data.recipient?.email ?? '')
  const [phone, setPhone] = useState(data.recipient?.phoneNumber ?? '')
  const emailBad = !!email.trim() && !isEmail(email)

  const section = (key: Section, label: string, value: string, body: React.ReactNode) => (
    <section className="border-b border-border">
      <h4>
        <button
          type="button"
          aria-expanded={open === key}
          onClick={() => setOpen(open === key ? null : key)}
          className="flex min-h-15 w-full cursor-pointer items-center justify-between gap-4 text-left"
        >
          <span className="whitespace-nowrap text-body-lg font-semibold">{label}</span>
          <span className="min-w-0 break-words text-right text-body-lg text-muted-foreground">{value}</span>
        </button>
      </h4>
      {open === key && <div className="flex flex-col gap-4 pb-6 pt-1">{body}</div>}
    </section>
  )

  return (
    <>
        {draft && (
          <>
            {section(
              'date',
              'Sign by',
              signBy && !pastSignBy ? formatSignBy(signBy) : 'No deadline',
              <div className="flex flex-col items-start gap-2">
                <label className={cn(flow.label, 'w-full')}>
                  Last day to sign
                  <input
                    type="date"
                    value={signBy}
                    onChange={(e) => changeSignBy(e.target.value)}
                    aria-invalid={pastSignBy}
                    aria-describedby={pastSignBy ? 'sign-by-error' : undefined}
                    className={flow.input}
                  />
                </label>
                {pastSignBy && (
                  <p id="sign-by-error" role="alert" className={flow.error}>
                    Pick today or a later date.
                  </p>
                )}
                {signBy && (
                  <button type="button" onClick={() => changeSignBy('')} className={cn(textButton, '-ml-2.5 text-gather-accent')}>
                    Remove the deadline
                  </button>
                )}
              </div>,
            )}
            {section(
              'link',
              'Who can sign',
              group.isOpen ? 'Anyone with the link' : 'You approve each card',
              <Toggle
                label="Anyone with the link can sign"
                hint={group.isOpen ? 'Cards appear as soon as they’re signed.' : 'You approve each new card first.'}
                checked={!!group.isOpen}
                onChange={async (isOpen) => {
                  if (await save(update({ isOpen }))) setGroup((g) => ({ ...g, isOpen }))
                }}
              />,
            )}
            {section(
              'remind',
              'Reminders',
              group.autoNudgeEnabled ? '3 days and 1 day before' : 'Off',
              <Toggle
                label="Automatic reminders"
                hint="Sent 3 days and 1 day before the last day to sign."
                checked={!!group.autoNudgeEnabled}
                onChange={async (enabled) => {
                  if (await save(() => toggleAutoNudge({ data: { groupId, enabled } }))) {
                    setGroup((g) => ({ ...g, autoNudgeEnabled: enabled }))
                  }
                }}
              />,
            )}
            {section(
              'gift',
              'Gift',
              GIFT_MODE_LABELS[giftMode],
              <GiftStep
                mode={giftMode}
                onMode={(mode) => (mode !== 'collective' && pledged > 0 ? setDroppingPledges(mode) : changeGiftMode(mode))}
                box={giftBox}
                onBox={(patch) => {
                  const next = { ...giftBox, ...patch }
                  setGiftBox(next)
                  saveGift(giftMode, next)
                }}
              />,
            )}
            {section(
              'design',
              'Design',
              cover.photoUrl ? 'Your photo' : (data.coverOptions.designs.find((d) => d.id === cover.designId)?.name ?? 'Plain'),
              <>
                <div className="w-[200px] self-center">
                  <NodCover
                    occasion={occasion}
                    cover={shownCover}
                    recipientName={name ?? ''}
                    title={group.title}
                    line={group.description}
                    giftTag={giftMode === 'collective' ? giftLabel(giftBox.items) : null}
                  />
                </div>
                <NodDesigner options={data.coverOptions} choice={cover} onChange={changeCover} />
              </>,
            )}
            {section(
              'send',
              name ? `Send to ${name}` : 'Send to',
              (emailBad ? '' : email.trim()) || phone.trim() || 'No contact yet',
              <>
                <div className="flex flex-col gap-2">
                  <label className={flow.label}>
                    Email
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        const value = e.target.value.trim()
                        if (value && !isEmail(value)) cancel('email')
                        else later('email', update({ recipientEmail: value }))
                      }}
                      placeholder="Their email"
                      maxLength={255}
                      aria-invalid={emailBad}
                      aria-describedby={emailBad ? 'email-hint' : undefined}
                      className={flow.input}
                    />
                  </label>
                  {emailBad && (
                    <p id="email-hint" className="text-body text-muted-foreground">
                      Saves once it’s a full email address.
                    </p>
                  )}
                </div>
                <label className={flow.label}>
                  WhatsApp number
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value)
                      later('phone', update({ recipientPhone: e.target.value.trim() }))
                    }}
                    placeholder="Their number"
                    maxLength={30}
                    className={flow.input}
                  />
                </label>
                <p className="text-body-lg text-muted-foreground">Nothing goes to {name ?? 'them'} until you send it.</p>
              </>,
            )}
          </>
        )}
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className={cn(textButton, '-ml-2.5 mt-3 self-start text-destructive-strong')}
        >
          Delete this nod
        </button>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent className="flex max-w-[440px] flex-col gap-5 rounded-3xl p-7">
          <div className="flex flex-col gap-2">
            <DialogTitle className="text-title-lg">Delete this nod?</DialogTitle>
            <DialogDescription className="text-body-lg">
              This removes the nod and every message on it. It can’t be undone.
            </DialogDescription>
          </div>
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={() => setDeleting(false)} className={flow.primary}>
              Keep it
            </button>
            <button
              type="button"
              disabled={status === 'saving'}
              onClick={async () => {
                if (await save(() => deleteGroupNod({ data: groupId }))) navigate({ to: '/groups' })
                else setDeleting(false)
              }}
              className={cn(flow.neutral, 'text-destructive-strong')}
            >
              Delete the nod
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={droppingPledges !== null} onOpenChange={() => setDroppingPledges(null)}>
        <DialogContent className="flex max-w-[440px] flex-col gap-5 rounded-3xl p-7">
          <div className="flex flex-col gap-2">
            <DialogTitle className="text-title-lg">Clear the pledges?</DialogTitle>
            <DialogDescription className="text-body-lg">
              People have pledged {formatPrice(String(pledged), 'NGN')}. Changing how you give clears that.
            </DialogDescription>
          </div>
          <div className="flex flex-col gap-2.5">
            <button type="button" onClick={() => setDroppingPledges(null)} className={flow.primary}>
              Keep chipping in
            </button>
            <button
              type="button"
              onClick={() => {
                changeGiftMode(droppingPledges!)
                setPledged(0)
                setDroppingPledges(null)
              }}
              className={cn(flow.neutral, 'text-destructive-strong')}
            >
              Clear and change
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (next: boolean) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <p className="text-body-lg font-semibold">{label}</p>
        <p className="text-body text-muted-foreground">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          await onChange(!checked)
          setBusy(false)
        }}
        className="flex h-11 w-13 shrink-0 cursor-pointer items-center"
      >
        <span className={cn('block h-7.5 w-13 rounded-full p-[3px] transition-colors', checked ? 'bg-gather-accent' : 'bg-muted-foreground/70')}>
          <span className={cn('block size-6 rounded-full bg-white transition-transform', checked && 'translate-x-5.5')} />
        </span>
      </button>
    </div>
  )
}
