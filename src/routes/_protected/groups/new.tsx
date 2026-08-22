import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { ArrowLeft, Heart, Phone, ChevronDown, ChevronUp } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { createGroupNod } from '@/lib/group-nods.functions'
import { OCCASIONS, getOccasion, type OccasionKey } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

export const Route = createFileRoute('/_protected/groups/new')({
  component: CreateGroupNotePage,
})

const DESCRIPTION_MAX = 100

function CreateGroupNotePage() {
  const navigate = useNavigate()

  // Occasion + recipient (the hero)
  const [occasion, setOccasion] = useState<OccasionKey | null>(null)
  const [recipientName, setRecipientName] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  // Contact details (secondary, progressive)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [showSocials, setShowSocials] = useState(false)
  const [recipientInstagram, setRecipientInstagram] = useState('')
  const [recipientTwitter, setRecipientTwitter] = useState('')
  const [recipientFacebook, setRecipientFacebook] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const name = recipientName.trim()
  const canCreate = name.length > 0

  const handleOccasionSelect = (key: OccasionKey) => {
    setOccasion(key)
    const occ = getOccasion(key)
    if (occ && recipientName.trim()) {
      const suggested = occ.title(recipientName.trim())
      setTitle(suggested)
    }
  }

  const handleRecipientBlur = () => {
    if (occasion && recipientName.trim() && !title) {
      const occ = getOccasion(occasion)
      if (occ) {
        const suggested = occ.title(recipientName.trim())
        if (suggested) setTitle(suggested)
      }
    }
  }

  const handleCreate = async () => {
    if (!recipientName.trim() || submitting) return
    setError(null)
    setSubmitting(true)

    try {
      const result = await createGroupNod({
        data: {
          title: title.trim() || recipientName.trim(),
          description: description.trim() || undefined,
          occasion: occasion ?? undefined,
          recipientName: recipientName.trim(),
          recipientEmail: recipientEmail.trim() || undefined,
          recipientPhone: recipientPhone.trim() || undefined,
          recipientInstagram: recipientInstagram.trim() || undefined,
          recipientTwitter: recipientTwitter.trim() || undefined,
          recipientFacebook: recipientFacebook.trim() || undefined,
        },
      })

      navigate({ to: '/groups/$groupId/gift', params: { groupId: result.groupId } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group nod')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="gathering-surface min-h-screen"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      {/* Header */}
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        <Link to="/groups">
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Go back</span>
          </Button>
        </Link>
        <h1 className="font-heading text-lg font-normal tracking-tight text-[var(--gather-ink)] md:text-xl">
          Start a gathering
        </h1>
      </header>

      {error && (
        <div className="border-b border-destructive/20 bg-destructive/5 px-4 py-2 text-center text-xs text-destructive">
          {error}
        </div>
      )}

      <div className="mx-auto grid w-full max-w-5xl gap-8 px-4 pb-16 pt-8 md:pt-12 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* --- Left: the form --- */}
        <div className="order-2 space-y-9 lg:order-1">
          {/* --- Occasion: lights the room --- */}
          <section className="space-y-4">
            <div>
              <h2 className="font-heading text-2xl tracking-tight text-[var(--gather-ink)]">
                What are we getting together for?
              </h2>
              <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
                Pick an occasion. It sets the mood of the room.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {OCCASIONS.map((occ) => (
                <button
                  key={occ.key}
                  type="button"
                  onClick={() => handleOccasionSelect(occ.key)}
                  className={cn(
                    'group flex flex-col items-center gap-2 rounded-2xl border px-4 py-4 text-xs font-medium transition-all',
                    occasion === occ.key
                      ? 'border-[var(--gather-accent)] bg-[var(--gather-card)] text-[var(--gather-ink)] shadow-[0_4px_16px_rgba(30,26,23,0.08)] ring-1 ring-[var(--gather-accent)]/40'
                      : 'border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 text-[var(--gather-ink-soft)] hover:border-[var(--gather-accent)]/50 hover:bg-[var(--gather-card)]/80',
                  )}
                >
                  <span className="text-xl transition-transform group-hover:scale-110">{occ.emoji}</span>
                  {occ.label}
                </button>
              ))}
            </div>
          </section>

          {/* --- Recipient: who the room is for --- */}
          <section className="space-y-4">
            <div>
              <h2 className="font-heading text-2xl tracking-tight text-[var(--gather-ink)]">
                Who&rsquo;s this for?
              </h2>
              <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
                Everyone will be gathering around their name.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-[var(--gather-ink)]">
                  Their name <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  onBlur={handleRecipientBlur}
                  placeholder="Enter their name"
                  className="mt-2 w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-3 text-base text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-[var(--gather-ink)]">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Happy Birthday, Sarah!"
                  className="mt-2 w-full rounded-xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)] px-3.5 py-2.5 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--gather-accent)]/40"
                />
                <p className="mt-1.5 text-xs text-[var(--gather-ink-soft)]">
                  This is the headline {name || 'they'} will see when they open it.
                </p>
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <label className="text-sm font-medium text-[var(--gather-ink)]">
                    A line for the card
                  </label>
                  <span
                    className={cn(
                      'text-xs tabular-nums',
                      description.length >= DESCRIPTION_MAX
                        ? 'text-[var(--gather-accent)]'
                        : 'text-[var(--gather-ink-soft)]',
                    )}
                  >
                    {description.length}/{DESCRIPTION_MAX}
                  </span>
                </div>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value.slice(0, DESCRIPTION_MAX))}
                  maxLength={DESCRIPTION_MAX}
                  placeholder={`A warm one-liner ${name || 'they'}'ll read on the card`}
                  rows={2}
                  className="mt-2 resize-none rounded-xl border-[var(--gather-seat-dim)] bg-[var(--gather-card)] text-sm text-[var(--gather-ink)]"
                />
                <p className="mt-1.5 text-xs text-[var(--gather-ink-soft)]">
                  Optional — a short note that sits under the headline on their card.
                </p>
              </div>
            </div>
          </section>

          {/* --- Contact (secondary, progressive) --- */}
          <Disclosure
            title="How do we reach them?"
            subtitle={`Where ${name || 'they'}'ll get the finished gathering. You can add this later.`}
          >
            <ContactSection
              recipientEmail={recipientEmail}
              onEmailChange={setRecipientEmail}
              recipientPhone={recipientPhone}
              onPhoneChange={setRecipientPhone}
              showSocials={showSocials}
              onToggleSocials={() => setShowSocials(!showSocials)}
              recipientInstagram={recipientInstagram}
              onInstagramChange={setRecipientInstagram}
              recipientTwitter={recipientTwitter}
              onTwitterChange={setRecipientTwitter}
              recipientFacebook={recipientFacebook}
              onFacebookChange={setRecipientFacebook}
            />
          </Disclosure>

          {/* --- Set the table --- */}
          <div className="space-y-3 border-t border-[var(--gather-seat-dim)] pt-6">
            <p className="text-sm text-[var(--gather-ink-soft)]">
              Next, you&rsquo;ll add a gift (optional), then write the first card.{' '}
              {name ? `Yours goes at the front of ${name}'s table.` : 'Yours goes at the front.'}
            </p>
            <Button
              onClick={handleCreate}
              disabled={!canCreate || submitting}
              className={cn(
                'h-12 w-full rounded-full bg-[var(--gather-accent)] text-sm font-medium text-white hover:bg-[var(--gather-accent)]/90',
                (!canCreate || submitting) && 'cursor-default opacity-60',
              )}
            >
              {submitting ? (
                <>
                  <Spinner size="sm" className="mr-1.5" />
                  Setting the table&hellip;
                </>
              ) : name && name.length <= 24 ? (
                `Set the table for ${name}`
              ) : (
                'Set the table'
              )}
            </Button>
            {!canCreate && (
              <p className="text-center text-xs text-[var(--gather-ink-soft)]">
                Add a name above to get started.
              </p>
            )}
          </div>
        </div>

        {/* --- Right: live "what they'll open" preview --- */}
        <div className="order-1 lg:order-2">
          <div className="lg:sticky lg:top-20">
            <DestinationPreview
              occasion={occasion}
              recipientName={name}
              title={title.trim()}
              description={description.trim()}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// --- Destination preview: a dim look at the sealed envelope the recipient opens ---

function DestinationPreview({
  occasion,
  recipientName,
  title,
  description,
}: {
  occasion: OccasionKey | null
  recipientName: string
  title: string
  description: string
}) {
  const occ = getOccasion(occasion)
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--gather-ink-soft)]">
        What {recipientName || 'they'}&rsquo;ll open
      </p>
      <div
        className="relative overflow-hidden rounded-2xl border border-[var(--gather-seat-dim)] px-6 py-8 text-center"
        style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 left-1/2 h-40 w-[130%] -translate-x-1/2 opacity-70 blur-2xl"
          style={{ background: 'radial-gradient(closest-side, var(--gather-glow), transparent)' }}
        />
        <div className="relative flex flex-col items-center">
          <span className="flex size-11 items-center justify-center rounded-full bg-[var(--gather-accent)]/12">
            <Heart className="size-5 fill-[var(--gather-accent)] text-[var(--gather-accent)]" />
          </span>
          <p className="mt-3 text-[11px] font-medium uppercase tracking-wide text-[var(--gather-accent)]">
            {occ ? `${occ.emoji} ${occ.label}` : 'A gathering for'}
          </p>
          <p className="mt-1 font-heading text-xl tracking-tight text-[var(--gather-ink)]">
            {recipientName || 'Someone special'}
          </p>
          {title && <p className="mt-1 line-clamp-1 text-sm text-[var(--gather-ink-soft)]">{title}</p>}
          {description && (
            <p className="mt-2 line-clamp-2 text-sm text-[var(--gather-ink)]/80">{description}</p>
          )}
          <span className="mt-4 rounded-full bg-[var(--gather-ink)]/8 px-3 py-1 text-[11px] font-medium text-[var(--gather-ink-soft)]">
            Sealed until you send it
          </span>
        </div>
      </div>
    </div>
  )
}

// --- Progressive disclosure for secondary setup ---

function Disclosure({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <section className="rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-3 px-4 py-4 text-left"
      >
        <span className="min-w-0">
          <span className="block text-sm font-medium text-[var(--gather-ink)]">{title}</span>
          {subtitle && (
            <span className="mt-0.5 block truncate text-xs text-[var(--gather-ink-soft)]">{subtitle}</span>
          )}
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-[var(--gather-ink-soft)] transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && <div className="px-4 pb-5">{children}</div>}
    </section>
  )
}

// --- Contact details ---

function ContactSection({
  recipientEmail,
  onEmailChange,
  recipientPhone,
  onPhoneChange,
  showSocials,
  onToggleSocials,
  recipientInstagram,
  onInstagramChange,
  recipientTwitter,
  onTwitterChange,
  recipientFacebook,
  onFacebookChange,
}: {
  recipientEmail: string
  onEmailChange: (v: string) => void
  recipientPhone: string
  onPhoneChange: (v: string) => void
  showSocials: boolean
  onToggleSocials: () => void
  recipientInstagram: string
  onInstagramChange: (v: string) => void
  recipientTwitter: string
  onTwitterChange: (v: string) => void
  recipientFacebook: string
  onFacebookChange: (v: string) => void
}) {
  return (
    <div className="space-y-4">
      <div>
        <label className="text-sm font-medium text-foreground">Email</label>
        <input
          type="email"
          value={recipientEmail}
          onChange={(e) => onEmailChange(e.target.value)}
          placeholder="their@email.com"
          className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      <div>
        <label className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <Phone className="size-3.5 text-muted-foreground" />
          WhatsApp number
        </label>
        <input
          type="tel"
          value={recipientPhone}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="+234 800 000 0000"
          className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      <div className="border-t border-border pt-4">
        <button
          type="button"
          onClick={onToggleSocials}
          className="flex w-full items-center justify-between text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>Social media</span>
          {showSocials ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>

        {showSocials && (
          <div className="mt-3 space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground">Instagram</label>
              <input
                type="text"
                value={recipientInstagram}
                onChange={(e) => onInstagramChange(e.target.value)}
                placeholder="@username"
                className="mt-1 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Twitter / X</label>
              <input
                type="text"
                value={recipientTwitter}
                onChange={(e) => onTwitterChange(e.target.value)}
                placeholder="@username"
                className="mt-1 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Facebook</label>
              <input
                type="text"
                value={recipientFacebook}
                onChange={(e) => onFacebookChange(e.target.value)}
                placeholder="Profile URL or name"
                className="mt-1 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
