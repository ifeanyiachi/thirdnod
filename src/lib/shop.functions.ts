import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import {
  eq,
  desc,
  asc,
  count,
  and,
  or,
  isNull,
  ilike,
  inArray,
  sql,
} from 'drizzle-orm'
import { db } from './db'
import { getOrSetCached } from './cache'
import {
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
  vendors,
} from './db/schema'

const getShopProductsSchema = z.object({
  search: z.string().optional(),
  categoryId: z.uuid().optional(),
  country: z.string().optional(),
})

export const getShopProducts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getShopProductsSchema.parse(data))
  .handler(async ({ data }) => {
    return getOrSetCached({
      namespace: 'catalog',
      key: `products:${JSON.stringify({
        search: data.search ?? null,
        categoryId: data.categoryId ?? null,
        country: data.country ?? null,
      })}`,
      ttlMs: 30_000,
      loader: async () => {
        const conditions: ReturnType<typeof eq>[] = [
      isNull(products.deletedAt),
      eq(products.status, 'active'),
      sql`${products.stockQuantity} > 0`,
      or(eq(vendors.isActive, true), isNull(products.vendorId))!,
        ]

        if (data.search) {
      const escaped = data.search.replace(/[%_\\]/g, '\\$&')
      conditions.push(ilike(products.name, `%${escaped}%`))
    }

        if (data.country) {
      conditions.push(
        or(eq(vendors.countryCode, data.country), isNull(products.vendorId))!,
      )
    }

        if (data.categoryId) {
      const assignments = await db
        .select({ productId: productCategoryAssignments.productId })
        .from(productCategoryAssignments)
        .where(eq(productCategoryAssignments.categoryId, data.categoryId))
      const productIds = assignments.map((a) => a.productId)
          if (productIds.length === 0) return []
      conditions.push(inArray(products.id, productIds))
    }

        const rows = await db
      .select({
        id: products.id,
        name: products.name,
        description: products.description,
        slug: products.slug,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
        stockQuantity: products.stockQuantity,
        isFeatured: products.isFeatured,
        productType: products.productType,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
      })
      .from(products)
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(and(...conditions))
      .orderBy(
        desc(products.isFeatured),
        asc(products.displayOrder),
        desc(products.createdAt),
      )
      .limit(60)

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
        .where(
          and(
            inArray(productVariants.productId, ids),
            eq(productVariants.isActive, true),
          ),
        )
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
      },
    })
  })

const getShopProductSchema = z.object({
  slug: z.string(),
  country: z.string().optional(),
})

export const getShopProduct = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getShopProductSchema.parse(data))
  .handler(async ({ data }) => {
    return getOrSetCached({
      namespace: 'catalog',
      key: `product:${data.slug}:${data.country ?? '*'}`,
      ttlMs: 30_000,
      loader: async () => {
        const conditions: ReturnType<typeof eq>[] = [
      eq(products.slug, data.slug),
      eq(products.status, 'active'),
      isNull(products.deletedAt),
      or(eq(vendors.isActive, true), isNull(products.vendorId))!,
    ]

        if (data.country) {
      conditions.push(
        or(eq(vendors.countryCode, data.country), isNull(products.vendorId))!,
      )
    }

    const [product] = await db
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        description: products.description,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
        weightGrams: products.weightGrams,
        stockQuantity: products.stockQuantity,
        lowStockThreshold: products.lowStockThreshold,
        isFeatured: products.isFeatured,
        productType: products.productType,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
      })
      .from(products)
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(and(...conditions))
      .limit(1)

        if (!product) throw new Error('Product not found')

    const [variants, imageList, categoryAssignments] = await Promise.all([
      db
        .select({
          id: productVariants.id,
          name: productVariants.name,
          sku: productVariants.sku,
          priceAdjustment: productVariants.priceAdjustment,
          stockQuantity: productVariants.stockQuantity,
        })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.productId, product.id),
            eq(productVariants.isActive, true),
          ),
        )
        .orderBy(asc(productVariants.name)),
      db
        .select({
          id: productImages.id,
          imageUrl: productImages.imageUrl,
          altText: productImages.altText,
          isPrimary: productImages.isPrimary,
        })
        .from(productImages)
        .where(eq(productImages.productId, product.id))
        .orderBy(asc(productImages.displayOrder)),
      db
        .select({ categoryId: productCategoryAssignments.categoryId })
        .from(productCategoryAssignments)
        .where(eq(productCategoryAssignments.productId, product.id)),
    ])

    const categoryIds = categoryAssignments.map((a) => a.categoryId)
    let categoryNames: string[] = []
    if (categoryIds.length > 0) {
      const cats = await db
        .select({ name: productCategories.name })
        .from(productCategories)
        .where(inArray(productCategories.id, categoryIds))
      categoryNames = cats.map((c) => c.name)
    }

        return {
      ...product,
      variants,
      images: imageList,
      categoryNames,
        }
      },
    })
  })

const getShopCategoriesSchema = z.object({
  country: z.string().optional(),
})

export const getShopCategories = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getShopCategoriesSchema.parse(data))
  .handler(async ({ data }) => {
    return getOrSetCached({
      namespace: 'catalog',
      key: `categories:${data.country ?? '*'}`,
      ttlMs: 60_000,
      loader: async () => {
        const categories = await db
      .select({
        id: productCategories.id,
        name: productCategories.name,
        imageUrl: productCategories.imageUrl,
        parentId: productCategories.parentId,
      })
      .from(productCategories)
      .where(eq(productCategories.isActive, true))
      .orderBy(
        asc(productCategories.displayOrder),
        asc(productCategories.name),
      )

    const categoryIds = categories.map((c) => c.id)
        if (categoryIds.length === 0) return []

    const countConditions = [
      inArray(productCategoryAssignments.categoryId, categoryIds),
      eq(products.status, 'active'),
      or(eq(vendors.isActive, true), isNull(products.vendorId))!,
      isNull(products.deletedAt),
      sql`${products.stockQuantity} > 0`,
    ]

    if (data.country) {
      countConditions.push(
        or(eq(vendors.countryCode, data.country), isNull(products.vendorId))!,
      )
    }

    const counts = await db
      .select({
        categoryId: productCategoryAssignments.categoryId,
        count: count(),
      })
      .from(productCategoryAssignments)
      .innerJoin(products, eq(products.id, productCategoryAssignments.productId))
      .leftJoin(vendors, eq(products.vendorId, vendors.id))
      .where(and(...countConditions))
      .groupBy(productCategoryAssignments.categoryId)

    const countMap = new Map(counts.map((c) => [c.categoryId, c.count]))

        return categories.map((c) => ({
      ...c,
      productCount: countMap.get(c.id) ?? 0,
        }))
      },
    })
  })
