import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import {
  ArrowLeft,
  Plus,
  Trash2,
  Loader2,
  Star,
  ImageIcon,
  Pencil,
  X,
} from 'lucide-react'
import {
  getAdminProduct,
  getAdminCategories,
  getAdminVendors,
  upsertAdminProduct,
  upsertAdminVariant,
  deleteAdminVariant,
  addAdminProductImage,
  updateAdminProductImage,
  deleteAdminProductImage,
} from '@/lib/admin-shop.functions'
import { ImageUploader } from '@/components/admin/image-uploader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

type ProductData = Awaited<ReturnType<typeof getAdminProduct>>
type Variant = ProductData['variants'][number]
type ProductImage = ProductData['images'][number]
type Category = Awaited<ReturnType<typeof getAdminCategories>>[number]
type Vendor = Awaited<ReturnType<typeof getAdminVendors>>[number]

export const Route = createFileRoute('/admin/shop/products/$productId')({
  loader: async ({ params }): Promise<{ product: ProductData; categories: Category[]; vendors: Vendor[] }> => {
    const [product, categories, vendors] = await Promise.all([
      getAdminProduct({ data: params.productId }),
      getAdminCategories(),
      getAdminVendors(),
    ])
    return { product, categories, vendors }
  },
  component: ProductDetailPage,
})
type ProductStatus = 'draft' | 'active' | 'out_of_stock' | 'archived'

const STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  active: 'Active',
  out_of_stock: 'Out of Stock',
  archived: 'Archived',
}

function ProductDetailPage() {
  const { product, categories, vendors } = Route.useLoaderData()

  return (
    <div className="flex flex-1 flex-col overflow-y-auto">
      <div className="shrink-0 border-b border-border px-8 py-5">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/shop/products"
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {product.name}
            </h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {product.sku || product.slug}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 px-8 py-6">
        <Tabs defaultValue="details">
          <TabsList className="mb-6">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="variants">
              Variants
              {product.variants.length > 0 && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {product.variants.length}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="images">
              Images
              {product.images.length > 0 && (
                <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                  {product.images.length}
                </span>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details">
            <DetailsTab
              product={product}
              categories={categories}
              vendors={vendors}
            />
          </TabsContent>

          <TabsContent value="variants">
            <VariantsTab
              productId={product.id}
              variants={product.variants}
            />
          </TabsContent>

          <TabsContent value="images">
            <ImagesTab
              productId={product.id}
              images={product.images}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

// ── Details Tab ─────────────────────────────────────────────────────────────

function DetailsTab({
  product,
  categories,
  vendors,
}: {
  product: ProductData
  categories: Category[]
  vendors: Vendor[]
}) {
  const router = useRouter()
  const [isPending, setIsPending] = useState(false)
  const [form, setForm] = useState({
    name: product.name,
    description: product.description ?? '',
    slug: product.slug,
    sku: product.sku ?? '',
    vendorId: product.vendorId ?? '',
    basePrice: product.basePrice,
    salePrice: product.salePrice ?? '',
    currencyCode: product.currencyCode,
    weightGrams: product.weightGrams?.toString() ?? '',
    status: product.status as ProductStatus,
    stockQuantity: product.stockQuantity ?? 0,
    lowStockThreshold: product.lowStockThreshold ?? 10,
    isFeatured: product.isFeatured ?? false,
    displayOrder: product.displayOrder ?? 0,
    categoryIds: product.categoryIds,
  })

  async function handleSave() {
    if (!form.name.trim() || !form.basePrice) return
    setIsPending(true)
    try {
      await upsertAdminProduct({
        data: {
          id: product.id,
          name: form.name,
          description: form.description || null,
          slug: form.slug,
          sku: form.sku || null,
          vendorId: form.vendorId || null,
          basePrice: form.basePrice,
          salePrice: form.salePrice || null,
          currencyCode: form.currencyCode,
          weightGrams: form.weightGrams ? Number(form.weightGrams) : null,
          status: form.status,
          stockQuantity: form.stockQuantity,
          lowStockThreshold: form.lowStockThreshold,
          countryAvailability: (product.countryAvailability as string[]) ?? [],
          isFeatured: form.isFeatured,
          displayOrder: form.displayOrder,
          categoryIds: form.categoryIds,
        },
      })
      await router.invalidate()
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="max-w-3xl rounded-xl border border-border bg-card p-6">
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 space-y-1.5">
          <Label>Name *</Label>
          <Input
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Slug</Label>
          <Input
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label>SKU</Label>
          <Input
            value={form.sku}
            onChange={(e) => setForm({ ...form, sku: e.target.value })}
          />
        </div>
        <div className="col-span-3 space-y-1.5">
          <Label>Description</Label>
          <textarea
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
            rows={3}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Base Price *</Label>
          <Input
            value={form.basePrice}
            onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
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
            type="number"
            step="0.01"
            min="0"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Currency</Label>
          <select
            value={form.currencyCode}
            onChange={(e) =>
              setForm({ ...form, currencyCode: e.target.value })
            }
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
            onChange={(e) =>
              setForm({ ...form, weightGrams: e.target.value })
            }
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
                          : form.categoryIds.filter((c: string) => c !== cat.id),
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
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-border pt-5">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.isFeatured}
            onChange={(e) =>
              setForm({ ...form, isFeatured: e.target.checked })
            }
            className="rounded border-border"
          />
          <span className="text-sm text-foreground">Featured</span>
        </label>
        <Button
          onClick={handleSave}
          disabled={isPending || !form.name || !form.basePrice}
        >
          {isPending ? (
            <>
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
              Saving…
            </>
          ) : (
            'Save Changes'
          )}
        </Button>
      </div>
    </div>
  )
}

// ── Variants Tab ────────────────────────────────────────────────────────────

function VariantsTab({
  productId,
  variants,
}: {
  productId: string
  variants: Variant[]
}) {
  const router = useRouter()
  const [isAdding, setIsAdding] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  const defaultForm = {
    name: '',
    sku: '',
    priceAdjustment: '0',
    stockQuantity: 0,
    weightGrams: '',
    isActive: true,
  }
  const [form, setForm] = useState(defaultForm)

  function openAdd() {
    setForm(defaultForm)
    setEditId(null)
    setIsAdding(true)
  }

  function openEdit(v: Variant) {
    setForm({
      name: v.name,
      sku: v.sku ?? '',
      priceAdjustment: v.priceAdjustment ?? '0',
      stockQuantity: v.stockQuantity ?? 0,
      weightGrams: v.weightGrams?.toString() ?? '',
      isActive: v.isActive ?? true,
    })
    setEditId(v.id)
    setIsAdding(true)
  }

  function cancel() {
    setIsAdding(false)
    setEditId(null)
  }

  async function handleSave() {
    if (!form.name.trim()) return
    setIsPending(true)
    try {
      await upsertAdminVariant({
        data: {
          id: editId ?? undefined,
          productId,
          name: form.name,
          sku: form.sku || null,
          priceAdjustment: form.priceAdjustment,
          stockQuantity: form.stockQuantity,
          weightGrams: form.weightGrams ? Number(form.weightGrams) : null,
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
      await deleteAdminVariant({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="max-w-3xl">
      {isAdding && (
        <div className="mb-5 rounded-xl border border-border bg-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-foreground">
            {editId ? 'Edit Variant' : 'Add Variant'}
          </h3>
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label>Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Small, Red, 250g"
              />
            </div>
            <div className="space-y-1.5">
              <Label>SKU</Label>
              <Input
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. CHOC-001-SM"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Price Adjustment</Label>
              <Input
                value={form.priceAdjustment}
                onChange={(e) =>
                  setForm({ ...form, priceAdjustment: e.target.value })
                }
                type="number"
                step="0.01"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Stock</Label>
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
              <Label>Weight (grams)</Label>
              <Input
                value={form.weightGrams}
                onChange={(e) =>
                  setForm({ ...form, weightGrams: e.target.value })
                }
                type="number"
                min="0"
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
              <Button onClick={handleSave} disabled={isPending || !form.name}>
                {isPending ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {variants.length} {variants.length === 1 ? 'variant' : 'variants'}
        </p>
        {!isAdding && (
          <Button size="sm" onClick={openAdd} className="gap-1.5">
            <Plus className="size-3.5" />
            Add variant
          </Button>
        )}
      </div>

      {variants.length === 0 && !isAdding ? (
        <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
          <p className="text-sm text-muted-foreground">
            No variants — product sells as a single item
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card divide-y divide-border">
          {variants.map((v) => (
            <div
              key={v.id}
              className="group flex items-center gap-4 px-5 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{v.name}</p>
                <p className="text-xs text-muted-foreground">
                  {v.sku || 'No SKU'}
                  {' · '}
                  {Number(v.priceAdjustment) > 0 ? '+' : ''}
                  {v.priceAdjustment !== '0' ? v.priceAdjustment : 'No adjustment'}
                </p>
              </div>
              <span
                className={cn(
                  'text-xs tabular-nums',
                  (v.stockQuantity ?? 0) <= 0
                    ? 'text-red-600 font-medium'
                    : 'text-muted-foreground',
                )}
              >
                Stock: {v.stockQuantity ?? 0}
              </span>
              <Badge variant={v.isActive ? 'secondary' : 'outline'} className="text-[10px]">
                {v.isActive ? 'Active' : 'Inactive'}
              </Badge>
              {confirmDeleteId === v.id ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-destructive">Delete?</span>
                  <button
                    type="button"
                    onClick={() => handleDelete(v.id)}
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
                    onClick={() => openEdit(v)}
                    className="flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(v.id)}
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
  )
}

// ── Images Tab ──────────────────────────────────────────────────────────────

function ImagesTab({
  productId,
  images,
}: {
  productId: string
  images: ProductImage[]
}) {
  const router = useRouter()
  const [isAdding, setIsAdding] = useState(false)
  const [isPending, setIsPending] = useState(false)
  const [imageUrl, setImageUrl] = useState('')
  const [altText, setAltText] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  async function handleAdd() {
    if (!imageUrl) return
    setIsPending(true)
    try {
      await addAdminProductImage({
        data: {
          productId,
          imageUrl,
          altText: altText || null,
          isPrimary: images.length === 0,
        },
      })
      await router.invalidate()
      setImageUrl('')
      setAltText('')
      setIsAdding(false)
    } finally {
      setIsPending(false)
    }
  }

  async function handleSetPrimary(img: ProductImage) {
    setIsPending(true)
    try {
      await updateAdminProductImage({
        data: {
          id: img.id,
          productId,
          altText: img.altText,
          isPrimary: true,
        },
      })
      await router.invalidate()
    } finally {
      setIsPending(false)
    }
  }

  async function handleDelete(id: string) {
    setIsPending(true)
    try {
      await deleteAdminProductImage({ data: id })
      await router.invalidate()
      setConfirmDeleteId(null)
    } finally {
      setIsPending(false)
    }
  }

  return (
    <div className="max-w-3xl">
      {isAdding && (
        <div className="mb-5 rounded-xl border border-border bg-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-foreground">
            Add Image
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <ImageUploader
              label="Image"
              value={imageUrl}
              onChange={setImageUrl}
              folder="products"
              required
            />
            <div className="space-y-1.5">
              <Label>Alt Text</Label>
              <Input
                value={altText}
                onChange={(e) => setAltText(e.target.value)}
                placeholder="Describe the image"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => setIsAdding(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button onClick={handleAdd} disabled={isPending || !imageUrl}>
              {isPending ? 'Adding…' : 'Add Image'}
            </Button>
          </div>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {images.length} {images.length === 1 ? 'image' : 'images'}
        </p>
        {!isAdding && (
          <Button
            size="sm"
            onClick={() => setIsAdding(true)}
            className="gap-1.5"
          >
            <Plus className="size-3.5" />
            Add image
          </Button>
        )}
      </div>

      {images.length === 0 && !isAdding ? (
        <div className="flex min-h-32 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30">
          <div className="text-center">
            <ImageIcon className="mx-auto mb-1 size-5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">No images yet</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-4">
          {images.map((img) => (
            <div
              key={img.id}
              className="group relative overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="relative h-40 bg-muted/50">
                <img
                  src={img.imageUrl}
                  alt={img.altText ?? ''}
                  className="h-full w-full object-cover"
                />
                {img.isPrimary && (
                  <span className="absolute left-2 top-2 rounded-full bg-foreground px-2 py-0.5 text-[10px] font-semibold text-background">
                    Primary
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between p-2.5">
                <p className="truncate text-xs text-muted-foreground">
                  {img.altText || 'No alt text'}
                </p>
                <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  {!img.isPrimary && (
                    <button
                      type="button"
                      onClick={() => handleSetPrimary(img)}
                      disabled={isPending}
                      title="Set as primary"
                      className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <Star className="size-3" />
                    </button>
                  )}
                  {confirmDeleteId === img.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDelete(img.id)}
                        disabled={isPending}
                        className="text-[10px] font-semibold text-destructive hover:underline"
                      >
                        Yes
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[10px] text-muted-foreground hover:underline"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(img.id)}
                      className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
