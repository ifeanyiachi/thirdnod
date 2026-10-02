import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { createOpenAI } from '@ai-sdk/openai'
import {
  streamText,
  toUIMessageStream,
  createUIMessageStreamResponse,
  convertToModelMessages,
  type UIMessage,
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
import { guestAiAllowed, guestAiRateLimit } from '@/lib/ai-agent.types'
import { rateLimitByIp } from '@/lib/rate-limit'
import { decrypt } from '@/lib/crypto'
import { db } from '@/lib/db'
import { apiError, getRequestId, hasExceededBodyLimit } from '@/lib/api-v1'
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

const MAX_AI_REQUEST_BYTES = 64 * 1024
const AI_TIMEOUT_MS = 60_000

function buildSystemPrompt(
  adminInstructions: string | null,
  nodContext?: { message: string; recipientName: string; giftItems: Array<Record<string, unknown>> },
  allowAddGifts?: boolean,
) {
  const parts = [
    // Role
    `You are Thirdnod's friendly gift and message assistant. You help users write heartfelt nod messages and find the perfect gifts.`,

    // Conversation rules
    `CONVERSATION RULES:
- Answer what the user is asking right now. Do not repeat prior suggestions.
- If the user moves on to a new topic (e.g. from messages to gifts), follow their lead — do not circle back.
- Keep responses concise. One task per response unless the user asks for more.
- Ask a short clarifying question when needed instead of guessing.`,

    // Message writing
    `MESSAGE WRITING:
- Only suggest messages when the user asks for help writing one.
- Offer 2-3 tones (warm, playful, professional, poetic, or heartfelt) and let the user pick.
- Wrap each suggested message in a markdown code block so they can copy it.
- After the user picks or moves on, stop offering more message options.`,

    // Gift recommendations — critical rule
    `GIFT RECOMMENDATIONS:
- NEVER suggest, name, or describe products from your own knowledge. You do not know what is in the store.
- To find gifts, ALWAYS call the searchProducts tool first, then present only what it returns.
- If searchProducts returns no results, say so honestly — do not improvise alternatives.
- When the user asks for gift ideas, immediately call searchProducts with a relevant query. Do not list hypothetical products before searching.
- Present product results naturally in your response text. The tool results are rendered as cards in the UI automatically — do not duplicate them as a text list.`,
  ]

  if (adminInstructions) {
    parts.push(`ADDITIONAL INSTRUCTIONS:\n${adminInstructions}`)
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
      parts.push(`CURRENT NOD CONTEXT:\n${contextLines.join('\n')}`)
    }
  }

  if (allowAddGifts) {
    parts.push(
      `ADDING GIFTS:\nYou can add gifts directly to the user's nod using the addGiftToNod tool. When the user confirms they want a specific product from the search results, use this tool with that product's details.`,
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

async function reserveAiUsage(
  userId: string,
  settings: {
    userMessageLimit: number | null
    userLimitPeriod: string | null
    userLimitExpiresAt: Date | null
  },
) {
  if (!settings.userMessageLimit || !settings.userLimitPeriod) return true
  if (settings.userLimitExpiresAt && new Date() > settings.userLimitExpiresAt) return true

  const periodStart = getPeriodStart(settings.userLimitPeriod)
  return db.transaction(async (tx) => {
    await tx
      .insert(aiAgentUsage)
      .values({ userId, messageCount: 0, periodStart })
      .onConflictDoNothing({ target: aiAgentUsage.userId })

    const [usage] = await tx
      .select()
      .from(aiAgentUsage)
      .where(eq(aiAgentUsage.userId, userId))
      .for('update')
      .limit(1)

    if (!usage) return false
    if (usage.periodStart < periodStart) {
      await tx
        .update(aiAgentUsage)
        .set({ messageCount: 1, periodStart, updatedAt: new Date() })
        .where(eq(aiAgentUsage.id, usage.id))
      return true
    }
    if (usage.messageCount >= settings.userMessageLimit!) return false

    await tx
      .update(aiAgentUsage)
      .set({ messageCount: usage.messageCount + 1, updatedAt: new Date() })
      .where(eq(aiAgentUsage.id, usage.id))
    return true
  })
}

export const Route = createFileRoute('/api/ai/chat')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const requestId = getRequestId(request)
        try {
          if (hasExceededBodyLimit(request, MAX_AI_REQUEST_BYTES)) {
            return apiError(413, 'BAD_REQUEST', 'Request body is too large', requestId)
          }

          const session = await auth.api.getSession({
            headers: request.headers,
          })

          const [settings] = await db
            .select()
            .from(aiAgentSettings)
            .where(eq(aiAgentSettings.id, 'default'))
            .limit(1)

          if (!settings?.openrouterApiKey) {
            return apiError(503, 'INTERNAL_ERROR', 'AI agent not configured', requestId)
          }

          // Ensure the API key is decrypted — the encryptedText custom type may
          // silently fail to decrypt in some server contexts, returning ciphertext.
          let apiKey = settings.openrouterApiKey
          if (!apiKey.startsWith('sk-')) {
            const parts = apiKey.split(':')
            if (parts.length === 3) {
              apiKey = decrypt(apiKey)
            }
          }

          const activeModel =
            settings.activeModelSlot === 'b'
              ? settings.modelSlotB
              : settings.modelSlotA

          if (!activeModel) {
            return apiError(503, 'INTERNAL_ERROR', 'No model configured', requestId)
          }

          let body
          try {
            const rawBody = await request.text()
            if (new TextEncoder().encode(rawBody).byteLength > MAX_AI_REQUEST_BYTES) {
              return apiError(413, 'BAD_REQUEST', 'Request body is too large', requestId)
            }
            body = bodySchema.parse(JSON.parse(rawBody))
          } catch {
            return apiError(400, 'BAD_REQUEST', 'Invalid request format', requestId)
          }

          // Guests follow the admin's "Require authentication" toggle for the
          // placement, and the admin's per-IP guest limit instead of the
          // per-user quota.
          if (!session?.user && !guestAiAllowed(settings.visibility, body.placement)) {
            return apiError(401, 'UNAUTHORIZED', 'Unauthorized', requestId)
          }

          const guestLimit = guestAiRateLimit(settings)
          const allowed = session?.user
            ? await reserveAiUsage(session.user.id, settings)
            : !guestLimit || (await rateLimitByIp(request, guestLimit)).ok
          if (!allowed) {
            return apiError(429, 'RATE_LIMITED', 'Rate limit exceeded. Please try again later.', requestId)
          }

          const systemPrompt = buildSystemPrompt(
            settings.systemInstructions,
            body.nodContext,
            settings.allowAddGiftsFromChat ?? true,
          )

          const openrouter = createOpenAI({
            baseURL: 'https://openrouter.ai/api/v1',
            apiKey,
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
                const baseConditions = [
                  isNull(products.deletedAt),
                  eq(products.status, 'active'),
                  sql`${products.stockQuantity} > 0`,
                  or(
                    eq(vendors.isActive, true),
                    isNull(products.vendorId),
                  )!,
                ]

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
                  baseConditions.push(inArray(products.id, productIds))
                }

                const selectFields = {
                  id: products.id,
                  name: products.name,
                  slug: products.slug,
                  basePrice: products.basePrice,
                  salePrice: products.salePrice,
                  currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
                  productType: products.productType,
                }

                const runQuery = (conditions: typeof baseConditions) =>
                  db
                    .select(selectFields)
                    .from(products)
                    .leftJoin(vendors, eq(products.vendorId, vendors.id))
                    .where(and(...conditions))
                    .orderBy(
                      desc(products.isFeatured),
                      asc(products.displayOrder),
                    )
                    .limit(10)

                let rows = await (() => {
                  if (!query) return runQuery(baseConditions)
                  const escaped = query.replace(/[%_\\]/g, '\\$&')
                  return runQuery([
                    ...baseConditions,
                    or(
                      ilike(products.name, `%${escaped}%`),
                      ilike(products.description, `%${escaped}%`),
                    )!,
                  ])
                })()

                // Broad queries like "gifts" may not match any product names —
                // fall back to showing all active products since the entire catalog is gifts.
                if (rows.length === 0 && query) {
                  rows = await runQuery(baseConditions)
                }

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
                productId: z.uuid(),
                productName: z.string(),
                productSlug: z.string(),
                imageUrl: z.string().nullable(),
                currencyCode: z.string(),
                unitPrice: z.string(),
                originalPrice: z.string().nullable(),
                variantId: z.uuid().nullable(),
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

          const chatMessages = (body.messages as unknown as UIMessage[]).filter(
            (m) => m.id !== 'greeting',
          )
          const modelMessages = await convertToModelMessages(chatMessages)

          let result
          try {
            result = streamText({
              model: openrouter(activeModel),
              system: systemPrompt,
              messages: modelMessages,
              tools,
              temperature: settings.temperature ?? 0.7,
              maxOutputTokens: settings.maxTokens ?? 1024,
              abortSignal: AbortSignal.any([
                request.signal,
                AbortSignal.timeout(AI_TIMEOUT_MS),
              ]),
            })
          } catch (e) {
            const message = e instanceof Error ? e.message : 'AI service error'
            return apiError(502, 'INTERNAL_ERROR', `Failed to connect to AI service: ${message}`, requestId)
          }

          return createUIMessageStreamResponse({
            stream: toUIMessageStream({
              stream: result.stream,
              tools,
              onError: (error) => {
                console.error('[ai/chat] Stream error:', error)
                return error instanceof Error ? error.message : 'An error occurred.'
              },
            }),
            headers: { 'x-request-id': requestId },
          })
        } catch (e) {
          console.error('[ai/chat] Unhandled error:', e)
          return apiError(500, 'INTERNAL_ERROR', 'Internal server error', requestId)
        }
      },
    },
  },
})
