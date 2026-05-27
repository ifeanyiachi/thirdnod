import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import {
  eq,
  desc,
  asc,
  count,
  and,
  isNull,
  ilike,
  inArray,
  sql,
} from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import {
  users,
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
  vendors,
} from './db/schema'

async function requireAdmin() {
  const headers = getRequestHeaders()
  const session = await auth.api.getSession({ headers })
  if (!session) throw new Error('Unauthorized')
  const [row] = await db
    .select({ adminRole: users.adminRole })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1)
  if (!row?.adminRole) throw new Error('Forbidden')
  return session.user.id
}

// ── Categories ──────────────────────────────────────────────────────────────

export const getAdminCategories = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin()
    return db
      .select()
      .from(productCategories)
      .orderBy(asc(productCategories.displayOrder), asc(productCategories.name))
  },
)

export const upsertAdminCategory = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      description?: string | null
      imageUrl?: string | null
      parentId?: string | null
      displayOrder: number
      isActive: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db
        .update(productCategories)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(productCategories.id, id))
      return { ok: true }
    }
    await db.insert(productCategories).values(fields)
    return { ok: true }
  })

export const deleteAdminCategory = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db
      .delete(productCategoryAssignments)
      .where(eq(productCategoryAssignments.categoryId, id))
    await db.delete(productCategories).where(eq(productCategories.id, id))
    return { ok: true }
  })

// ── Vendors ─────────────────────────────────────────────────────────────────

export const getAdminVendors = createServerFn({ method: 'GET' }).handler(
  async () => {
    await requireAdmin()
    return db
      .select({
        id: vendors.id,
        name: vendors.name,
        contactName: vendors.contactName,
        contactEmail: vendors.contactEmail,
        contactPhone: vendors.contactPhone,
        notes: vendors.notes,
        isActive: vendors.isActive,
        createdAt: vendors.createdAt,
        updatedAt: vendors.updatedAt,
      })
      .from(vendors)
      .orderBy(asc(vendors.name))
  },
)

export const upsertAdminVendor = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      contactName?: string | null
      contactEmail?: string | null
      contactPhone?: string | null
      notes?: string | null
      isActive: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db
        .update(vendors)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(vendors.id, id))
      return { ok: true }
    }
    await db.insert(vendors).values(fields)
    return { ok: true }
  })

export const deleteAdminVendor = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(vendors).where(eq(vendors.id, id))
    return { ok: true }
  })

// ── Products ────────────────────────────────────────────────────────────────

export const getAdminProducts = createServerFn({ method: 'GET' })
  .inputValidator(
    (data: {
      search?: string
      status?: string
      categoryId?: string
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()

    const conditions = [isNull(products.deletedAt)]

    if (data.status && data.status !== 'all') {
      conditions.push(
        eq(products.status, data.status as 'draft' | 'active' | 'out_of_stock' | 'archived'),
      )
    }

    if (data.search) {
      conditions.push(ilike(products.name, `%${data.search}%`))
    }

    let productIds: string[] | undefined
    if (data.categoryId) {
      const assignments = await db
        .select({ productId: productCategoryAssignments.productId })
        .from(productCategoryAssignments)
        .where(eq(productCategoryAssignments.categoryId, data.categoryId))
      productIds = assignments.map((a) => a.productId)
      if (productIds.length === 0) return []
      conditions.push(inArray(products.id, productIds))
    }

    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        sku: products.sku,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        currencyCode: products.currencyCode,
        status: products.status,
        stockQuantity: products.stockQuantity,
        isFeatured: products.isFeatured,
        createdAt: products.createdAt,
        vendorId: products.vendorId,
      })
      .from(products)
      .where(and(...conditions))
      .orderBy(desc(products.createdAt))
      .limit(100)

    const ids = rows.map((r) => r.id)
    if (ids.length === 0) return []

    const [images, variantCounts] = await Promise.all([
      db
        .select({
          productId: productImages.productId,
          imageUrl: productImages.imageUrl,
        })
        .from(productImages)
        .where(
          and(
            inArray(productImages.productId, ids),
            eq(productImages.isPrimary, true),
          ),
        ),
      db
        .select({
          productId: productVariants.productId,
          count: count(),
        })
        .from(productVariants)
        .where(inArray(productVariants.productId, ids))
        .groupBy(productVariants.productId),
    ])

    const imageMap = new Map(images.map((i) => [i.productId, i.imageUrl]))
    const variantMap = new Map(
      variantCounts.map((v) => [v.productId, v.count]),
    )

    return rows.map((r) => ({
      ...r,
      primaryImageUrl: imageMap.get(r.id) ?? null,
      variantCount: variantMap.get(r.id) ?? 0,
    }))
  })

export const getAdminProduct = createServerFn({ method: 'GET' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    const [product] = await db
      .select({
        id: products.id,
        name: products.name,
        description: products.description,
        slug: products.slug,
        sku: products.sku,
        vendorId: products.vendorId,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        currencyCode: products.currencyCode,
        weightGrams: products.weightGrams,
        widthCm: products.widthCm,
        heightCm: products.heightCm,
        depthCm: products.depthCm,
        status: products.status,
        stockQuantity: products.stockQuantity,
        lowStockThreshold: products.lowStockThreshold,
        countryAvailability: sql<string[]>`${products.countryAvailability}`.as(
          'country_availability',
        ),
        isFeatured: products.isFeatured,
        displayOrder: products.displayOrder,
        deletedAt: products.deletedAt,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .where(eq(products.id, id))
      .limit(1)
    if (!product) throw new Error('Product not found')

    const [variantList, imageList, categoryAssignments] = await Promise.all([
      db
        .select()
        .from(productVariants)
        .where(eq(productVariants.productId, id))
        .orderBy(asc(productVariants.name)),
      db
        .select()
        .from(productImages)
        .where(eq(productImages.productId, id))
        .orderBy(asc(productImages.displayOrder)),
      db
        .select({ categoryId: productCategoryAssignments.categoryId })
        .from(productCategoryAssignments)
        .where(eq(productCategoryAssignments.productId, id)),
    ])

    return {
      ...product,
      variants: variantList,
      images: imageList,
      categoryIds: categoryAssignments.map((a) => a.categoryId),
    }
  })

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 200)
}

export const upsertAdminProduct = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      description?: string | null
      slug?: string
      sku?: string | null
      vendorId?: string | null
      basePrice: string
      salePrice?: string | null
      currencyCode: string
      weightGrams?: number | null
      status: 'draft' | 'active' | 'out_of_stock' | 'archived'
      stockQuantity: number
      lowStockThreshold: number
      countryAvailability: string[]
      isFeatured: boolean
      displayOrder: number
      categoryIds: string[]
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, categoryIds, ...fields } = data

    const slug = fields.slug || generateSlug(fields.name)

    const productFields = {
      name: fields.name,
      description: fields.description,
      slug,
      sku: fields.sku,
      vendorId: fields.vendorId,
      basePrice: fields.basePrice,
      salePrice: fields.salePrice,
      currencyCode: fields.currencyCode,
      weightGrams: fields.weightGrams,
      status: fields.status,
      stockQuantity: fields.stockQuantity,
      lowStockThreshold: fields.lowStockThreshold,
      countryAvailability: fields.countryAvailability,
      isFeatured: fields.isFeatured,
      displayOrder: fields.displayOrder,
    }

    let productId: string

    if (id) {
      await db
        .update(products)
        .set({ ...productFields, updatedAt: new Date() })
        .where(eq(products.id, id))
      productId = id
    } else {
      const [row] = await db
        .insert(products)
        .values(productFields)
        .returning({ id: products.id })
      productId = row.id
    }

    await db
      .delete(productCategoryAssignments)
      .where(eq(productCategoryAssignments.productId, productId))
    if (categoryIds.length > 0) {
      await db.insert(productCategoryAssignments).values(
        categoryIds.map((categoryId) => ({
          productId,
          categoryId,
        })),
      )
    }

    return { ok: true, productId }
  })

export const deleteAdminProduct = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db
      .update(products)
      .set({ deletedAt: new Date() })
      .where(eq(products.id, id))
    return { ok: true }
  })

// ── Variants ────────────────────────────────────────────────────────────────

export const upsertAdminVariant = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      productId: string
      name: string
      sku?: string | null
      priceAdjustment: string
      stockQuantity: number
      weightGrams?: number | null
      isActive: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db
        .update(productVariants)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(productVariants.id, id))
      return { ok: true }
    }
    await db.insert(productVariants).values(fields)
    return { ok: true }
  })

export const deleteAdminVariant = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(productVariants).where(eq(productVariants.id, id))
    return { ok: true }
  })

// ── Product Images ──────────────────────────────────────────────────────────

export const addAdminProductImage = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      productId: string
      imageUrl: string
      altText?: string | null
      isPrimary: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    if (data.isPrimary) {
      await db
        .update(productImages)
        .set({ isPrimary: false })
        .where(eq(productImages.productId, data.productId))
    }
    const maxOrder = await db
      .select({ max: sql<number>`coalesce(max(${productImages.displayOrder}), -1)` })
      .from(productImages)
      .where(eq(productImages.productId, data.productId))
    await db.insert(productImages).values({
      ...data,
      displayOrder: (maxOrder[0]?.max ?? -1) + 1,
    })
    return { ok: true }
  })

export const updateAdminProductImage = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id: string
      productId: string
      altText?: string | null
      isPrimary: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    if (data.isPrimary) {
      await db
        .update(productImages)
        .set({ isPrimary: false })
        .where(eq(productImages.productId, data.productId))
    }
    await db
      .update(productImages)
      .set({ altText: data.altText, isPrimary: data.isPrimary })
      .where(eq(productImages.id, data.id))
    return { ok: true }
  })

export const deleteAdminProductImage = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(productImages).where(eq(productImages.id, id))
    return { ok: true }
  })
