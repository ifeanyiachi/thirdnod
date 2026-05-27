import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Plus, Pencil, Trash2, Eye, EyeOff, Upload, Loader2, AlertCircle } from 'lucide-react'
import {
  getAdminContentData,
  upsertAdminAsset, deleteAdminAsset,
  upsertAdminNoteSwatch, deleteAdminNoteSwatch,
  upsertAdminFont, deleteAdminFont,
  upsertAdminTemplate, deleteAdminTemplate,
} from '@/lib/admin.functions'
import { ImageUploader } from '@/components/admin/image-uploader'
import { MultiImageUploader, nameFromFilename, type UploadResult } from '@/components/admin/multi-image-uploader'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/admin/content')({
  loader: () => getAdminContentData(),
  component: ContentPage,
})

// ── Types ─────────────────────────────────────────────────────────────────────

type Asset = Awaited<ReturnType<typeof getAdminContentData>>['assets'][number]
type Swatch = Awaited<ReturnType<typeof getAdminContentData>>['swatches'][number]
type Font = Awaited<ReturnType<typeof getAdminContentData>>['fonts'][number]
type Template = Awaited<ReturnType<typeof getAdminContentData>>['templates'][number]

// ── Page ──────────────────────────────────────────────────────────────────────

function ContentPage() {
  const { assets, swatches, fonts, templates } = Route.useLoaderData()

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Content & Customization
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage backgrounds, note designs, fonts, and templates
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        <Tabs defaultValue="backgrounds">
          <TabsList className="mb-6">
            <TabsTrigger value="backgrounds">
              Backgrounds
              <CountBadge count={assets.length} />
            </TabsTrigger>
            <TabsTrigger value="notes">
              Notes
              <CountBadge count={swatches.length} />
            </TabsTrigger>
            <TabsTrigger value="fonts">
              Fonts
              <CountBadge count={fonts.length} />
            </TabsTrigger>
            <TabsTrigger value="templates">
              Templates
              <CountBadge count={templates.length} />
            </TabsTrigger>
          </TabsList>

          <TabsContent value="backgrounds">
            <AssetSection
              items={assets}
              allowedTypes={['solid_color', 'texture', 'abstract', 'softwash']}
              defaultType="abstract"
              emptyLabel="No backgrounds yet"
            />
          </TabsContent>

          <TabsContent value="notes">
            <NoteSwatchesSection items={swatches} />
          </TabsContent>

          <TabsContent value="fonts">
            <FontsSection items={fonts} />
          </TabsContent>

          <TabsContent value="templates">
            <TemplatesSection items={templates} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

function CountBadge({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
      {count}
    </span>
  )
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function isDuplicateName(
  name: string,
  items: { id: string; name: string }[],
  editId?: string,
): boolean {
  const lower = name.trim().toLowerCase()
  return items.some(
    (i) => i.name.toLowerCase() === lower && i.id !== editId,
  )
}

function deduplicateBulk(
  results: UploadResult[],
  existingNames: string[],
): { unique: UploadResult[]; skipped: number } {
  const seen = new Set(existingNames.map((n) => n.toLowerCase()))
  const unique: UploadResult[] = []
  let skipped = 0
  for (const r of results) {
    const name = nameFromFilename(r.filename).toLowerCase()
    if (seen.has(name)) {
      skipped++
    } else {
      seen.add(name)
      unique.push(r)
    }
  }
  return { unique, skipped }
}

// ── Shared form toggle ────────────────────────────────────────────────────────

function ToggleField({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2">
      <div
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-5 w-9 rounded-full transition-colors',
          checked ? 'bg-foreground' : 'bg-muted-foreground/30',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 h-4 w-4 rounded-full bg-background shadow transition-transform',
            checked ? 'translate-x-4' : 'translate-x-0.5',
          )}
        />
      </div>
      <span className="text-sm text-foreground">{label}</span>
    </label>
  )
}

// ── Assets Section ────────────────────────────────────────────────────────────

type AssetType = 'solid_color' | 'texture' | 'abstract' | 'softwash'

type AssetFormState = {
  name: string
  type: AssetType
  fileUrl: string
  colorHex: string
  isActive: boolean
  displayOrder: number
}

const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  solid_color: 'Solid Color',
  texture: 'Texture',
  abstract: 'Abstract',
  softwash: 'Softwash',
}

function AssetSection({
  items,
  allowedTypes,
  defaultType,
  emptyLabel,
}: {
  items: Asset[]
  allowedTypes: AssetType[]
  defaultType: AssetType
  emptyLabel: string
}) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Asset | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkSkipped, setBulkSkipped] = useState(0)
  const bulkAllowedTypes = allowedTypes.filter((t) => t !== 'solid_color')
  const [bulkType, setBulkType] = useState<AssetType>(
    bulkAllowedTypes[0] ?? defaultType,
  )

  const defaultForm: AssetFormState = {
    name: '',
    type: defaultType,
    fileUrl: '',
    colorHex: '',
    isActive: true,
    displayOrder: 0,
  }

  const [form, setForm] = useState<AssetFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Asset) {
    setForm({
      name: item.name,
      type: item.type as AssetType,
      fileUrl: item.fileUrl ?? '',
      colorHex: item.colorHex ?? '',
      isActive: item.isActive ?? true,
      displayOrder: item.displayOrder ?? 0,
    })
    setEditItem(item)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditItem(null)
    setNameError('')
  }

  async function handleSave() {
    const isSolidColor = form.type === 'solid_color'
    if (!form.name.trim()) return
    if (isSolidColor && !form.colorHex.trim()) return
    if (!isSolidColor && !form.fileUrl.trim()) return

    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('An asset with this name already exists')
      return
    }
    setNameError('')

    setIsPending(true)
    try {
      await upsertAdminAsset({
        data: {
          id: editItem?.id,
          name: form.name,
          type: form.type,
          fileUrl: isSolidColor ? null : form.fileUrl,
          colorHex: form.colorHex || null,
          isActive: form.isActive,
          displayOrder: form.displayOrder,
        },
      })
      await router.invalidate()
      cancel()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminAsset({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  async function handleBulkImport(results: UploadResult[]) {
    const { unique, skipped } = deduplicateBulk(results, items.map((i) => i.name))
    setBulkSkipped(skipped)
    if (unique.length === 0) {
      setIsBulkImporting(false)
      return
    }
    setBulkPending(true)
    try {
      await Promise.allSettled(
        unique.map(({ url, filename }) =>
          upsertAdminAsset({
            data: {
              name: nameFromFilename(filename),
              type: bulkType,
              fileUrl: url,
              colorHex: null,
              isActive: true,
              displayOrder: 0,
            },
          }),
        ),
      )
      await router.invalidate()
      setIsBulkImporting(false)
    } finally {
      setBulkPending(false)
    }
  }

  return (
    <div>
      {isBulkImporting && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Bulk Import</h3>
          {bulkAllowedTypes.length > 1 && (
            <div className="mb-4 space-y-1.5">
              <Label htmlFor="bulk-asset-type">Type</Label>
              <select
                id="bulk-asset-type"
                value={bulkType}
                onChange={(e) => setBulkType(e.target.value as AssetType)}
                className="h-9 w-48 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
              >
                {bulkAllowedTypes.map((t) => (
                  <option key={t} value={t}>
                    {ASSET_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
          )}
          {bulkPending ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Creating assets…</span>
              {bulkSkipped > 0 && (
                <span className="text-xs text-amber-600">
                  {bulkSkipped} skipped — name already exists
                </span>
              )}
            </div>
          ) : (
            <MultiImageUploader
              folder={bulkType === 'texture' ? 'textures' : 'backgrounds'}
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
        </div>
      )}

      {isAdding && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editItem ? 'Edit Asset' : 'Add Asset'}
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="asset-name">Name *</Label>
              <Input
                id="asset-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Soft Coral"
                className={nameError ? 'border-destructive' : ''}
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            {allowedTypes.length > 1 && (
              <div className="space-y-1.5">
                <Label htmlFor="asset-type">Type *</Label>
                <select
                  id="asset-type"
                  value={form.type}
                  onChange={(e) =>
                    setForm({ ...form, type: e.target.value as AssetType })
                  }
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
                >
                  {allowedTypes.map((t) => (
                    <option key={t} value={t}>
                      {ASSET_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {form.type === 'solid_color' ? (
              <div className="space-y-1.5">
                <Label htmlFor="asset-hex">Color Hex *</Label>
                <div className="flex gap-2">
                  <input
                    type="color"
                    value={form.colorHex || '#f07468'}
                    onChange={(e) =>
                      setForm({ ...form, colorHex: e.target.value })
                    }
                    className="h-9 w-12 shrink-0 cursor-pointer rounded-lg border border-border bg-background p-0.5"
                  />
                  <Input
                    id="asset-hex"
                    value={form.colorHex}
                    onChange={(e) =>
                      setForm({ ...form, colorHex: e.target.value })
                    }
                    placeholder="#f07468"
                    maxLength={7}
                  />
                </div>
              </div>
            ) : (
              <ImageUploader
                label="File"
                value={form.fileUrl}
                onChange={(url) => setForm((prev) => ({ ...prev, fileUrl: url }))}
                onName={(name) => setForm((prev) => ({ ...prev, name: prev.name || name }))}
                folder={form.type === 'texture' ? 'textures' : 'backgrounds'}
                required
              />
            )}
            <div className="space-y-1.5">
              <Label htmlFor="asset-order">Display Order</Label>
              <Input
                id="asset-order"
                type="number"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <ToggleField
              label="Active"
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={isPending}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isPending || !form.name || (form.type === 'solid_color' ? !form.colorHex : !form.fileUrl)}>
                {isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? 'asset' : 'assets'}
        </p>
        {!isAdding && !isBulkImporting && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setIsBulkImporting(true)} className="gap-1.5">
              <Upload className="size-3.5" />
              Bulk Import
            </Button>
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add
            </Button>
          </div>
        )}
      </div>

      {items.length === 0 && !isAdding ? (
        <Empty label={emptyLabel} />
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {items.map((item) => (
            <AssetCard
              key={item.id}
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => setConfirmDeleteId(item.id)}
              confirmDelete={confirmDeleteId === item.id}
              onConfirmDelete={() => handleDelete(item.id)}
              onCancelDelete={() => setConfirmDeleteId(null)}
              isPending={isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function AssetCard({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Asset
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card">
      {/* Preview */}
      <div className="relative h-36 bg-muted/50">
        {item.fileUrl ? (
          <img
            src={item.fileUrl}
            alt={item.name}
            className="h-full w-full object-cover"
          />
        ) : item.colorHex ? (
          <div
            className="h-full w-full"
            style={{ backgroundColor: item.colorHex }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-xs text-muted-foreground">No preview</span>
          </div>
        )}
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <EyeOff className="size-5 text-muted-foreground" />
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {item.name}
            </p>
            <Badge variant="secondary" className="mt-1 text-[10px]">
              {ASSET_TYPE_LABELS[item.type as AssetType] ?? item.type}
            </Badge>
          </div>
          <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>

        {confirmDelete && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1.5">
            <p className="flex-1 text-[11px] text-destructive">Delete?</p>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-[11px] font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Note Swatches Section ─────────────────────────────────────────────────────

type SwatchFormState = {
  name: string
  previewUrl: string
  isActive: boolean
  displayOrder: number
}

function NoteSwatchesSection({ items }: { items: Swatch[] }) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Swatch | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkSkipped, setBulkSkipped] = useState(0)

  const defaultForm: SwatchFormState = {
    name: '',
    previewUrl: '',
    isActive: true,
    displayOrder: 0,
  }

  const [form, setForm] = useState<SwatchFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Swatch) {
    setForm({
      name: item.name,
      previewUrl: item.previewUrl ?? '',
      isActive: item.isActive ?? true,
      displayOrder: item.displayOrder ?? 0,
    })
    setEditItem(item)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditItem(null)
    setNameError('')
  }

  async function handleSave() {
    if (!form.name.trim()) return
    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('A design with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminNoteSwatch({
        data: {
          id: editItem?.id,
          name: form.name,
          previewUrl: form.previewUrl || null,
          isActive: form.isActive,
          displayOrder: form.displayOrder,
          customization: (editItem?.customization as Record<string, unknown>) ?? {},
        },
      })
      await router.invalidate()
      cancel()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminNoteSwatch({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  async function handleBulkImport(results: UploadResult[]) {
    const { unique, skipped } = deduplicateBulk(results, items.map((i) => i.name))
    setBulkSkipped(skipped)
    if (unique.length === 0) {
      setIsBulkImporting(false)
      return
    }
    setBulkPending(true)
    try {
      await Promise.allSettled(
        unique.map(({ url, filename }) =>
          upsertAdminNoteSwatch({
            data: {
              name: nameFromFilename(filename),
              previewUrl: url,
              isActive: true,
              displayOrder: 0,
              customization: {},
            },
          }),
        ),
      )
      await router.invalidate()
      setIsBulkImporting(false)
    } finally {
      setBulkPending(false)
    }
  }

  return (
    <div>
      {isBulkImporting && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-1 text-sm font-semibold text-foreground">Bulk Import Note Designs</h3>
          <p className="mb-4 text-xs text-muted-foreground">
            Each image creates an inactive note design swatch. Edit each one to configure design settings before activating.
          </p>
          {bulkPending ? (
            <div className="flex flex-col items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Creating note designs…</span>
              {bulkSkipped > 0 && (
                <span className="text-xs text-amber-600">
                  {bulkSkipped} skipped — name already exists
                </span>
              )}
            </div>
          ) : (
            <MultiImageUploader
              folder="swatches"
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
        </div>
      )}

      {isAdding && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editItem ? 'Edit Note Design' : 'Add Note Design'}
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="swatch-name">Name *</Label>
              <Input
                id="swatch-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Ocean Calm"
                className={nameError ? 'border-destructive' : ''}
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="swatch-order">Display Order</Label>
              <Input
                id="swatch-order"
                type="number"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) })
                }
              />
            </div>
            <div className="col-span-2">
              <ImageUploader
                label="Preview Image"
                value={form.previewUrl}
                onChange={(url) => setForm((prev) => ({ ...prev, previewUrl: url }))}
                onName={(name) => setForm((prev) => ({ ...prev, name: prev.name || name }))}
                folder="swatches"
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <ToggleField
              label="Active"
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={isPending}>
                Cancel
              </Button>
              <Button onClick={handleSave} disabled={isPending || !form.name}>
                {isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? 'design' : 'designs'}
        </p>
        {!isAdding && !isBulkImporting && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setIsBulkImporting(true)} className="gap-1.5">
              <Upload className="size-3.5" />
              Bulk Import
            </Button>
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add design
            </Button>
          </div>
        )}
      </div>

      {items.length === 0 && !isAdding ? (
        <Empty label="No note designs yet" />
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {items.map((item) => (
            <SwatchCard
              key={item.id}
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => setConfirmDeleteId(item.id)}
              confirmDelete={confirmDeleteId === item.id}
              onConfirmDelete={() => handleDelete(item.id)}
              onCancelDelete={() => setConfirmDeleteId(null)}
              isPending={isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function SwatchCard({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Swatch
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group relative overflow-hidden rounded-xl border border-border bg-card">
      <div className="relative h-36 bg-muted/50">
        {item.previewUrl ? (
          <img src={item.previewUrl} alt={item.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-xs text-muted-foreground">No preview</span>
          </div>
        )}
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <EyeOff className="size-5 text-muted-foreground" />
          </div>
        )}
      </div>

      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
          <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>

        {confirmDelete && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1.5">
            <p className="flex-1 text-[11px] text-destructive">Delete?</p>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-[11px] font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Fonts Section ─────────────────────────────────────────────────────────────

type FontFormState = {
  name: string
  familyName: string
  fileUrl: string
  previewUrl: string
  category: string
  isActive: boolean
  displayOrder: number
}

function FontsSection({ items }: { items: Font[] }) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Font | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkCategory, setBulkCategory] = useState('')
  const [nameError, setNameError] = useState('')
  const [bulkSkipped, setBulkSkipped] = useState(0)

  const defaultForm: FontFormState = {
    name: '',
    familyName: '',
    fileUrl: '',
    previewUrl: '',
    category: '',
    isActive: true,
    displayOrder: 0,
  }

  const [form, setForm] = useState<FontFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Font) {
    setForm({
      name: item.name,
      familyName: item.familyName,
      fileUrl: item.fileUrl,
      previewUrl: item.previewUrl ?? '',
      category: item.category ?? '',
      isActive: item.isActive ?? true,
      displayOrder: item.displayOrder ?? 0,
    })
    setEditItem(item)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditItem(null)
    setNameError('')
  }

  async function handleSave() {
    if (!form.name.trim() || !form.familyName.trim() || !form.fileUrl.trim())
      return
    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('A font with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminFont({
        data: {
          id: editItem?.id,
          name: form.name,
          familyName: form.familyName,
          fileUrl: form.fileUrl,
          previewUrl: form.previewUrl || null,
          category: form.category || null,
          isActive: form.isActive,
          displayOrder: form.displayOrder,
        },
      })
      await router.invalidate()
      cancel()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminFont({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  async function handleBulkImport(results: UploadResult[]) {
    const { unique, skipped } = deduplicateBulk(results, items.map((i) => i.name))
    setBulkSkipped(skipped)
    if (unique.length === 0) {
      setIsBulkImporting(false)
      return
    }
    setBulkPending(true)
    try {
      await Promise.allSettled(
        unique.map(({ url, filename }) => {
          const name = nameFromFilename(filename)
          return upsertAdminFont({
            data: {
              name,
              familyName: name,
              fileUrl: 'pending',
              previewUrl: url,
              category: bulkCategory.trim() || null,
              isActive: false,
              displayOrder: 0,
            },
          })
        }),
      )
      await router.invalidate()
      setIsBulkImporting(false)
    } finally {
      setBulkPending(false)
    }
  }

  return (
    <div>
      {isBulkImporting && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Bulk Import Font Previews</h3>
          <div className="mb-4 space-y-1.5">
            <Label htmlFor="bulk-font-category">Category</Label>
            <Input
              id="bulk-font-category"
              value={bulkCategory}
              onChange={(e) => setBulkCategory(e.target.value)}
              placeholder="e.g. serif, handwriting, display"
              className="w-64"
            />
            <p className="text-xs text-muted-foreground">
              Each image creates an inactive font record. Edit each one to set the font file URL before activating.
            </p>
          </div>
          {bulkPending ? (
            <div className="flex items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Creating font records…{bulkSkipped > 0 && ` (${bulkSkipped} duplicate${bulkSkipped === 1 ? '' : 's'} skipped)`}
              </span>
            </div>
          ) : (
            <MultiImageUploader
              folder="fonts"
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
        </div>
      )}

      {isAdding && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editItem ? 'Edit Font' : 'Add Font'}
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="font-name">Display Name *</Label>
              <Input
                id="font-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Playfair Display"
                className={nameError ? 'border-destructive focus-visible:ring-destructive' : ''}
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="font-family">Family Name *</Label>
              <Input
                id="font-family"
                value={form.familyName}
                onChange={(e) =>
                  setForm({ ...form, familyName: e.target.value })
                }
                placeholder="e.g. Playfair Display"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="font-file">
                Font File URL or Google Fonts ID <span className="text-destructive">*</span>
              </Label>
              <Input
                id="font-file"
                value={form.fileUrl}
                onChange={(e) => setForm({ ...form, fileUrl: e.target.value })}
                placeholder="https://... or google:Playfair+Display"
              />
            </div>
            <ImageUploader
              label="Preview Image"
              value={form.previewUrl}
              onChange={(url) => setForm({ ...form, previewUrl: url })}
              folder="fonts"
            />
            <div className="space-y-1.5">
              <Label htmlFor="font-category">Category</Label>
              <Input
                id="font-category"
                value={form.category}
                onChange={(e) =>
                  setForm({ ...form, category: e.target.value })
                }
                placeholder="e.g. serif, handwriting"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="font-order">Display Order</Label>
              <Input
                id="font-order"
                type="number"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <ToggleField
              label="Active"
              checked={form.isActive}
              onChange={(v) => setForm({ ...form, isActive: v })}
            />
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={isPending}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={
                  isPending ||
                  !form.name ||
                  !form.familyName ||
                  !form.fileUrl
                }
              >
                {isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? 'font' : 'fonts'}
        </p>
        {!isAdding && !isBulkImporting && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setIsBulkImporting(true)} className="gap-1.5">
              <Upload className="size-3.5" />
              Bulk Import
            </Button>
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add font
            </Button>
          </div>
        )}
      </div>

      {items.length === 0 && !isAdding ? (
        <Empty label="No fonts yet" />
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {items.map((item) => (
            <FontRow
              key={item.id}
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => setConfirmDeleteId(item.id)}
              confirmDelete={confirmDeleteId === item.id}
              onConfirmDelete={() => handleDelete(item.id)}
              onCancelDelete={() => setConfirmDeleteId(null)}
              isPending={isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function FontRow({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Font
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group flex items-center gap-4 px-5 py-3.5">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">{item.name}</p>
        <p className="text-xs text-muted-foreground">
          {item.familyName}
          {item.category ? ` · ${item.category}` : ''}
        </p>
      </div>

      <div className="flex items-center gap-3">
        {item.fileUrl === 'pending' ? (
          <span className="flex items-center gap-1 text-xs text-amber-600">
            <AlertCircle className="size-3" />
            Needs URL
          </span>
        ) : item.isActive ? (
          <span className="flex items-center gap-1 text-xs text-emerald-600">
            <Eye className="size-3" />
            Active
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <EyeOff className="size-3" />
            Hidden
          </span>
        )}

        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <span className="text-xs text-destructive">Delete?</span>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-xs font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-xs text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        ) : (
          <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Templates Section ─────────────────────────────────────────────────────────

type TemplateFormState = {
  name: string
  description: string
  occasion: string
  thumbnailUrl: string
  messageStarter: string
  isActive: boolean
  isFeatured: boolean
  displayOrder: number
}

function TemplatesSection({ items }: { items: Template[] }) {
  const router = useRouter()
  const [editItem, setEditItem] = useState<Template | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [isBulkImporting, setIsBulkImporting] = useState(false)
  const [bulkPending, setBulkPending] = useState(false)
  const [bulkOccasion, setBulkOccasion] = useState('')
  const [nameError, setNameError] = useState('')
  const [bulkSkipped, setBulkSkipped] = useState(0)

  const defaultForm: TemplateFormState = {
    name: '',
    description: '',
    occasion: '',
    thumbnailUrl: '',
    messageStarter: '',
    isActive: true,
    isFeatured: false,
    displayOrder: 0,
  }

  const [form, setForm] = useState<TemplateFormState>(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Template) {
    setForm({
      name: item.name,
      description: item.description ?? '',
      occasion: item.occasion ?? '',
      thumbnailUrl: item.thumbnailUrl ?? '',
      messageStarter: item.messageStarter ?? '',
      isActive: item.isActive ?? true,
      isFeatured: item.isFeatured ?? false,
      displayOrder: item.displayOrder ?? 0,
    })
    setEditItem(item)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditItem(null)
    setNameError('')
  }

  async function handleSave() {
    if (!form.name.trim()) return
    if (isDuplicateName(form.name, items, editItem?.id)) {
      setNameError('A template with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminTemplate({
        data: {
          id: editItem?.id,
          name: form.name,
          description: form.description || null,
          occasion: form.occasion || null,
          thumbnailUrl: form.thumbnailUrl || null,
          messageStarter: form.messageStarter || null,
          isActive: form.isActive,
          isFeatured: form.isFeatured,
          displayOrder: form.displayOrder,
          customization: (editItem?.customization as Record<string, unknown>) ?? {},
        },
      })
      await router.invalidate()
      cancel()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminTemplate({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  async function handleBulkImport(results: UploadResult[]) {
    const { unique, skipped } = deduplicateBulk(results, items.map((i) => i.name))
    setBulkSkipped(skipped)
    if (unique.length === 0) {
      setIsBulkImporting(false)
      return
    }
    setBulkPending(true)
    try {
      await Promise.allSettled(
        unique.map(({ url, filename }) =>
          upsertAdminTemplate({
            data: {
              name: nameFromFilename(filename),
              occasion: bulkOccasion.trim() || null,
              thumbnailUrl: url,
              isActive: false,
              isFeatured: false,
              displayOrder: 0,
              customization: {},
            },
          }),
        ),
      )
      await router.invalidate()
      setIsBulkImporting(false)
    } finally {
      setBulkPending(false)
    }
  }

  return (
    <div>
      {isBulkImporting && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Bulk Import Thumbnails</h3>
          <div className="mb-4 space-y-1.5">
            <Label htmlFor="bulk-tmpl-occasion">Occasion</Label>
            <Input
              id="bulk-tmpl-occasion"
              value={bulkOccasion}
              onChange={(e) => setBulkOccasion(e.target.value)}
              placeholder="e.g. Birthday, Thank You, Farewell"
              className="w-64"
            />
            <p className="text-xs text-muted-foreground">
              Each image creates an inactive template. Edit each one to add a description and message starter before activating.
            </p>
          </div>
          {bulkPending ? (
            <div className="flex items-center justify-center gap-2 py-10">
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                Creating templates…{bulkSkipped > 0 && ` (${bulkSkipped} duplicate${bulkSkipped === 1 ? '' : 's'} skipped)`}
              </span>
            </div>
          ) : (
            <MultiImageUploader
              folder="templates"
              onComplete={handleBulkImport}
              onCancel={() => setIsBulkImporting(false)}
            />
          )}
        </div>
      )}

      {isAdding && (
        <div className="mb-6 rounded-xl border border-border bg-card p-6">
          <h3 className="mb-4 text-sm font-semibold text-foreground">
            {editItem ? 'Edit Template' : 'Add Template'}
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="tmpl-name">Name *</Label>
              <Input
                id="tmpl-name"
                value={form.name}
                onChange={(e) => { setForm({ ...form, name: e.target.value }); setNameError('') }}
                placeholder="e.g. Birthday Warmth"
                className={nameError ? 'border-destructive focus-visible:ring-destructive' : ''}
              />
              {nameError && <p className="text-xs text-destructive">{nameError}</p>}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tmpl-occasion">Occasion</Label>
              <Input
                id="tmpl-occasion"
                value={form.occasion}
                onChange={(e) =>
                  setForm({ ...form, occasion: e.target.value })
                }
                placeholder="e.g. Birthday, Thank You, Farewell"
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tmpl-description">Description</Label>
              <Input
                id="tmpl-description"
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                placeholder="Short description shown to users"
              />
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="tmpl-starter">Message Starter</Label>
              <textarea
                id="tmpl-starter"
                value={form.messageStarter}
                onChange={(e) =>
                  setForm({ ...form, messageStarter: e.target.value })
                }
                placeholder="Pre-filled message text to help users get started…"
                rows={3}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
              />
            </div>
            <ImageUploader
              label="Thumbnail"
              value={form.thumbnailUrl}
              onChange={(url) => setForm({ ...form, thumbnailUrl: url })}
              folder="templates"
            />
            <div className="space-y-1.5">
              <Label htmlFor="tmpl-order">Display Order</Label>
              <Input
                id="tmpl-order"
                type="number"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({ ...form, displayOrder: Number(e.target.value) })
                }
              />
            </div>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <div className="flex items-center gap-5">
              <ToggleField
                label="Active"
                checked={form.isActive}
                onChange={(v) => setForm({ ...form, isActive: v })}
              />
              <ToggleField
                label="Featured"
                checked={form.isFeatured}
                onChange={(v) => setForm({ ...form, isFeatured: v })}
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={cancel} disabled={isPending}>
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={isPending || !form.name}
              >
                {isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? 'template' : 'templates'}
        </p>
        {!isAdding && !isBulkImporting && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setIsBulkImporting(true)} className="gap-1.5">
              <Upload className="size-3.5" />
              Bulk Import
            </Button>
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add template
            </Button>
          </div>
        )}
      </div>

      {items.length === 0 && !isAdding ? (
        <Empty label="No templates yet" />
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {items.map((item) => (
            <TemplateCard
              key={item.id}
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => setConfirmDeleteId(item.id)}
              confirmDelete={confirmDeleteId === item.id}
              onConfirmDelete={() => handleDelete(item.id)}
              onCancelDelete={() => setConfirmDeleteId(null)}
              isPending={isPending}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function TemplateCard({
  item,
  onEdit,
  onDelete,
  confirmDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  item: Template
  onEdit: () => void
  onDelete: () => void
  confirmDelete: boolean
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  return (
    <div className="group rounded-xl border border-border bg-card overflow-hidden">
      <div className="relative h-32 bg-muted/50">
        {item.thumbnailUrl ? (
          <img
            src={item.thumbnailUrl}
            alt={item.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <span className="text-2xl">✉️</span>
          </div>
        )}
        {item.isFeatured && (
          <span className="absolute left-2 top-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
            Featured
          </span>
        )}
        {!item.isActive && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <EyeOff className="size-5 text-muted-foreground" />
          </div>
        )}
      </div>

      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {item.name}
            </p>
            {item.occasion && (
              <Badge variant="secondary" className="mt-1 text-[10px]">
                {item.occasion}
              </Badge>
            )}
          </div>
          <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={onEdit}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        </div>

        {item.messageStarter && (
          <p className="mt-1.5 line-clamp-2 text-xs text-muted-foreground">
            "{item.messageStarter}"
          </p>
        )}

        {confirmDelete && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-destructive/10 px-2 py-1.5">
            <p className="flex-1 text-[11px] text-destructive">Delete?</p>
            <button
              type="button"
              onClick={onConfirmDelete}
              disabled={isPending}
              className="text-[11px] font-semibold text-destructive hover:underline"
            >
              Yes
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="text-[11px] text-muted-foreground hover:underline"
            >
              No
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Empty state ───────────────────────────────────────────────────────────────

function Empty({ label }: { label: string }) {
  return (
    <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}
