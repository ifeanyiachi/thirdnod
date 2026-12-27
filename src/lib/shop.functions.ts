import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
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
import { readSession } from './active-session'
import { getCurrencyForCountry } from './country'
import { buildSendRow, lowestPrice, type SuggestionRule } from './send-row-gifts'
import { recommendGifts } from './ai-agent.functions'
import { isOccasionKey } from './occasions'
import {
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
  vendors,
  users,
  giftSuggestionRules,
  giftSuggestionRuleProducts,
} from './db/schema'

const getShopProductsSchema = z.object({
  search: z.string().optional(),
  categoryId: z.uuid().optional(),
  country: z.string().optional(),
  /** Narrow to products that admin gift-suggestion rules tie to this occasion (all products when none do). */
  occasion: z.string().max(32).optional(),
})

type ShopProductFilters = z.infer<typeof getShopProductsSchema>

function shopCacheKey(data: ShopProductFilters) {
  return JSON.stringify({
    search: data.search ?? null,
    categoryId: data.categoryId ?? null,
    country: data.country ?? null,
    occasion: data.occasion ?? null,
  })
}

/** The filters as SQL conditions, or null when nothing can match. */
async function shopProductConditions(data: ShopProductFilters) {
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
    conditions.push(or(eq(vendors.countryCode, data.country), isNull(products.vendorId))!)
  }

  if (data.occasion) {
    const rules = await getOrSetCached({
      namespace: 'catalog',
      key: 'gift-suggestion-rules',
      ttlMs: 30_000,
      loader: loadGiftSuggestionRules,
    })
    const occasionIds = [
      ...new Set(rules.filter((r) => r.occasion === data.occasion).flatMap((r) => r.productIds)),
    ]
    if (occasionIds.length > 0) conditions.push(inArray(products.id, occasionIds))
  }

  if (data.categoryId) {
    const assignments = await db
      .select({ productId: productCategoryAssignments.productId })
      .from(productCategoryAssignments)
      .where(eq(productCategoryAssignments.categoryId, data.categoryId))
    const productIds = assignments.map((a) => a.productId)
    if (productIds.length === 0) return null
    conditions.push(inArray(products.id, productIds))
  }

  return conditions
}

async function loadShopProducts(
  conditions: ReturnType<typeof eq>[],
  { limit, offset }: { limit: number; offset: number },
) {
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
      // Ties would otherwise repeat or skip products between pages.
      asc(products.id),
    )
    .limit(limit)
    .offset(offset)

  const ids = rows.map((r) => r.id)
  if (ids.length === 0) return []

  const [images, variantCounts] = await Promise.all([
    db
      .select({ productId: productImages.productId, imageUrl: productImages.imageUrl })
      .from(productImages)
      .where(and(inArray(productImages.productId, ids), eq(productImages.isPrimary, true))),
    db
      .select({ productId: productVariants.productId, count: count() })
      .from(productVariants)
      .where(and(inArray(productVariants.productId, ids), eq(productVariants.isActive, true)))
      .groupBy(productVariants.productId),
  ])

  const imageMap = new Map(images.map((i) => [i.productId, i.imageUrl]))
  const variantMap = new Map(variantCounts.map((v) => [v.productId, v.count]))

  return rows.map((r) => ({
    ...r,
    primaryImageUrl: imageMap.get(r.id) ?? null,
    variantCount: variantMap.get(r.id) ?? 0,
  }))
}

export const getShopProducts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getShopProductsSchema.parse(data))
  .handler(async ({ data }) =>
    getOrSetCached({
      namespace: 'catalog',
      key: `products:${shopCacheKey(data)}`,
      ttlMs: 30_000,
      loader: async () => {
        const conditions = await shopProductConditions(data)
        return conditions ? loadShopProducts(conditions, { limit: 60, offset: 0 }) : []
      },
    }),
  )

/** One numbered page of the shop, with the total for the page count. */
export const getShopProductsPage = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    getShopProductsSchema
      .extend({ page: z.number().int().min(1), pageSize: z.number().int().min(1).max(50) })
      .parse(data),
  )
  .handler(async ({ data }) =>
    getOrSetCached({
      namespace: 'catalog',
      key: `products-page:${data.page}:${data.pageSize}:${shopCacheKey(data)}`,
      ttlMs: 30_000,
      loader: async () => {
        const conditions = await shopProductConditions(data)
        if (!conditions) return { items: [], total: 0 }
        const [items, [totals]] = await Promise.all([
          loadShopProducts(conditions, { limit: data.pageSize, offset: (data.page - 1) * data.pageSize }),
          db
            .select({ total: count() })
            .from(products)
            .leftJoin(vendors, eq(products.vendorId, vendors.id))
            .where(and(...conditions)),
        ])
        return { items, total: totals?.total ?? 0 }
      },
    }),
  )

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

const getSendRowGiftsSchema = z.object({
  message: z.string().max(5000).optional(),
  recipientName: z.string().max(200).optional(),
  /** Also ask the AI for the occasion and picks (slower; the client asks without first). */
  ai: z.boolean().optional(),
})

/** How long the Send row waits for the AI before going on without it. */
const AI_GIFTS_TIMEOUT_MS = 4000
/** The most products sent to the AI to choose from. */
const AI_GIFTS_MAX_CANDIDATES = 150

/**
 * Up to 3 gifts for the composer's Send row, plus the "from" price for the
 * gift space. Admin gift-suggestion rules matching the message come first,
 * then the AI's picks when `ai` is set, then featured gifts (see
 * send-row-gifts.ts). Guests see the whole store, as in the gift shop;
 * signed-in shoppers see their saved country's.
 */
export const getSendRowGifts = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => getSendRowGiftsSchema.parse(data))
  .handler(async ({ data }) => {
    const { session } = await readSession(getRequestHeaders())
    let country: string | null = null
    if (session) {
      const [row] = await db
        .select({ countryCode: users.countryCode })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1)
      country = row?.countryCode ?? null
    }

    const [{ candidates, fromPrice }, rules] = await Promise.all([
      getOrSetCached({
        namespace: 'catalog',
        key: `send-row:${country ?? '*'}`,
        ttlMs: 30_000,
        loader: () => loadSendRowCandidates(country),
      }),
      getOrSetCached({
        namespace: 'catalog',
        key: 'gift-suggestion-rules',
        ttlMs: 30_000,
        loader: loadGiftSuggestionRules,
      }),
    ])

    const message = data.message?.trim() ?? ''
    const ai = data.ai && message ? await aiGiftPicks(message, data.recipientName ?? '', candidates) : null

    const today = new Date().toISOString().slice(0, 10)
    const picks = buildSendRow(candidates, rules, {
      message,
      today,
      occasion: ai?.occasion,
      aiProductIds: ai?.productIds,
    })

    return {
      gifts: picks.map(({ product: p, source }) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        imageUrl: p.imageUrl,
        currencyCode: p.currencyCode,
        unitPrice: p.onSale ? p.salePrice! : p.basePrice,
        originalPrice: p.onSale ? p.basePrice : null,
        // Variants or store credit: open the product to choose instead of adding in one tap.
        needsChoice: p.variantCount > 0 || p.productType === 'store_credit',
        source,
      })),
      fromPrice,
    }
  })

/**
 * The AI's occasion and picks for a nod, keeping only valid occasions and ids
 * it was offered. Null when AI is off, not allowed, fails or is too slow; the
 * Send row then works as without AI.
 */
async function aiGiftPicks(
  message: string,
  recipientName: string,
  candidates: Awaited<ReturnType<typeof loadSendRowCandidates>>['candidates'],
) {
  const offered = [...candidates]
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    .slice(0, AI_GIFTS_MAX_CANDIDATES)
  const offeredIds = new Set(offered.map((c) => c.id))
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const result = await Promise.race([
      recommendGifts({
        message,
        recipientName,
        candidates: offered.map((c) => ({
          id: c.id,
          name: c.name,
          description: c.description,
          category: c.category,
          price: c.price,
          currencyCode: c.currencyCode,
        })),
        timeoutMs: AI_GIFTS_TIMEOUT_MS,
      }),
      new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), AI_GIFTS_TIMEOUT_MS)
      }),
    ])
    if (result === 'timeout') {
      console.warn(`[send-row] AI gift picks skipped: no answer within ${AI_GIFTS_TIMEOUT_MS}ms`)
      return null
    }
    if (!result) return null
    return {
      occasion: isOccasionKey(result.occasion) ? result.occasion : null,
      productIds: result.productIds.filter((id) => offeredIds.has(id)),
    }
  } catch (e) {
    console.warn('[send-row] AI gift picks skipped:', e instanceof Error ? e.message : e)
    return null
  } finally {
    clearTimeout(timer)
  }
}

/** Every product the Send row may show: active, in stock, not custom-amount. */
async function loadSendRowCandidates(country: string | null) {
  const conditions: ReturnType<typeof eq>[] = [
    isNull(products.deletedAt),
    eq(products.status, 'active'),
    eq(products.isCustomAmount, false),
    sql`${products.stockQuantity} > 0`,
    or(eq(vendors.isActive, true), isNull(products.vendorId))!,
  ]
  if (country) {
    conditions.push(or(eq(vendors.countryCode, country), isNull(products.vendorId))!)
  }

  const rows = await db
    .select({
      id: products.id,
      name: products.name,
      slug: products.slug,
      basePrice: products.basePrice,
      salePrice: products.salePrice,
      currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
      isFeatured: products.isFeatured,
      productType: products.productType,
      description: products.description,
    })
    .from(products)
    .leftJoin(vendors, eq(products.vendorId, vendors.id))
    .where(and(...conditions))

  const ids = rows.map((r) => r.id)
  const [images, variantCounts, categories] = ids.length === 0
    ? [[], [], []]
    : await Promise.all([
        db
          .select({ productId: productImages.productId, imageUrl: productImages.imageUrl })
          .from(productImages)
          .where(and(inArray(productImages.productId, ids), eq(productImages.isPrimary, true))),
        db
          .select({ productId: productVariants.productId, count: count() })
          .from(productVariants)
          .where(and(inArray(productVariants.productId, ids), eq(productVariants.isActive, true)))
          .groupBy(productVariants.productId),
        db
          .select({ productId: productCategoryAssignments.productId, name: productCategories.name })
          .from(productCategoryAssignments)
          .innerJoin(productCategories, eq(productCategoryAssignments.categoryId, productCategories.id))
          .where(inArray(productCategoryAssignments.productId, ids)),
      ])
  const imageMap = new Map(images.map((i) => [i.productId, i.imageUrl]))
  const variantMap = new Map(variantCounts.map((v) => [v.productId, v.count]))
  // For the AI: a product's categories, comma-separated.
  const categoryMap = new Map<string, string>()
  for (const c of categories) {
    const existing = categoryMap.get(c.productId)
    categoryMap.set(c.productId, existing ? `${existing}, ${c.name}` : c.name)
  }

  const candidates = rows.map((r) => {
    const onSale = r.salePrice !== null && Number(r.salePrice) < Number(r.basePrice)
    return {
      ...r,
      isFeatured: r.isFeatured ?? false,
      price: Number(onSale ? r.salePrice : r.basePrice),
      onSale,
      imageUrl: imageMap.get(r.id) ?? null,
      variantCount: variantMap.get(r.id) ?? 0,
      category: categoryMap.get(r.id) ?? null,
    }
  })
  return { candidates, fromPrice: lowestPrice(candidates, country ? getCurrencyForCountry(country) : null) }
}

/** Active gift-suggestion rules with their products in display order. */
async function loadGiftSuggestionRules(): Promise<SuggestionRule[]> {
  const rules = await db
    .select()
    .from(giftSuggestionRules)
    .where(eq(giftSuggestionRules.isActive, true))
  if (rules.length === 0) return []

  const links = await db
    .select({ ruleId: giftSuggestionRuleProducts.ruleId, productId: giftSuggestionRuleProducts.productId })
    .from(giftSuggestionRuleProducts)
    .where(inArray(giftSuggestionRuleProducts.ruleId, rules.map((r) => r.id)))
    .orderBy(asc(giftSuggestionRuleProducts.position))

  return rules.map((r) => ({
    id: r.id,
    name: r.name,
    occasion: r.occasion,
    keywords: r.keywords,
    startsOn: r.startsOn,
    endsOn: r.endsOn,
    priority: r.priority,
    isActive: r.isActive,
    productIds: links.filter((l) => l.ruleId === r.id).map((l) => l.productId),
  }))
}
