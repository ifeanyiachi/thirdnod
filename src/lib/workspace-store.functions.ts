import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, desc, sql, isNull } from 'drizzle-orm'
import { storeFulfillmentModeSchema, storeRedemptionStatusSchema } from '@/lib/schemas'
import { db } from './db'
import {
  workspaceStoreProducts,
  workspaceStoreRedemptions,
  workspaceMembers,
  users,
} from './db/schema'
import { requireWorkspaceMember, requirePermission } from './workspace-auth'
import { awardPoints } from './services/points'
import { storeInR2, optimizeImage, sanitizeFilename, replaceExtension } from './services/storage'

type WorkspaceAuthResult = Awaited<ReturnType<typeof requireWorkspaceMember>>

const ALLOWED_PRODUCT_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PRODUCT_IMAGE_MB = 5

// ── Upload product image ────────────────────────────────────────────────

export const uploadStoreProductImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const slug = formData.get('slug') as string | null
    if (!slug) throw new Error('Missing workspace slug')
    await requirePermission(slug, 'store.manage')

    const file = formData.get('file') as File | null
    if (!file) throw new Error('Missing file')
    if (!ALLOWED_PRODUCT_IMAGE_TYPES.includes(file.type)) {
      throw new Error(`File type not allowed: ${file.type}`)
    }
    if (file.size > MAX_PRODUCT_IMAGE_MB * 1024 * 1024) {
      throw new Error(`File too large (max ${MAX_PRODUCT_IMAGE_MB}MB)`)
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer())
    const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

    const baseName = sanitizeFilename(replaceExtension(file.name, ext))
    const key = `workspace-store/${crypto.randomUUID()}-${baseName}`
    const publicUrl = await storeInR2(key, data, contentType)

    return { publicUrl }
  })

// ── List store products ──────────────────────────────────────────────────

const listStoreProductsSchema = z.object({
  slug: z.string(),
  activeOnly: z.boolean().optional(),
})

export const listStoreProducts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => listStoreProductsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const conditions = [
      eq(workspaceStoreProducts.workspaceId, workspace.id),
      isNull(workspaceStoreProducts.deletedAt),
    ]
    if (data.activeOnly !== false) {
      conditions.push(eq(workspaceStoreProducts.isActive, true))
    }

    return db
      .select()
      .from(workspaceStoreProducts)
      .where(and(...conditions))
      .orderBy(
        asc(workspaceStoreProducts.displayOrder),
        asc(workspaceStoreProducts.name),
      )
      .limit(500)
  })

// ── Get single product ───────────────────────────────────────────────────

const getProductSchema = z.object({
  slug: z.string(),
  productId: z.uuid(),
})

export const getStoreProduct = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getProductSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const [product] = await db
      .select()
      .from(workspaceStoreProducts)
      .where(
        and(
          eq(workspaceStoreProducts.id, data.productId),
          eq(workspaceStoreProducts.workspaceId, workspace.id),
          isNull(workspaceStoreProducts.deletedAt),
        ),
      )
      .limit(1)

    if (!product) throw new Error('Product not found')
    return product
  })

// ── Create product (admin) ───────────────────────────────────────────────

const createProductSchema = z.object({
  slug: z.string(),
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  imageUrl: z.string().max(500).optional(),
  category: z.string().max(100).optional(),
  pointsPrice: z.number().int().min(1).max(1000000),
  stockQuantity: z.number().int().min(0).nullable().optional(),
  fulfillmentMode: storeFulfillmentModeSchema.optional(),
})

export const createStoreProduct = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createProductSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'store.manage')

    const [product] = await db
      .insert(workspaceStoreProducts)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description ?? null,
        imageUrl: data.imageUrl ?? null,
        category: data.category ?? null,
        pointsPrice: data.pointsPrice,
        stockQuantity: data.stockQuantity ?? null,
        fulfillmentMode: data.fulfillmentMode ?? 'approval',
      })
      .returning()

    return product
  })

// ── Update product (admin) ───────────────────────────────────────────────

const updateProductSchema = z.object({
  slug: z.string(),
  productId: z.uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  category: z.string().max(100).nullable().optional(),
  pointsPrice: z.number().int().min(1).max(1000000).optional(),
  stockQuantity: z.number().int().min(0).nullable().optional(),
  fulfillmentMode: storeFulfillmentModeSchema.optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().min(0).optional(),
})

export const updateStoreProduct = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateProductSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'store.manage')

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description
    if (data.imageUrl !== undefined) updates.imageUrl = data.imageUrl
    if (data.category !== undefined) updates.category = data.category
    if (data.pointsPrice !== undefined) updates.pointsPrice = data.pointsPrice
    if (data.stockQuantity !== undefined) updates.stockQuantity = data.stockQuantity
    if (data.fulfillmentMode !== undefined) updates.fulfillmentMode = data.fulfillmentMode
    if (data.isActive !== undefined) updates.isActive = data.isActive
    if (data.displayOrder !== undefined) updates.displayOrder = data.displayOrder

    const [product] = await db
      .update(workspaceStoreProducts)
      .set(updates)
      .where(
        and(
          eq(workspaceStoreProducts.id, data.productId),
          eq(workspaceStoreProducts.workspaceId, workspace.id),
          isNull(workspaceStoreProducts.deletedAt),
        ),
      )
      .returning()

    if (!product) throw new Error('Product not found')
    return product
  })

// ── Delete product (admin, soft) ─────────────────────────────────────────

const deleteProductSchema = z.object({
  slug: z.string(),
  productId: z.uuid(),
})

export const deleteStoreProduct = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteProductSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'store.manage')

    const [product] = await db
      .update(workspaceStoreProducts)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(workspaceStoreProducts.id, data.productId),
          eq(workspaceStoreProducts.workspaceId, workspace.id),
          isNull(workspaceStoreProducts.deletedAt),
        ),
      )
      .returning()

    if (!product) throw new Error('Product not found')
    return { success: true }
  })

// ── Redeem store item ────────────────────────────────────────────────────

async function processRedemption(
  workspace: WorkspaceAuthResult['workspace'],
  member: WorkspaceAuthResult['member'],
  productId: string,
) {
  return db.transaction(async (tx) => {
    const [product] = await tx
      .select()
      .from(workspaceStoreProducts)
      .where(
        and(
          eq(workspaceStoreProducts.id, productId),
          eq(workspaceStoreProducts.workspaceId, workspace.id),
          eq(workspaceStoreProducts.isActive, true),
          isNull(workspaceStoreProducts.deletedAt),
        ),
      )
      .limit(1)

    if (!product) throw new Error('Product not found or unavailable')

    if (product.stockQuantity !== null && product.stockQuantity <= 0) {
      throw new Error('Out of stock')
    }

    const redemptionId = crypto.randomUUID()

    await awardPoints({
      workspaceId: workspace.id,
      memberId: member.id,
      balanceType: 'redeemable',
      type: 'redeemed',
      points: -product.pointsPrice,
      refType: 'store_redemption',
      refId: redemptionId,
      tx,
    })

    if (product.stockQuantity !== null) {
      const stockResult = await tx.execute(
        sql`UPDATE workspace_store_products
            SET stock_quantity = stock_quantity - 1, updated_at = now()
            WHERE id = ${productId} AND stock_quantity > 0
            RETURNING id`
      )

      if (!stockResult.rows.length) {
        throw new Error('Out of stock')
      }
    }

    const status = product.fulfillmentMode === 'auto' ? 'fulfilled' : 'pending_approval'

    const [redemption] = await tx
      .insert(workspaceStoreRedemptions)
      .values({
        id: redemptionId,
        workspaceId: workspace.id,
        memberId: member.id,
        storeProductId: product.id,
        pointsSpent: product.pointsPrice,
        status,
        fulfilledAt: status === 'fulfilled' ? new Date() : null,
      })
      .returning()

    return redemption
  })
}

const redeemSchema = z.object({
  slug: z.string(),
  productId: z.uuid(),
})

export const redeemStoreItem = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => redeemSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)
    return processRedemption(workspace, member, data.productId)
  })

// ── My redemptions ───────────────────────────────────────────────────────

const myRedemptionsSchema = z.object({
  slug: z.string(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
})

export const getMyRedemptions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => myRedemptionsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)
    const limit = data.limit ?? 20
    const offset = data.offset ?? 0

    const rows = await db
      .select({
        id: workspaceStoreRedemptions.id,
        pointsSpent: workspaceStoreRedemptions.pointsSpent,
        status: workspaceStoreRedemptions.status,
        fulfillmentNote: workspaceStoreRedemptions.fulfillmentNote,
        createdAt: workspaceStoreRedemptions.createdAt,
        fulfilledAt: workspaceStoreRedemptions.fulfilledAt,
        productName: workspaceStoreProducts.name,
        productImageUrl: workspaceStoreProducts.imageUrl,
        productCategory: workspaceStoreProducts.category,
      })
      .from(workspaceStoreRedemptions)
      .innerJoin(
        workspaceStoreProducts,
        eq(workspaceStoreProducts.id, workspaceStoreRedemptions.storeProductId),
      )
      .where(
        and(
          eq(workspaceStoreRedemptions.workspaceId, workspace.id),
          eq(workspaceStoreRedemptions.memberId, member.id),
        ),
      )
      .orderBy(desc(workspaceStoreRedemptions.createdAt))
      .limit(limit + 1)
      .offset(offset)

    const hasMore = rows.length > limit
    return {
      items: rows.slice(0, limit),
      hasMore,
      nextOffset: hasMore ? offset + limit : null,
    }
  })

// ── Fulfillment queue (admin) ────────────────────────────────────────────

const fulfillmentSchema = z.object({
  slug: z.string(),
  status: storeRedemptionStatusSchema.optional(),
})

export const getFulfillmentQueue = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => fulfillmentSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'fulfillment.manage')

    const conditions = [
      eq(workspaceStoreRedemptions.workspaceId, workspace.id),
    ]
    if (data.status) {
      conditions.push(eq(workspaceStoreRedemptions.status, data.status))
    }

    return db
      .select({
        id: workspaceStoreRedemptions.id,
        pointsSpent: workspaceStoreRedemptions.pointsSpent,
        status: workspaceStoreRedemptions.status,
        fulfillmentNote: workspaceStoreRedemptions.fulfillmentNote,
        createdAt: workspaceStoreRedemptions.createdAt,
        fulfilledAt: workspaceStoreRedemptions.fulfilledAt,
        productName: workspaceStoreProducts.name,
        productImageUrl: workspaceStoreProducts.imageUrl,
        memberName: users.name,
        memberEmail: users.email,
      })
      .from(workspaceStoreRedemptions)
      .innerJoin(
        workspaceStoreProducts,
        eq(workspaceStoreProducts.id, workspaceStoreRedemptions.storeProductId),
      )
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, workspaceStoreRedemptions.memberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(and(...conditions))
      .orderBy(asc(workspaceStoreRedemptions.createdAt))
      .limit(500)
  })

// ── Approve redemption (admin) ───────────────────────────────────────────

const redemptionActionSchema = z.object({
  slug: z.string(),
  redemptionId: z.uuid(),
  fulfillmentNote: z.string().max(1000).optional(),
})

export const approveRedemption = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => redemptionActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, session } = await requirePermission(data.slug, 'fulfillment.manage')

    const [updated] = await db
      .update(workspaceStoreRedemptions)
      .set({
        status: 'approved',
        handledByUserId: session.user.id,
        fulfillmentNote: data.fulfillmentNote ?? null,
      })
      .where(
        and(
          eq(workspaceStoreRedemptions.id, data.redemptionId),
          eq(workspaceStoreRedemptions.workspaceId, workspace.id),
          eq(workspaceStoreRedemptions.status, 'pending_approval'),
        ),
      )
      .returning()

    if (!updated) throw new Error('Redemption not found or not pending approval')
    return updated
  })

// ── Mark fulfilled (admin) ───────────────────────────────────────────────

export const markFulfilled = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => redemptionActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, session } = await requirePermission(data.slug, 'fulfillment.manage')

    const [updated] = await db
      .update(workspaceStoreRedemptions)
      .set({
        status: 'fulfilled',
        handledByUserId: session.user.id,
        fulfillmentNote: data.fulfillmentNote ?? null,
        fulfilledAt: new Date(),
      })
      .where(
        and(
          eq(workspaceStoreRedemptions.id, data.redemptionId),
          eq(workspaceStoreRedemptions.workspaceId, workspace.id),
          sql`${workspaceStoreRedemptions.status} IN ('pending_approval', 'approved')`,
        ),
      )
      .returning()

    if (!updated) throw new Error('Redemption not found or already processed')
    return updated
  })

// ── Reject redemption (admin) — refunds points + restores stock ──────────

async function processRejection(
  workspace: WorkspaceAuthResult['workspace'],
  session: WorkspaceAuthResult['session'],
  data: { redemptionId: string; fulfillmentNote?: string },
) {
  return await db.transaction(async (tx) => {
    const [redemption] = await tx
      .select({
        id: workspaceStoreRedemptions.id,
        memberId: workspaceStoreRedemptions.memberId,
        storeProductId: workspaceStoreRedemptions.storeProductId,
        pointsSpent: workspaceStoreRedemptions.pointsSpent,
        status: workspaceStoreRedemptions.status,
        productStockQuantity: workspaceStoreProducts.stockQuantity,
      })
      .from(workspaceStoreRedemptions)
      .innerJoin(
        workspaceStoreProducts,
        eq(workspaceStoreProducts.id, workspaceStoreRedemptions.storeProductId),
      )
      .where(
        and(
          eq(workspaceStoreRedemptions.id, data.redemptionId),
          eq(workspaceStoreRedemptions.workspaceId, workspace.id),
        ),
      )
      .for('update')
      .limit(1)

    if (!redemption) throw new Error('Redemption not found')
    if (redemption.status === 'rejected' || redemption.status === 'cancelled' || redemption.status === 'fulfilled') {
      throw new Error('Cannot reject a redemption that is already ' + redemption.status)
    }

    await awardPoints({
      workspaceId: workspace.id,
      memberId: redemption.memberId,
      balanceType: 'redeemable',
      type: 'refund',
      points: redemption.pointsSpent,
      refType: 'store_redemption_refund',
      refId: redemption.id,
    })

    if (redemption.productStockQuantity !== null) {
      await tx.execute(
        sql`UPDATE workspace_store_products
            SET stock_quantity = stock_quantity + 1, updated_at = now()
            WHERE id = ${redemption.storeProductId}`
      )
    }

    const [updated] = await tx
      .update(workspaceStoreRedemptions)
      .set({
        status: 'rejected',
        handledByUserId: session.user.id,
        fulfillmentNote: data.fulfillmentNote ?? null,
      })
      .where(eq(workspaceStoreRedemptions.id, data.redemptionId))
      .returning()

    return updated
  })
}

export const rejectRedemption = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => redemptionActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, session } = await requirePermission(data.slug, 'fulfillment.manage')
    return processRejection(workspace, session, data)
  })
