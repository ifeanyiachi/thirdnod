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
import { readSession } from '@/lib/active-session'
import { guestAiAllowed } from '@/lib/ai-agent.types'
import { aiConnection, openRouterUrl, reserveAiMessage } from '@/lib/services/ai-usage'
import { db } from '@/lib/db'
import { apiError, getRequestId, hasExceededBodyLimit } from '@/lib/api-v1'
import {
  aiAgentSettings,
  products,
  productVariants,
  productImages,
  productCategories,
  productCategoryAssignments,
  vendors,
} from '@/lib/db/schema'

/**
 * The only parts of a chat message we pass to the AI. The AI library downloads the address in a
 * file part from our server, so anything not listed here is dropped, never passed on.
 */
const partSchema = z.union([
  z.object({ type: z.literal('text'), text: z.string().max(8000) }),
  z.object({
    type: z.enum(['tool-searchProducts', 'tool-getProductCategories', 'tool-addGiftToNod']),
    toolCallId: z.string().max(200),
    state: z.literal('output-available'),
    input: z.record(z.string(), z.unknown()),
    output: z.record(z.string(), z.unknown()),
  }),
])

const messageSchema = z.object({
  id: z.string().max(200),
  role: z.enum(['user', 'assistant']),
  parts: z
    .array(z.unknown())
    .max(100)
    .transform((parts) => parts.flatMap((part) => partSchema.safeParse(part).data ?? [])),
})

const bodySchema = z.object({
  messages: z
    .array(messageSchema)
    .max(200)
    .transform((messages) => messages.filter((m) => m.id !== 'greeting' && m.parts.length > 0))
    .refine((messages) => messages.at(-1)?.role === 'user'),
  nodContext: z
    .object({
      message: z.string().optional().default(''),
      recipientName: z.string().max(255).optional().default(''),
      giftItems: z.array(z.object({ productName: z.string().max(255).optional() })).max(50).optional().default([]),
    })
    .optional(),
  placement: z.enum(['nodCreation', 'shop', 'workspaceNods']).optional().default('nodCreation'),
})

const MAX_AI_REQUEST_BYTES = 64 * 1024
const AI_TIMEOUT_MS = 60_000
// The AI company's own message can name our key or plan, so it stays in the log.
const AI_FAILED = 'Something went wrong. Please try again.'

function buildSystemPrompt(
  adminInstructions: string | null,
  nodContext?: { message: string; recipientName: string; giftItems: Array<{ productName?: string }> },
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

export const Route = createFileRoute('/api/ai/chat')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const requestId = getRequestId(request)
        try {
          if (hasExceededBodyLimit(request, MAX_AI_REQUEST_BYTES)) {
            return apiError(413, 'BAD_REQUEST', 'Request body is too large', requestId)
          }

          const { session, suspended } = await readSession(request.headers)
          if (suspended) return apiError(403, 'FORBIDDEN', 'Account suspended', requestId)

          const [settings] = await db
            .select()
            .from(aiAgentSettings)
            .where(eq(aiAgentSettings.id, 'default'))
            .limit(1)

          const connection = aiConnection(settings)
          if (!settings || !connection) {
            return apiError(503, 'INTERNAL_ERROR', 'AI is not available right now', requestId)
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
          if (!session && !guestAiAllowed(settings.visibility, body.placement)) {
            return apiError(401, 'UNAUTHORIZED', 'Unauthorized', requestId)
          }

          if (!(await reserveAiMessage(session?.user.id ?? null, request.headers, settings))) {
            return apiError(429, 'RATE_LIMITED', 'You’ve reached your AI limit. Please try again later.', requestId)
          }

          const systemPrompt = buildSystemPrompt(
            settings.systemInstructions,
            body.nodContext,
            settings.allowAddGiftsFromChat ?? true,
          )

          const openrouter = createOpenAI({
            baseURL: openRouterUrl(),
            apiKey: connection.apiKey,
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

          const modelMessages = await convertToModelMessages(body.messages as unknown as UIMessage[])

          let result
          try {
            result = streamText({
              model: openrouter(connection.model),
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
            console.error('[ai/chat] Starting the reply failed:', e)
            return apiError(502, 'INTERNAL_ERROR', AI_FAILED, requestId)
          }

          return createUIMessageStreamResponse({
            stream: toUIMessageStream({
              stream: result.stream,
              tools,
              onError: (error) => {
                console.error('[ai/chat] Stream error:', error)
                return AI_FAILED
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
