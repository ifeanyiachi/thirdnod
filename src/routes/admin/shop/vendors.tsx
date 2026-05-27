import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Plus, Pencil, Trash2, Eye, EyeOff, Building2 } from 'lucide-react'
import {
  getAdminVendors,
  upsertAdminVendor,
  deleteAdminVendor,
} from '@/lib/admin-shop.functions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export const Route = createFileRoute('/admin/shop/vendors')({
  loader: () => getAdminVendors(),
  component: VendorsPage,
})

type Vendor = Awaited<ReturnType<typeof getAdminVendors>>[number]

type FormState = {
  name: string
  contactName: string
  contactEmail: string
  contactPhone: string
  notes: string
  isActive: boolean
}

const DEFAULT_FORM: FormState = {
  name: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  notes: '',
  isActive: true,
}

function VendorsPage() {
  const vendors = Route.useLoaderData()
  const router = useRouter()
  const [editItem, setEditItem] = useState<Vendor | null>(null)
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [nameError, setNameError] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)

  function openAdd() {
    setForm(DEFAULT_FORM)
    setEditItem(null)
    setIsAdding(true)
  }

  function openEdit(item: Vendor) {
    setForm({
      name: item.name,
      contactName: item.contactName ?? '',
      contactEmail: item.contactEmail ?? '',
      contactPhone: item.contactPhone ?? '',
      notes: item.notes ?? '',
      isActive: item.isActive ?? true,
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
    const lower = form.name.trim().toLowerCase()
    const dup = vendors.some(
      (v) => v.name.toLowerCase() === lower && v.id !== editItem?.id,
    )
    if (dup) {
      setNameError('A vendor with this name already exists')
      return
    }
    setNameError('')
    setIsPending(true)
    try {
      await upsertAdminVendor({
        data: {
          id: editItem?.id,
          name: form.name.trim(),
          contactName: form.contactName || null,
          contactEmail: form.contactEmail || null,
          contactPhone: form.contactPhone || null,
          notes: form.notes || null,
          isActive: form.isActive,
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
      await deleteAdminVendor({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Vendors
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage product suppliers and vendors
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        {isAdding && (
          <div className="mb-6 rounded-xl border border-border bg-card p-6">
            <h3 className="mb-4 text-sm font-semibold text-foreground">
              {editItem ? 'Edit Vendor' : 'Add Vendor'}
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Business Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value })
                    setNameError('')
                  }}
                  placeholder="e.g. Lagos Flowers Co."
                  className={nameError ? 'border-destructive' : ''}
                />
                {nameError && (
                  <p className="text-xs text-destructive">{nameError}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Contact Name</Label>
                <Input
                  value={form.contactName}
                  onChange={(e) =>
                    setForm({ ...form, contactName: e.target.value })
                  }
                  placeholder="Full name"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Contact Email</Label>
                <Input
                  value={form.contactEmail}
                  onChange={(e) =>
                    setForm({ ...form, contactEmail: e.target.value })
                  }
                  placeholder="email@example.com"
                  type="email"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Contact Phone</Label>
                <Input
                  value={form.contactPhone}
                  onChange={(e) =>
                    setForm({ ...form, contactPhone: e.target.value })
                  }
                  placeholder="+234..."
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label>Notes</Label>
                <textarea
                  value={form.notes}
                  onChange={(e) =>
                    setForm({ ...form, notes: e.target.value })
                  }
                  placeholder="Internal notes about this vendor..."
                  rows={2}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
                />
              </div>
            </div>
            <div className="mt-4 flex items-center justify-between">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) =>
                    setForm({ ...form, isActive: e.target.checked })
                  }
                  className="rounded border-border"
                />
                <span className="text-sm text-foreground">Active</span>
              </label>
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
            {vendors.length} {vendors.length === 1 ? 'vendor' : 'vendors'}
          </p>
          {!isAdding && (
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add vendor
            </Button>
          )}
        </div>

        {vendors.length === 0 && !isAdding ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <div className="text-center">
              <Building2 className="mx-auto mb-1 size-5 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">No vendors yet</p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {vendors.map((vendor) => (
              <div
                key={vendor.id}
                className="group flex items-center gap-4 px-5 py-3.5"
              >
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Building2 className="size-4 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {vendor.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[vendor.contactName, vendor.contactEmail]
                      .filter(Boolean)
                      .join(' · ') || 'No contact info'}
                  </p>
                </div>

                {vendor.isActive ? (
                  <span className="flex items-center gap-1 text-xs text-emerald-600">
                    <Eye className="size-3" />
                    Active
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    <EyeOff className="size-3" />
                    Inactive
                  </span>
                )}

                {confirmDeleteId === vendor.id ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-destructive">Delete?</span>
                    <button
                      type="button"
                      onClick={() => handleDelete(vendor.id)}
                      disabled={isPending}
                      className="text-xs font-semibold text-destructive hover:underline"
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="text-xs text-muted-foreground hover:underline"
                    >
                      No
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => openEdit(vendor)}
                      className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(vendor.id)}
                      className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
