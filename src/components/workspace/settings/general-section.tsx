import { useRouter } from '@tanstack/react-router'
import { useState, useRef } from 'react'
import { Camera } from 'lucide-react'
import {
  updateWorkspace,
  uploadWorkspaceLogo,
} from '@/lib/workspace.functions'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { inputClass, type WorkspaceCtx } from './types'

export function GeneralSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [name, setName] = useState(workspace.name)
  const [description, setDescription] = useState(workspace.description ?? '')
  const [brandColor, setBrandColor] = useState(workspace.brandColor ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [uploading, setUploading] = useState(false)

  const hasChanges =
    name !== workspace.name ||
    description !== (workspace.description ?? '') ||
    brandColor !== (workspace.brandColor ?? '')

  async function handleSave() {
    if (!hasChanges) return
    setSaving(true)
    try {
      await updateWorkspace({
        data: {
          slug: workspace.slug,
          name: name.trim(),
          description: description.trim() || undefined,
          brandColor: brandColor.trim() || undefined,
        },
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('slug', workspace.slug)
      await uploadWorkspaceLogo({ data: formData })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to upload logo')
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const initial = workspace.name.charAt(0).toUpperCase()

  return (
    <>
      {/* Logo */}
      <div className="mb-8">
        <label className="mb-2 block text-sm font-medium text-foreground">
          Logo
        </label>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group relative"
            disabled={uploading}
          >
            {workspace.logoUrl ? (
              <img
                src={workspace.logoUrl}
                alt=""
                className="size-16 rounded-xl object-cover"
              />
            ) : (
              <span
                className="flex size-16 items-center justify-center rounded-xl text-xl font-bold text-white"
                style={{
                  background: brandColor || 'var(--brand)',
                }}
              >
                {initial}
              </span>
            )}
            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40 opacity-0 transition-opacity group-hover:opacity-100">
              <Camera className="size-5 text-white" />
            </span>
          </button>
          <p className="text-xs text-muted-foreground">
            {uploading ? 'Uploading...' : 'Click to upload. Max 5MB, JPG/PNG/WebP.'}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleLogoUpload}
          />
        </div>
      </div>

      {/* General fields */}
      <div className="space-y-5">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Workspace Name
          </label>
          <Input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={255}
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full resize-none rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-ring/50"
            maxLength={1000}
            placeholder="What is this workspace for?"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Brand Color
          </label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={brandColor || '#c05533'}
              onChange={(e) => setBrandColor(e.target.value)}
              className="size-9 cursor-pointer rounded-md border border-border"
            />
            <input
              type="text"
              value={brandColor}
              onChange={(e) => setBrandColor(e.target.value)}
              placeholder="#c05533"
              className={cn(inputClass, 'w-32')}
              maxLength={7}
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Slug
          </label>
          <input
            type="text"
            value={workspace.slug}
            disabled
            className={cn(inputClass, 'cursor-not-allowed opacity-60')}
          />
          <p className="mt-1 text-xs text-muted-foreground">
            URL: /workspace/{workspace.slug}
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Plan
          </label>
          <Badge variant="secondary" shape="pill" className="capitalize">
            {workspace.subscriptionPlan ?? 'free'}
          </Badge>
        </div>
      </div>

      {/* Save */}
      <div className="mt-8 flex items-center gap-3">
        <Button
          onClick={handleSave}
          disabled={!hasChanges || saving}
        >
          {saving ? 'Saving...' : saved ? 'Saved!' : 'Save Changes'}
        </Button>
        {saved && (
          <span className="text-xs text-emerald-600">
            Changes saved successfully.
          </span>
        )}
      </div>
    </>
  )
}
