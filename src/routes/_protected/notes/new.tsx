import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown } from 'lucide-react'
import { getActiveAssets } from '@/lib/assets.functions'
import { Button } from '@/components/ui/button'
import { GiftStoreModal } from '@/components/shop/gift-store-modal'
import { GiftTab } from '@/components/shop/gift-tab'
import { RecipientTab } from '@/components/notes/recipient-tab'
import { cn } from '@/lib/utils'
import type { GiftItem } from '@/lib/gift-cart.types'
import {
  EMPTY_RECIPIENT,
  type RecipientDetails,
  type DeliveryAddress,
} from '@/lib/recipient.types'

export const Route = createFileRoute('/_protected/notes/new')({
  loader: () => getActiveAssets(),
  component: NewNotePage,
})

type NoteTab = 'message' | 'recipient' | 'gift'

const NOTE_TABS: { label: string; value: NoteTab }[] = [
  { label: 'Your message', value: 'message' },
  { label: 'Recipient details', value: 'recipient' },
  { label: 'Add a gift', value: 'gift' },
]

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

function NewNotePage() {
  const { backgrounds, swatches, fonts: fontList } = Route.useLoaderData()

  const [activeTab, setActiveTab] = useState<NoteTab>('message')
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState('')
  const [selectedBg, setSelectedBg] = useState<Background | null>(null)
  const [selectedSwatch, setSelectedSwatch] = useState<Swatch | null>(null)
  const [selectedFont, setSelectedFont] = useState<AppFont | null>(null)

  const [bgDropdownOpen, setBgDropdownOpen] = useState(false)
  const [swatchDropdownOpen, setSwatchDropdownOpen] = useState(false)
  const [fontMenuOpen, setFontMenuOpen] = useState(false)

  const [bgCategory, setBgCategory] = useState<AssetCategory>('solid_color')
  const [swatchCategory, setSwatchCategory] = useState<AssetCategory>('solid_color')
  const [giftStoreOpen, setGiftStoreOpen] = useState(false)
  const [giftItems, setGiftItems] = useState<GiftItem[]>([])
  const [recipient, setRecipient] = useState<RecipientDetails>(EMPTY_RECIPIENT)

  const handleRecipientChange = (update: Partial<RecipientDetails>) => {
    setRecipient((prev) => ({ ...prev, ...update }))
  }

  const handleAddressChange = (update: Partial<DeliveryAddress>) => {
    setRecipient((prev) => ({
      ...prev,
      deliveryAddress: { ...prev.deliveryAddress, ...update },
    }))
  }

  const handleAddGiftItem = (item: GiftItem) => {
    setGiftItems((prev) => {
      const existing = prev.find(
        (i) => i.productId === item.productId && i.variantId === item.variantId,
      )
      if (existing) {
        return prev.map((i) =>
          i.id === existing.id ? { ...i, quantity: i.quantity + 1 } : i,
        )
      }
      return [...prev, item]
    })
  }

  const handleRemoveGiftItem = (id: string) => {
    setGiftItems((prev) => prev.filter((i) => i.id !== id))
  }

  const handleUpdateGiftItemQuantity = (id: string, quantity: number) => {
    if (quantity <= 0) {
      setGiftItems((prev) => prev.filter((i) => i.id !== id))
      return
    }
    setGiftItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity } : i)),
    )
  }

  useEffect(() => {
    fontList.forEach((f) => {
      const id = `font-${f.id}`
      if (document.getElementById(id)) return

      if (f.fileUrl.startsWith('google:')) {
        const family = f.fileUrl.slice('google:'.length)
        const link = document.createElement('link')
        link.id = id
        link.rel = 'stylesheet'
        link.href = `https://fonts.googleapis.com/css2?family=${family}:wght@300;400;500;600;700&display=swap`
        document.head.appendChild(link)
      } else {
        const style = document.createElement('style')
        style.id = id
        style.textContent = `@font-face { font-family: '${f.familyName}'; src: url('${f.fileUrl}'); font-display: swap; }`
        document.head.appendChild(style)
      }
    })
  }, [fontList])

  const recipientValid =
    recipient.recipientName.trim().length > 0 &&
    (!recipient.sendPhysicalCopy ||
      (recipient.phoneNumber.trim().length > 0 &&
        recipient.deliveryAddress.streetAddress.trim().length > 0 &&
        recipient.deliveryAddress.city.trim().length > 0 &&
        recipient.deliveryAddress.state.trim().length > 0 &&
        recipient.deliveryAddress.country.trim().length > 0 &&
        recipient.physicalType !== null))

  const canSend = message.trim().length > 0 && recipientValid

  const bgStyle: React.CSSProperties = selectedBg
    ? selectedBg.colorHex
      ? { backgroundColor: selectedBg.colorHex }
      : { backgroundImage: `url(${selectedBg.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundColor: DEFAULT_BG_COLOR }

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Sub-header */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-6">
        <div className="flex items-center gap-4">
          <Link to="/dashboard">
            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-medium"
            >
              <ArrowLeft className="size-3.5" />
              Go back
            </Button>
          </Link>

          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Send a new note
            {recipient.recipientName.trim() && (
              <span className="text-muted-foreground"> to {recipient.recipientName.trim()}</span>
            )}
          </h1>
        </div>

        <Button
          variant={canSend ? 'brand' : 'outline'}
          size="sm"
          disabled={!canSend}
          className={cn(
            'h-9 rounded-full px-5 text-sm font-medium',
            !canSend && 'cursor-default opacity-60',
          )}
        >
          Send now
        </Button>
      </div>

      {/* Two-column layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left pane — form */}
        <div className="flex w-[44%] shrink-0 flex-col overflow-y-auto px-8 py-7">
          {/* Tab control */}
          <div className="inline-flex items-center gap-1 self-start">
            {NOTE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={cn(
                  'rounded-full px-5 py-1.5 text-sm font-medium transition-all',
                  activeTab === tab.value
                    ? 'border border-border bg-white text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'message' && (
            <MessageTab
              message={message}
              summary={summary}
              onMessageChange={setMessage}
              onSummaryChange={setSummary}
            />
          )}
          {activeTab === 'recipient' && (
            <RecipientTab
              recipient={recipient}
              onChange={handleRecipientChange}
              onAddressChange={handleAddressChange}
            />
          )}
          {activeTab === 'gift' && (
            <GiftTab
              items={giftItems}
              onBrowse={() => setGiftStoreOpen(true)}
              onRemoveItem={handleRemoveGiftItem}
              onUpdateQuantity={handleUpdateGiftItemQuantity}
            />
          )}
          {giftStoreOpen && (
            <GiftStoreModal
              onClose={() => setGiftStoreOpen(false)}
              onAddItem={handleAddGiftItem}
              giftItems={giftItems}
            />
          )}
        </div>

        {/* Right pane — live preview */}
        <div className="flex flex-1 items-center justify-center overflow-hidden bg-muted/40 p-5">
          <div
            className="flex h-full w-full max-w-2xl flex-col overflow-y-auto rounded-2xl transition-colors duration-300"
            style={bgStyle}
          >
          {/* Customization toolbar */}
          <div className="mb-0 flex items-center gap-2 p-3">
            <div className="flex items-center gap-1.5 rounded-full border border-white/40 bg-white/90 px-2 py-1.5 shadow-sm backdrop-blur-sm">
            <ToolbarAvatarDropdown
              selected={selectedBg}
              fallbackColor={DEFAULT_BG_COLOR}
              open={bgDropdownOpen}
              onToggle={() => {
                setBgDropdownOpen((o) => !o)
                setSwatchDropdownOpen(false)
                setFontMenuOpen(false)
              }}
              onClose={() => setBgDropdownOpen(false)}
              renderAvatar={(bg) =>
                bg?.fileUrl ? (
                  <img src={bg.fileUrl} alt={bg.name} className="h-full w-full object-cover" />
                ) : (
                  <span
                    className="block h-full w-full"
                    style={{ backgroundColor: bg?.colorHex ?? DEFAULT_BG_COLOR }}
                  />
                )
              }
              renderDropdown={() => (
                <AssetCategoryGrid
                  category={bgCategory}
                  onCategoryChange={setBgCategory}
                  items={backgrounds.filter((b) => b.type === bgCategory)}
                  selectedId={selectedBg?.id ?? null}
                  onSelect={(bg) => {
                    setSelectedBg(bg as Background)
                    setBgDropdownOpen(false)
                  }}
                  renderItem={(bg) =>
                    (bg as Background).colorHex ? (
                      <span
                        className="block h-full w-full rounded-full"
                        style={{ backgroundColor: (bg as Background).colorHex! }}
                      />
                    ) : (
                      <img
                        src={(bg as Background).fileUrl ?? ''}
                        alt={(bg as Background).name}
                        className="h-full w-full rounded-lg object-cover"
                      />
                    )
                  }
                  isCircle={(bg) => !!(bg as Background).colorHex}
                />
              )}
            />

            <ToolbarAvatarDropdown
              selected={selectedSwatch}
              fallbackColor="#ffe066"
              open={swatchDropdownOpen}
              onToggle={() => {
                setSwatchDropdownOpen((o) => !o)
                setBgDropdownOpen(false)
                setFontMenuOpen(false)
              }}
              onClose={() => setSwatchDropdownOpen(false)}
              renderAvatar={(sw) =>
                sw?.previewUrl ? (
                  <img src={sw.previewUrl} alt={sw.name} className="h-full w-full object-cover" />
                ) : (
                  <span
                    className="block h-full w-full"
                    style={{ backgroundColor: '#ffe066' }}
                  />
                )
              }
              renderDropdown={() => (
                <div className="grid grid-cols-3 gap-2.5 p-4">
                  {swatches.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => {
                        setSelectedSwatch(sw)
                        setSwatchDropdownOpen(false)
                      }}
                      className={cn(
                        'relative aspect-square overflow-hidden rounded-lg border-2 transition-all',
                        selectedSwatch?.id === sw.id
                          ? 'border-foreground'
                          : 'border-transparent hover:border-foreground/40',
                      )}
                    >
                      {sw.previewUrl ? (
                        <img src={sw.previewUrl} alt={sw.name} className="h-full w-full object-cover" />
                      ) : (
                        <span className="block h-full w-full bg-muted" />
                      )}
                    </button>
                  ))}
                  {swatches.length === 0 && (
                    <p className="col-span-3 py-6 text-center text-xs text-muted-foreground">
                      No paper designs available
                    </p>
                  )}
                </div>
              )}
            />

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setFontMenuOpen((o) => !o)
                  setBgDropdownOpen(false)
                  setSwatchDropdownOpen(false)
                }}
                className="flex items-center gap-1.5 rounded-full border border-border/60 bg-transparent px-3 py-1 transition-colors hover:bg-white/20"
              >
                <span className="max-w-[110px] truncate text-xs font-medium text-foreground">
                  {selectedFont?.name ?? 'Font'}
                </span>
                <ChevronDown className="size-3 text-muted-foreground" />
              </button>

              {fontMenuOpen && (
                <FontDropdown
                  fonts={fontList}
                  selectedId={selectedFont?.id ?? null}
                  onSelect={(f) => {
                    setSelectedFont(f)
                    setFontMenuOpen(false)
                  }}
                  onClose={() => setFontMenuOpen(false)}
                />
              )}
            </div>
            </div>{/* end pill */}
          </div>{/* end toolbar row */}

          {/* Preview card */}
          <div className="flex justify-center px-6 pb-8 pt-2">
            <div
              className={cn(
                'w-full max-w-[300px] rounded-2xl shadow-md',
                !selectedSwatch && 'bg-[#f7f5f2]',
                message.trim()
                  ? 'p-10'
                  : 'aspect-[3/4] flex flex-col items-center justify-center px-8 py-12',
              )}
              style={{
                ...(selectedFont ? { fontFamily: selectedFont.familyName } : {}),
                ...(selectedSwatch?.previewUrl
                  ? { backgroundImage: `url(${selectedSwatch.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
                  : {}),
              }}
            >
              {message.trim() ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                  {message}
                </p>
              ) : (
                <>
                  <MeditationIllustration />
                  <p className="mt-6 text-sm text-muted-foreground/60">
                    Add a message to display...
                  </p>
                </>
              )}
            </div>
          </div>
          </div>{/* end rounded canvas */}
        </div>
      </div>
    </div>
  )
}

/* ─── Message Tab ─────────────────────────────────────────────────────────── */

function MessageTab({
  message,
  summary,
  onMessageChange,
  onSummaryChange,
}: {
  message: string
  summary: string
  onMessageChange: (v: string) => void
  onSummaryChange: (v: string) => void
}) {
  return (
    <div className="mt-5 rounded-2xl border border-border bg-white p-5">
      <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-foreground">
          Write your message
        </label>
        <span className="text-xs tabular-nums text-muted-foreground">
          {message.length}/3000 characters used
        </span>
      </div>
      <textarea
        value={message}
        onChange={(e) => onMessageChange(e.target.value)}
        maxLength={3000}
        placeholder="Enter your message"
        rows={10}
        className="mt-3 w-full resize-none rounded-lg border border-border bg-transparent p-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
      />

      <div className="mt-4 border-t border-border pt-4">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-foreground">
            Summarize in few words
          </label>
          <span className="text-xs tabular-nums text-muted-foreground">
            {summary.length}/70 characters used
          </span>
        </div>
        <input
          type="text"
          value={summary}
          onChange={(e) => onSummaryChange(e.target.value)}
          maxLength={70}
          placeholder="e.g You are an amazing person!"
          className="mt-2 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>
    </div>
  )
}


/* ─── Customization Controls ──────────────────────────────────────────────── */

function useClickOutside(ref: React.RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [ref, onClose])
}

function ToolbarAvatarDropdown<T extends { id: string }>({
  selected,
  fallbackColor,
  open,
  onToggle,
  onClose,
  renderAvatar,
  renderDropdown,
}: {
  selected: T | null
  fallbackColor: string
  open: boolean
  onToggle: () => void
  onClose: () => void
  renderAvatar: (item: T | null) => React.ReactNode
  renderDropdown: () => React.ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, onClose)

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1"
      >
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 transition-all',
            open ? 'border-foreground' : 'border-foreground/20 hover:border-foreground/40',
          )}
        >
          {renderAvatar(selected)}
        </span>
        <ChevronDown className="size-3 text-muted-foreground" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 w-[360px] overflow-hidden rounded-2xl border border-border bg-white shadow-lg">
          {renderDropdown()}
        </div>
      )}
    </div>
  )
}

function AssetCategoryGrid({
  category,
  onCategoryChange,
  items,
  selectedId,
  onSelect,
  renderItem,
  isCircle,
}: {
  category: AssetCategory
  onCategoryChange: (c: AssetCategory) => void
  items: { id: string }[]
  selectedId: string | null
  onSelect: (item: { id: string }) => void
  renderItem: (item: { id: string }) => React.ReactNode
  isCircle: (item: { id: string }) => boolean
}) {
  const circle = items.length > 0 && isCircle(items[0]!)

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-1.5">
        {ASSET_CATEGORIES.map((cat) => (
          <button
            key={cat.value}
            type="button"
            onClick={() => onCategoryChange(cat.value)}
            className={cn(
              'whitespace-nowrap rounded-full px-3.5 py-1 text-xs font-medium transition-all',
              category === cat.value
                ? 'border border-brand text-brand'
                : 'border border-transparent text-foreground hover:bg-muted',
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      <div
        className={cn(
          'grid max-h-[320px] gap-2.5 overflow-y-auto',
          circle ? 'grid-cols-5' : 'grid-cols-3',
        )}
      >
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            className={cn(
              'relative overflow-hidden transition-all',
              circle
                ? cn(
                    'aspect-square rounded-full border-2',
                    selectedId === item.id
                      ? 'border-foreground'
                      : 'border-transparent hover:border-foreground/40',
                  )
                : cn(
                    'aspect-square rounded-lg border-2',
                    selectedId === item.id
                      ? 'border-foreground'
                      : 'border-transparent hover:border-foreground/40',
                  ),
            )}
          >
            {renderItem(item)}
          </button>
        ))}
      </div>

      {items.length === 0 && (
        <p className="py-6 text-center text-xs text-muted-foreground">
          No items in this category
        </p>
      )}
    </div>
  )
}

function FontDropdown({
  fonts,
  selectedId,
  onSelect,
  onClose,
}: {
  fonts: AppFont[]
  selectedId: string | null
  onSelect: (f: AppFont | null) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, onClose)

  return (
    <div
      ref={ref}
      className="absolute left-0 top-full z-20 mt-1.5 min-w-[200px] overflow-hidden rounded-xl border border-border bg-white shadow-md"
    >
      <button
        type="button"
        onClick={() => onSelect(null)}
        className="w-full px-4 py-2.5 text-left text-sm text-muted-foreground hover:bg-muted"
      >
        Default
      </button>
      {fonts.map((f) => (
        <button
          key={f.id}
          type="button"
          onClick={() => onSelect(f)}
          className={cn(
            'w-full px-4 py-2.5 text-left text-sm hover:bg-muted',
            selectedId === f.id && 'bg-muted font-medium',
          )}
          style={{ fontFamily: f.familyName }}
        >
          {f.name}
        </button>
      ))}
    </div>
  )
}

/* ─── Meditation Illustration ─────────────────────────────────────────────── */

function MeditationIllustration() {
  const hairFill = '#3d3d3d'
  const ink = '#8c8c8c'
  const pinkStripe = '#e8a0a0'
  const grayStripe = '#c8c8c8'
  const skin = '#f5dcc8'

  return (
    <svg
      viewBox="0 0 260 245"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-48 w-48"
      aria-hidden="true"
    >
      {/* Hair — large flowing blob extending right */}
      <path
        d="M 105 78 Q 116 46 132 49 Q 160 40 192 68 Q 218 88 212 122 Q 206 152 190 160 Q 174 168 160 152 Q 150 142 148 126 Q 140 114 130 110 Q 116 106 108 112 Q 100 112 100 96 Q 100 84 105 78 Z"
        fill={hairFill}
      />

      {/* Head */}
      <circle cx="129" cy="84" r="26" fill={skin} stroke={ink} strokeWidth="1.5" />

      {/* Closed eyes — downward arcs (calm/meditative) */}
      <path d="M 116 84 Q 121 80 126 84" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />
      <path d="M 132 84 Q 137 80 142 84" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />

      {/* Serene smile */}
      <path d="M 120 92 Q 129 97 138 92" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />

      {/* Torso body */}
      <path
        d="M 96 112 Q 95 175 130 178 Q 165 175 164 112 Q 148 108 130 108 Q 112 108 96 112 Z"
        fill="white"
        stroke={ink}
        strokeWidth="1.5"
      />

      {/* Shirt stripes (horizontal ellipses) */}
      <ellipse cx="130" cy="120" rx="29" ry="3.5" fill={grayStripe} />
      <ellipse cx="130" cy="130" rx="30" ry="3.5" fill={pinkStripe} />
      <ellipse cx="130" cy="140" rx="30" ry="3.5" fill={grayStripe} />
      <ellipse cx="130" cy="150" rx="29" ry="3.5" fill={pinkStripe} />
      <ellipse cx="130" cy="160" rx="27" ry="3.5" fill={grayStripe} />
      <ellipse cx="130" cy="170" rx="23" ry="3" fill={pinkStripe} />

      {/* Left arm — raised upward */}
      <path d="M 97 126 Q 75 116 58 92" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Left hand — mudra (ring + fingers) */}
      <circle cx="52" cy="86" r="7" stroke={ink} strokeWidth="2" fill="none" />
      <line x1="46" y1="79" x2="44" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="52" y1="78" x2="51" y2="71" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="58" y1="79" x2="60" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />

      {/* Right arm — raised upward */}
      <path d="M 163 126 Q 185 116 202 92" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Right hand — mudra (ring + fingers) */}
      <circle cx="208" cy="86" r="7" stroke={ink} strokeWidth="2" fill="none" />
      <line x1="202" y1="79" x2="200" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="208" y1="78" x2="207" y2="71" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />
      <line x1="214" y1="79" x2="216" y2="72" stroke={ink} strokeWidth="1.5" strokeLinecap="round" />

      {/* Left leg — lotus position */}
      <path d="M 97 176 Q 72 200 92 220 Q 110 228 130 222" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Right leg — lotus position */}
      <path d="M 163 176 Q 188 200 168 220 Q 150 228 130 222" stroke={ink} strokeWidth="2.5" strokeLinecap="round" fill="none" />
    </svg>
  )
}

