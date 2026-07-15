import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState, useRef } from 'react'
import { Send, ChevronDown } from 'lucide-react'
import { getActiveAssets } from '@/lib/assets.functions'
import { getWorkspaceMembers } from '@/lib/workspace-members.functions'
import { saveWorkspaceNod } from '@/lib/workspace-nods.functions'
import { listValues } from '@/lib/workspace-values.functions'
import { getMyPoints } from '@/lib/workspace-points.functions'
import { MemberPicker } from '@/components/workspace/member-picker'
import type { PickableMember } from '@/components/workspace/member-picker'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type Background = Awaited<ReturnType<typeof getActiveAssets>>['backgrounds'][number]
type Swatch = Awaited<ReturnType<typeof getActiveAssets>>['swatches'][number]
type AppFont = Awaited<ReturnType<typeof getActiveAssets>>['fonts'][number]

const DEFAULT_BG_COLOR = '#fde8da'

const ASSET_CATEGORIES = [
  { label: 'Solid', value: 'solid_color' },
  { label: 'Abstract', value: 'abstract' },
  { label: 'Textures', value: 'texture' },
  { label: 'Water palette', value: 'softwash' },
] as const

type AssetCategory = (typeof ASSET_CATEGORIES)[number]['value']

export const Route = createFileRoute(
  '/_protected/workspace/$slug/nods/new',
)({
  loader: async ({ params }) => {
    const [assets, members, values, points] = await Promise.all([
      getActiveAssets(),
      getWorkspaceMembers({ data: { slug: params.slug } }),
      listValues({ data: { slug: params.slug, activeOnly: true } }),
      getMyPoints({ data: { slug: params.slug } }),
    ])
    return { ...assets, members, values, points }
  },
  component: WorkspaceNewNotePage,
})

function WorkspaceNewNotePage() {
  const { backgrounds, swatches, fonts: fontList, members, values, points } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const { user } = Route.useRouteContext()
  const navigate = useNavigate()

  const [recipient, setRecipient] = useState<PickableMember | null>(null)
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState('')
  const [selectedBg, setSelectedBg] = useState<Background | null>(null)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(null)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(null)
  const [bgDropdownOpen, setBgDropdownOpen] = useState(false)
  const [bgCategory, setBgCategory] = useState<AssetCategory>('solid_color')
  const [selectedValueIds, setSelectedValueIds] = useState<string[]>([])
  const [pointsToSend, setPointsToSend] = useState(0)
  const [sending, setSending] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const bgDropdownRef = useRef<HTMLDivElement>(null)

  const bgColor = selectedBg?.colorHex ?? DEFAULT_BG_COLOR
  const fontFamily = selectedFont?.familyName ?? 'inherit'

  const filteredBgs = backgrounds.filter((b) => b.type === bgCategory)

  const canSend = message.replace(/<[^>]*>/g, '').trim().length > 0 && !!recipient

  async function handleSubmit(publish: boolean) {
    if (!recipient) return
    if (publish && !canSend) return

    const setter = publish ? setSending : setSaving
    setter(true)
    setError(null)

    try {
      await saveWorkspaceNod({
        data: {
          slug,
          recipientUserId: recipient.userId,
          messageBody: message,
          summary: summary.trim(),
          customization: {
            backgroundId: selectedBg?.id,
            swatchId: selectedSwatch?.id,
            fontId: selectedFont?.id,
          },
          valueIds: selectedValueIds.length ? selectedValueIds : undefined,
          pointsToSend: pointsToSend > 0 ? pointsToSend : undefined,
          publish,
        },
      })
      navigate({
        to: '/workspace/$slug/feed',
        params: { slug },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setter(false)
    }
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left: Form */}
      <div className="flex flex-1 flex-col overflow-y-auto px-6 py-8">
        <h1 className="mb-6 font-heading text-xl font-normal text-foreground">
          Send a Nod
        </h1>

        {/* Recipient */}
        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            To
          </label>
          <MemberPicker
            members={members}
            currentUserId={user.id}
            selected={recipient}
            onSelect={setRecipient}
          />
        </div>

        {/* Summary */}
        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Title{' '}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="e.g. Thank you for your help"
            maxLength={150}
            className="w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
          />
        </div>

        {/* Message */}
        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Message
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write your appreciation nod…"
            rows={8}
            maxLength={30000}
            className="w-full resize-none rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
          />
        </div>

        {/* Value tags */}
        {values.length > 0 && (
          <div className="mb-5">
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Values{' '}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {values.map((v) => {
                const selected = selectedValueIds.includes(v.id)
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() =>
                      setSelectedValueIds((prev) =>
                        selected
                          ? prev.filter((id) => id !== v.id)
                          : prev.length < 5
                            ? [...prev, v.id]
                            : prev,
                      )
                    }
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                      selected
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-border text-muted-foreground hover:border-brand/50 hover:text-foreground',
                    )}
                  >
                    {v.emoji && <span>{v.emoji}</span>}
                    {v.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Points */}
        {points.recognitionMode !== 'cash' && points.monthlyAllowance > 0 && (
          <div className="mb-5">
            <label className="mb-1.5 block text-sm font-medium text-foreground">
              Points{' '}
              <span className="font-normal text-muted-foreground">
                ({points.allowanceRemaining} of {points.monthlyAllowance} remaining)
              </span>
            </label>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={0}
                max={Math.min(points.allowanceRemaining, 100)}
                value={pointsToSend}
                onChange={(e) => setPointsToSend(Number(e.target.value))}
                className="h-2 flex-1 cursor-pointer appearance-none rounded-full bg-border accent-brand"
              />
              <span className="w-12 text-right text-sm font-semibold tabular-nums text-foreground">
                {pointsToSend} pt
              </span>
            </div>
          </div>
        )}

        {/* Customization toolbar */}
        <div className="mb-6 flex items-center gap-2">
          {/* Background picker */}
          <div className="relative" ref={bgDropdownRef}>
            <button
              type="button"
              onClick={() => setBgDropdownOpen(!bgDropdownOpen)}
              className="flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <span
                className="size-4 rounded border border-border"
                style={{ background: bgColor }}
              />
              Background
              <ChevronDown className="size-3" />
            </button>

            {bgDropdownOpen && (
              <div className="absolute left-0 top-full z-20 mt-1 w-72 rounded-lg border border-border bg-card p-3 shadow-lg">
                <div className="mb-2 flex gap-1">
                  {ASSET_CATEGORIES.map((cat) => (
                    <button
                      key={cat.value}
                      type="button"
                      onClick={() => setBgCategory(cat.value)}
                      className={cn(
                        'rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                        bgCategory === cat.value
                          ? 'bg-brand/10 text-brand'
                          : 'text-muted-foreground hover:bg-muted',
                      )}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <div className="grid max-h-40 grid-cols-6 gap-1.5 overflow-y-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBg(null)
                      setBgDropdownOpen(false)
                    }}
                    className={cn(
                      'size-9 rounded-md border-2',
                      !selectedBg ? 'border-brand' : 'border-transparent',
                    )}
                    style={{ background: DEFAULT_BG_COLOR }}
                  />
                  {filteredBgs.map((bg) => (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => {
                        setSelectedBg(bg)
                        setBgDropdownOpen(false)
                      }}
                      className={cn(
                        'size-9 rounded-md border-2',
                        selectedBg?.id === bg.id ? 'border-brand' : 'border-transparent',
                      )}
                      style={{
                        background: bg.colorHex ?? undefined,
                        backgroundImage: bg.fileUrl ? `url(${bg.fileUrl})` : undefined,
                        backgroundSize: 'cover',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Swatch picker */}
          <div className="flex items-center gap-1 rounded-md border border-border px-1.5 py-1">
            {swatches.slice(0, 8).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() =>
                  setSelectedSwatch(selectedSwatch?.id === s.id ? null : s)
                }
                className={cn(
                  'size-5 rounded-full border',
                  selectedSwatch?.id === s.id
                    ? 'border-brand ring-1 ring-brand'
                    : 'border-border',
                )}
                style={{
                  background: s.previewUrl
                    ? `url(${s.previewUrl}) center/cover`
                    : '#1c1917',
                }}
              />
            ))}
          </div>

          {/* Font picker */}
          <select
            value={selectedFont?.id ?? ''}
            onChange={(e) => {
              const f = fontList.find((f) => f.id === e.target.value) ?? null
              setSelectedFont(f)
            }}
            className="rounded-md border border-border bg-transparent px-2 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-border"
          >
            <option value="">Default font</option>
            {fontList.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        {/* Error */}
        {error && (
          <p className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          <Button
            onClick={() => handleSubmit(true)}
            disabled={!canSend || sending || saving}
            className="gap-1.5"
          >
            <Send className="size-4" />
            {sending ? 'Sending…' : 'Send Nod'}
          </Button>
          <Button
            variant="outline"
            onClick={() => handleSubmit(false)}
            disabled={sending || saving || !recipient}
          >
            {saving ? 'Saving…' : 'Save Draft'}
          </Button>
        </div>
      </div>

      {/* Right: Preview */}
      <div className="hidden w-96 shrink-0 border-l border-border bg-muted/30 p-8 lg:block">
        <Label variant="overline" className="mb-4 text-muted-foreground/70">
          Preview
        </Label>
        <div
          className="overflow-hidden rounded-2xl shadow-sm"
          style={{
            background: selectedBg?.fileUrl
              ? `url(${selectedBg.fileUrl}) center/cover`
              : bgColor,
            minHeight: 320,
          }}
        >
          <div className="flex min-h-[320px] flex-col items-center justify-center px-8 py-10">
            {recipient && (
              <p className="mb-3 text-xs font-medium text-foreground/60">
                For{' '}
                <span className="font-semibold text-foreground">
                  {recipient.userName ?? recipient.userEmail}
                </span>
              </p>
            )}
            <div
              className={cn(
                'w-full max-w-[280px] rounded-2xl p-8 shadow-md',
                !selectedSwatch && 'bg-[#f7f5f2]',
              )}
              style={{
                ...(selectedFont ? { fontFamily } : {}),
                ...(selectedSwatch?.previewUrl
                  ? {
                      backgroundImage: `url(${selectedSwatch.previewUrl})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : {}),
              }}
            >
              {summary && (
                <p className="mb-2 text-sm font-bold leading-tight text-foreground">
                  {summary}
                </p>
              )}
              <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                {message || 'Your message will appear here…'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
