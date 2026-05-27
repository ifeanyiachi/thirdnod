import { createServerFn } from '@tanstack/react-start'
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
import { db } from './db'
import {
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
} from './db/schema'

export const getShopProducts = createServerFn({ method: 'GET' })
  .inputValidator(
    (data: { search?: string; categoryId?: string; country?: string }) => data,
  )
  .handler(async ({ data }) => {
    const conditions: ReturnType<typeof eq>[] = [
      isNull(products.deletedAt),
      eq(products.status, 'active'),
      sql`${products.stockQuantity} > 0`,
    ]

    if (data.search) {
      conditions.push(ilike(products.name, `%${data.search}%`))
    }

    if (data.country) {
      conditions.push(
        sql`(${products.countryAvailability} @> ${JSON.stringify([data.country])}::jsonb OR ${products.countryAvailability} = '[]'::jsonb)`,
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
        slug: products.slug,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        currencyCode: products.currencyCode,
        stockQuantity: products.stockQuantity,
        isFeatured: products.isFeatured,
      })
      .from(products)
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
  })

export const getShopProduct = createServerFn({ method: 'GET' })
  .inputValidator((data: { slug: string; country?: string }) => data)
  .handler(async ({ data }) => {
    const conditions: ReturnType<typeof eq>[] = [
      eq(products.slug, data.slug),
      eq(products.status, 'active'),
      isNull(products.deletedAt),
    ]

    if (data.country) {
      conditions.push(
        sql`(${products.countryAvailability} @> ${JSON.stringify([data.country])}::jsonb OR ${products.countryAvailability} = '[]'::jsonb)`,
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
        currencyCode: products.currencyCode,
        weightGrams: products.weightGrams,
        stockQuantity: products.stockQuantity,
        lowStockThreshold: products.lowStockThreshold,
        isFeatured: products.isFeatured,
      })
      .from(products)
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
  })

export const getShopCategories = createServerFn({ method: 'GET' })
  .inputValidator((data: { country?: string }) => data)
  .handler(async ({ data }) => {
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
      isNull(products.deletedAt),
      sql`${products.stockQuantity} > 0`,
    ]

    if (data.country) {
      countConditions.push(
        sql`(${products.countryAvailability} @> ${JSON.stringify([data.country])}::jsonb OR ${products.countryAvailability} = '[]'::jsonb)`,
      )
    }

    const counts = await db
      .select({
        categoryId: productCategoryAssignments.categoryId,
        count: count(),
      })
      .from(productCategoryAssignments)
      .innerJoin(products, eq(products.id, productCategoryAssignments.productId))
      .where(and(...countConditions))
      .groupBy(productCategoryAssignments.categoryId)

    const countMap = new Map(counts.map((c) => [c.categoryId, c.count]))

    return categories.map((c) => ({
      ...c,
      productCount: countMap.get(c.id) ?? 0,
    }))
  })
