import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { createOpenAI } from '@ai-sdk/openai'
import {
  streamText,
  toUIMessageStream,
  createUIMessageStreamResponse,
  type ModelMessage,
} from 'ai'
import {
  eq,
  and,
  or,
  isNull,
  ilike,
  inArray,
  asc,
  desc,
  sql,
} from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import {
  aiAgentSettings,
  aiAgentUsage,
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
  vendors,
} from '@/lib/db/schema'

const bodySchema = z.object({
  messages: z.array(z.record(z.string(), z.unknown())),
  nodContext: z
    .object({
      message: z.string().optional().default(''),
      recipientName: z.string().optional().default(''),
      giftItems: z.array(z.record(z.string(), z.unknown())).optional().default([]),
    })
    .optional(),
  placement: z.string().optional().default('nodCreation'),
})

function buildSystemPrompt(
  adminInstructions: string | null,
  nodContext?: { message: string; recipientName: string; giftItems: Array<Record<string, unknown>> },
  allowAddGifts?: boolean,
) {
  const parts = [
    `You are Thirdnod's friendly gift and message assistant. You help users write heartfelt nod messages and find the perfect gifts from our catalog.`,
    `When suggesting messages, offer different tones: warm, playful, professional, poetic, or heartfelt. Always wrap suggested messages in a markdown code block so the user can easily copy them.`,
    `Keep responses concise and conversational. Only recommend products you find via the searchProducts tool — never invent product names or prices.`,
  ]

  if (adminInstructions) {
    parts.push(`Additional instructions: ${adminInstructions}`)
  }

  if (nodContext) {
    const contextLines: string[] = []
    if (nodContext.recipientName) {
      contextLines.push(`Recipient: ${nodContext.recipientName}`)
    }
    if (nodContext.message) {
      contextLines.push(
        `Current message draft: ${nodContext.message.slice(0, 500)}`,
      )
    }
    if (nodContext.giftItems.length > 0) {
      const names = nodContext.giftItems
        .map((g) => g.productName || 'Unknown')
        .join(', ')
      contextLines.push(`Already selected gifts: ${names}`)
    }
    if (contextLines.length > 0) {
      parts.push(`Current nod context:\n${contextLines.join('\n')}`)
    }
  }

  if (allowAddGifts) {
    parts.push(
      `You can add gifts directly to the user's nod using the addGiftToNod tool. When the user agrees to add a product, use this tool with the product details from your search results.`,
    )
  }

  return parts.join('\n\n')
}

function getPeriodStart(period: string): Date {
  const now = new Date()
  switch (period) {
    case 'daily':
      return new Date(now.getFullYear(), now.getMonth(), now.getDate())
    case 'weekly': {
      const day = now.getDay()
      const diff = now.getDate() - day + (day === 0 ? -6 : 1)
      return new Date(now.getFullYear(), now.getMonth(), diff)
    }
    case 'monthly':
      return new Date(now.getFullYear(), now.getMonth(), 1)
    default:
      return new Date(now.getFullYear(), now.getMonth(), now.getDate())
  }
}

export const Route = createFileRoute('/api/ai/chat')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const session = await auth.api.getSession({
          headers: request.headers,
        })
        if (!session?.user) {
          return new Response('Unauthorized', { status: 401 })
        }

        const [settings] = await db
          .select()
          .from(aiAgentSettings)
          .where(eq(aiAgentSettings.id, 'default'))
          .limit(1)

        if (!settings?.openrouterApiKey) {
          return new Response('AI agent not configured', { status: 503 })
        }

        const activeModel =
          settings.activeModelSlot === 'b'
            ? settings.modelSlotB
            : settings.modelSlotA

        if (!activeModel) {
          return new Response('No model configured', { status: 503 })
        }

        // Rate limit check
        if (settings.userMessageLimit && settings.userLimitPeriod) {
          const limitExpired =
            settings.userLimitExpiresAt &&
            new Date() > settings.userLimitExpiresAt

          if (!limitExpired) {
            const [usage] = await db
              .select()
              .from(aiAgentUsage)
              .where(eq(aiAgentUsage.userId, session.user.id))
              .limit(1)

            if (usage) {
              const periodStart = getPeriodStart(settings.userLimitPeriod)

              if (usage.periodStart < periodStart) {
                await db
                  .update(aiAgentUsage)
                  .set({
                    messageCount: 0,
                    periodStart,
                    updatedAt: new Date(),
                  })
                  .where(eq(aiAgentUsage.id, usage.id))
              } else if (usage.messageCount >= settings.userMessageLimit) {
                return Response.json(
                  { error: 'Rate limit exceeded. Please try again later.' },
                  { status: 429 },
                )
              }
            }
          }
        }

        // Increment usage
        const now = new Date()
        const [existingUsage] = await db
          .select()
          .from(aiAgentUsage)
          .where(eq(aiAgentUsage.userId, session.user.id))
          .limit(1)

        if (existingUsage) {
          await db
            .update(aiAgentUsage)
            .set({ messageCount: existingUsage.messageCount + 1, updatedAt: now })
            .where(eq(aiAgentUsage.id, existingUsage.id))
        } else {
          await db
            .insert(aiAgentUsage)
            .values({ userId: session.user.id, messageCount: 1, periodStart: now })
        }

        // Parse body
        const body = bodySchema.parse(await request.json())

        const systemPrompt = buildSystemPrompt(
          settings.systemInstructions,
          body.nodContext,
          settings.allowAddGiftsFromChat ?? true,
        )

        const openrouter = createOpenAI({
          baseURL: 'https://openrouter.ai/api/v1',
          apiKey: settings.openrouterApiKey,
        })

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const tools: Record<string, any> = {
          searchProducts: {
            description:
              'Search the product catalog for gift recommendations. Use this when the user asks about gifts, products, or what to buy.',
            inputSchema: z.object({
              query: z
                .string()
                .describe('Search term for products, e.g. "chocolate", "candle", "jewelry"'),
              categoryId: z
                .string()
                .uuid()
                .optional()
                .describe('Filter by category ID'),
            }),
            execute: async ({
              query,
              categoryId,
            }: {
              query: string
              categoryId?: string
            }) => {
              const conditions = [
                isNull(products.deletedAt),
                eq(products.status, 'active'),
                sql`${products.stockQuantity} > 0`,
                or(
                  eq(vendors.isActive, true),
                  isNull(products.vendorId),
                )!,
              ]

              if (query) {
                const escaped = query.replace(/[%_\\]/g, '\\$&')
                conditions.push(
                  or(
                    ilike(products.name, `%${escaped}%`),
                    ilike(products.description, `%${escaped}%`),
                  )!,
                )
              }

              if (categoryId) {
                const assignments = await db
                  .select({
                    productId: productCategoryAssignments.productId,
                  })
                  .from(productCategoryAssignments)
                  .where(
                    eq(productCategoryAssignments.categoryId, categoryId),
                  )
                const productIds = assignments.map((a) => a.productId)
                if (productIds.length === 0) return { products: [] }
                conditions.push(inArray(products.id, productIds))
              }

              const rows = await db
                .select({
                  id: products.id,
                  name: products.name,
                  slug: products.slug,
                  basePrice: products.basePrice,
                  salePrice: products.salePrice,
                  currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
                  productType: products.productType,
                })
                .from(products)
                .leftJoin(vendors, eq(products.vendorId, vendors.id))
                .where(and(...conditions))
                .orderBy(
                  desc(products.isFeatured),
                  asc(products.displayOrder),
                )
                .limit(10)

              if (rows.length === 0) return { products: [] }

              const ids = rows.map((r) => r.id)
              const [images, variants] = await Promise.all([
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
                    id: productVariants.id,
                    productId: productVariants.productId,
                    name: productVariants.name,
                    priceAdjustment: productVariants.priceAdjustment,
                  })
                  .from(productVariants)
                  .where(
                    and(
                      inArray(productVariants.productId, ids),
                      eq(productVariants.isActive, true),
                    ),
                  ),
              ])

              const imageMap = new Map(
                images.map((i) => [i.productId, i.imageUrl]),
              )
              const variantMap = new Map<string, typeof variants>()
              for (const v of variants) {
                const existing = variantMap.get(v.productId) ?? []
                existing.push(v)
                variantMap.set(v.productId, existing)
              }

              return {
                products: rows.map((r) => ({
                  id: r.id,
                  name: r.name,
                  slug: r.slug,
                  basePrice: r.basePrice,
                  salePrice: r.salePrice,
                  currencyCode: r.currencyCode,
                  productType: r.productType,
                  primaryImageUrl: imageMap.get(r.id) ?? null,
                  variants: variantMap.get(r.id) ?? [],
                })),
              }
            },
          },
          getProductCategories: {
            description:
              'Get available product categories. Use this to understand what types of gifts are available.',
            inputSchema: z.object({}),
            execute: async () => {
              const categories = await db
                .select({
                  id: productCategories.id,
                  name: productCategories.name,
                })
                .from(productCategories)
                .where(eq(productCategories.isActive, true))
                .orderBy(
                  asc(productCategories.displayOrder),
                  asc(productCategories.name),
                )

              return { categories }
            },
          },
        }

        if (settings.allowAddGiftsFromChat) {
          tools.addGiftToNod = {
            description:
              'Add a gift item to the user\'s nod. Use this when the user confirms they want to add a specific product. The client will handle applying it to the nod form.',
            inputSchema: z.object({
              productId: z.string().uuid(),
              productName: z.string(),
              productSlug: z.string(),
              imageUrl: z.string().nullable(),
              currencyCode: z.string(),
              unitPrice: z.string(),
              originalPrice: z.string().nullable(),
              variantId: z.string().uuid().nullable(),
              variantName: z.string().nullable(),
              quantity: z.number().int().min(1).default(1),
            }),
            execute: async (params: {
              productId: string
              productName: string
              productSlug: string
              imageUrl: string | null
              currencyCode: string
              unitPrice: string
              originalPrice: string | null
              variantId: string | null
              variantName: string | null
              quantity: number
            }) => {
              return {
                id: crypto.randomUUID(),
                ...params,
              }
            },
          }
        }

        const result = streamText({
          model: openrouter(activeModel),
          system: systemPrompt,
          messages: body.messages as ModelMessage[],
          tools,
          temperature: settings.temperature ?? 0.7,
          maxOutputTokens: settings.maxTokens ?? 1024,
        })

        return createUIMessageStreamResponse({
          stream: toUIMessageStream({
            stream: result.stream,
            tools,
          }),
        })
      },
    },
  },
})
