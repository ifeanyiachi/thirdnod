import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  Plus,
  Search,
  Package,
  Eye,
  EyeOff,
  Star,
  Pencil,
  Trash2,
  Loader2,
} from 'lucide-react'
import {
  getAdminProducts,
  getAdminCategories,
  upsertAdminProduct,
  deleteAdminProduct,
} from '@/lib/admin-shop.functions'
import { getAdminVendors } from '@/lib/admin-shop.functions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { ImageUploader } from '@/components/admin/image-uploader'
import { addAdminProductImage } from '@/lib/admin-shop.functions'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/admin/shop/products/')({
  loader: async () => {
    const [products, categories, vendors] = await Promise.all([
      getAdminProducts({ data: {} }),
      getAdminCategories(),
      getAdminVendors(),
    ])
    return { products, categories, vendors }
  },
  component: ProductsPage,
})

type Product = Awaited<ReturnType<typeof getAdminProducts>>[number]
type Category = Awaited<ReturnType<typeof getAdminCategories>>[number]
type Vendor = Awaited<ReturnType<typeof getAdminVendors>>[number]

type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  out_of_stock: 'Out of Stock',
  archived: 'Archived',
}

const STATUS_COLORS: Record<ProductStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  active: 'bg-emerald-100 text-emerald-700',
  out_of_stock: 'bg-amber-100 text-amber-700',
  archived: 'bg-red-100 text-red-700',
}

type FormState = {
  name: string
  description: string
  sku: string
  vendorId: string
  basePrice: string
  salePrice: string
  currencyCode: string
  weightGrams: string
  status: ProductStatus
  stockQuantity: number
  lowStockThreshold: number
  isFeatured: boolean
  displayOrder: number
  categoryIds: string[]
  imageUrl: string
}

const DEFAULT_FORM: FormState = {
  name: '',
  description: '',
  sku: '',
  vendorId: '',
  basePrice: '',
  salePrice: '',
  currencyCode: 'NGN',
  weightGrams: '',
  status: 'draft',
  stockQuantity: 0,
  lowStockThreshold: 10,
  isFeatured: false,
  displayOrder: 0,
  categoryIds: [],
  imageUrl: '',
}

function ProductsPage() {
  const { products, categories, vendors } = Route.useLoaderData()
  const router = useRouter()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [isAdding, setIsAdding] = useState(false)
  const [form, setForm] = useState<FormState>(DEFAULT_FORM)
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const filtered = products.filter((p) => {
    if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    return true
  })

  function openAdd() {
    setForm(DEFAULT_FORM)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
  }

  async function handleSave() {
    if (!form.name.trim() || !form.basePrice.trim()) return
    setIsPending(true)
    try {
      const result = await upsertAdminProduct({
        data: {
          name: form.name,
          description: form.description || null,
          sku: form.sku || null,
          vendorId: form.vendorId || null,
          basePrice: form.basePrice,
          salePrice: form.salePrice || null,
          currencyCode: form.currencyCode,
          weightGrams: form.weightGrams ? Number(form.weightGrams) : null,
          status: form.status,
          stockQuantity: form.stockQuantity,
          lowStockThreshold: form.lowStockThreshold,
          countryAvailability: [],
          isFeatured: form.isFeatured,
          displayOrder: form.displayOrder,
          categoryIds: form.categoryIds,
        },
      })
      if (form.imageUrl && result.productId) {
        await addAdminProductImage({
          data: {
            productId: result.productId,
            imageUrl: form.imageUrl,
            isPrimary: true,
          },
        })
      }
      await router.invalidate()
      cancel()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminProduct({ data: id })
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
          Products
        </h1>
        <p className="mt-0.5 text-sm text-muted-foreground">
          Manage your shop product catalog
        </p>
      </div>

      <div className="flex-1 px-8 py-6">
        {isAdding && (
          <AddProductForm
            form={form}
            setForm={setForm}
            categories={categories}
            vendors={vendors}
            isPending={isPending}
            onSave={handleSave}
            onCancel={cancel}
          />
        )}

        <div className="mb-4 flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products..."
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            <option value="all">All statuses</option>
            {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
          <div className="flex-1" />
          {!isAdding && (
            <Button size="sm" onClick={openAdd} className="gap-1.5">
              <Plus className="size-3.5" />
              Add product
            </Button>
          )}
        </div>

        <p className="mb-3 text-sm text-muted-foreground">
          {filtered.length} {filtered.length === 1 ? 'product' : 'products'}
        </p>

        {filtered.length === 0 ? (
          <div className="flex min-h-48 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
            <p className="text-sm text-muted-foreground">No products found</p>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card divide-y divide-border">
            {filtered.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                confirmDelete={confirmDeleteId === product.id}
                onDelete={() => setConfirmDeleteId(product.id)}
                onConfirmDelete={() => handleDelete(product.id)}
                onCancelDelete={() => setConfirmDeleteId(null)}
                isPending={isPending}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AddProductForm({
  form,
  setForm,
  categories,
  vendors,
  isPending,
  onSave,
  onCancel,
}: {
  form: FormState
  setForm: (f: FormState | ((prev: FormState) => FormState)) => void
  categories: Category[]
  vendors: Vendor[]
  isPending: boolean
  onSave: () => void
  onCancel: () => void
}) {
  return (
    <div className="mb-6 rounded-xl border border-border bg-card p-6">
      <h3 className="mb-4 text-sm font-semibold text-foreground">Add Product</h3>
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-1.5">
          <Label>Name *</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Assorted Chocolate Box"
          />
        </div>
        <div className="space-y-1.5">
          <Label>SKU</Label>
          <Input
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
            placeholder="e.g. CHOC-001"
          />
        </div>
        <div className="col-span-3 space-y-1.5">
          <Label>Description</Label>
          <textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Product description..."
            rows={2}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Base Price *</Label>
          <Input
            value={form.basePrice}
            onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
            placeholder="0.00"
            type="number"
            step="0.01"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Sale Price</Label>
          <Input
            value={form.salePrice}
            onChange={(e) => setForm({ ...form, salePrice: e.target.value })}
            placeholder="0.00"
            type="number"
            step="0.01"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Currency</Label>
          <select
            value={form.currencyCode}
            onChange={(e) => setForm({ ...form, currencyCode: e.target.value })}
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            <option value="NGN">NGN</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
            <option value="EUR">EUR</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>Vendor</Label>
          <select
            value={form.vendorId}
            onChange={(e) => setForm({ ...form, vendorId: e.target.value })}
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            <option value="">No vendor</option>
            {vendors.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>Stock Quantity</Label>
          <Input
            value={form.stockQuantity}
            onChange={(e) =>
              setForm({ ...form, stockQuantity: Number(e.target.value) })
            }
            type="number"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Low Stock Threshold</Label>
          <Input
            value={form.lowStockThreshold}
            onChange={(e) =>
              setForm({ ...form, lowStockThreshold: Number(e.target.value) })
            }
            type="number"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Weight (grams)</Label>
          <Input
            value={form.weightGrams}
            onChange={(e) => setForm({ ...form, weightGrams: e.target.value })}
            placeholder="0"
            type="number"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Status</Label>
          <select
            value={form.status}
            onChange={(e) =>
              setForm({ ...form, status: e.target.value as ProductStatus })
            }
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          >
            {(Object.keys(STATUS_LABELS) as ProductStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label>Display Order</Label>
          <Input
            value={form.displayOrder}
            onChange={(e) =>
              setForm({ ...form, displayOrder: Number(e.target.value) })
            }
            type="number"
          />
        </div>
        {categories.length > 0 && (
          <div className="col-span-3 space-y-1.5">
            <Label>Categories</Label>
            <div className="flex flex-wrap gap-2">
              {categories.map((cat) => (
                <label key={cat.id} className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={form.categoryIds.includes(cat.id)}
                    onChange={(e) => {
                      setForm({
                        ...form,
                        categoryIds: e.target.checked
                          ? [...form.categoryIds, cat.id]
                          : form.categoryIds.filter((c) => c !== cat.id),
                      })
                    }}
                    className="rounded border-border"
                  />
                  <span className="text-sm text-foreground">{cat.name}</span>
                </label>
              ))}
            </div>
          </div>
        )}
        <div className="col-span-3">
          <ImageUploader
            label="Primary Image"
            value={form.imageUrl}
            onChange={(url) => setForm((prev) => ({ ...prev, imageUrl: url }))}
            folder="products"
          />
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.isFeatured}
            onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">Featured</span>
        </label>
        <div className="flex gap-2">
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            Cancel
          </Button>
          <Button
            onClick={onSave}
            disabled={isPending || !form.name || !form.basePrice}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                Saving…
              </>
            ) : (
              'Create Product'
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

function ProductRow({
  product,
  confirmDelete,
  onDelete,
  onConfirmDelete,
  onCancelDelete,
  isPending,
}: {
  product: Product
  confirmDelete: boolean
  onDelete: () => void
  onConfirmDelete: () => void
  onCancelDelete: () => void
  isPending: boolean
}) {
  const status = product.status as ProductStatus

  return (
    <div className="group flex items-center gap-4 px-5 py-3.5">
      <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/50">
        {product.primaryImageUrl ? (
          <img
            src={product.primaryImageUrl}
            alt={product.name}
            className="size-10 object-cover"
          />
        ) : (
          <Package className="size-4 text-muted-foreground" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <Link
          to="/admin/shop/products/$productId"
          params={{ productId: product.id }}
          className="text-sm font-medium text-foreground hover:underline"
        >
          {product.name}
        </Link>
        <div className="flex items-center gap-2 mt-0.5">
          {product.sku && (
            <span className="text-xs text-muted-foreground">{product.sku}</span>
          )}
          {product.variantCount > 0 && (
            <span className="text-xs text-muted-foreground">
              {product.variantCount} variant{product.variantCount !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-sm tabular-nums text-foreground">
        {product.salePrice ? (
          <>
            <span className="text-muted-foreground line-through">
              {product.currencyCode} {product.basePrice}
            </span>
            <span className="font-medium">
              {product.currencyCode} {product.salePrice}
            </span>
          </>
        ) : (
          <span>{product.currencyCode} {product.basePrice}</span>
        )}
      </div>

      <div className="w-16 text-center">
        <span
          className={cn(
            'text-xs tabular-nums',
            (product.stockQuantity ?? 0) <= 0
              ? 'text-red-600 font-medium'
              : (product.stockQuantity ?? 0) <= 10
                ? 'text-amber-600'
                : 'text-muted-foreground',
          )}
        >
          {product.stockQuantity ?? 0}
        </span>
      </div>

      <Badge
        className={cn(
          'text-[10px] font-medium',
          STATUS_COLORS[status],
        )}
      >
        {STATUS_LABELS[status]}
      </Badge>

      {product.isFeatured && (
        <Star className="size-3.5 fill-amber-400 text-amber-400" />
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
          <Link
            to="/admin/shop/products/$productId"
            params={{ productId: product.id }}
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Pencil className="size-3.5" />
          </Link>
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
  )
}
