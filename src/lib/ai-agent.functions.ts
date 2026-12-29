import { z } from 'zod/v4'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText, Output } from 'ai'
import { readSession } from './active-session'
import { db } from './db'
import { aiAgentSettings } from './db/schema'
import { guestAiAllowed, type VisibilityConfig } from './ai-agent.types'
import { OCCASIONS } from './occasions'
import { descriptionText } from './product-description'
import { aiConnection, openRouterUrl, reserveAiMessage } from './services/ai-usage'

export const getAiAgentVisibility = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [settings] = await db
      .select({
        visibility: aiAgentSettings.visibility,
        greetingMessage: aiAgentSettings.greetingMessage,
        sessionMessageLimit: aiAgentSettings.sessionMessageLimit,
        chatIconUrl: aiAgentSettings.chatIconUrl,
      })
      .from(aiAgentSettings)
      .where(eq(aiAgentSettings.id, 'default'))
      .limit(1)

    if (!settings) {
      return {
        visibility: {} as VisibilityConfig,
        greetingMessage: null,
        sessionMessageLimit: null,
        chatIconUrl: null,
      }
    }

    return settings
  },
)

const TONE_LABELS: Record<string, string> = {
  warm: 'warm and caring',
  professional: 'professional and polished',
  playful: 'playful and lighthearted',
  poetic: 'poetic and lyrical',
  heartfelt: 'deeply heartfelt and emotional',
  concise: 'concise yet meaningful',
}

const enhanceInputSchema = z.object({
  message: z.string().min(1).max(5000),
  tone: z.enum(['warm', 'professional', 'playful', 'poetic', 'heartfelt', 'concise']),
})

const giftRecommendationSchema = z.object({
  occasion: z.string().nullable(),
  productIds: z.array(z.string()).max(3),
})

/**
 * The model for an AI feature in the nod composer (Enhance, gift suggestions),
 * after the access checks they share: guests follow the admin's "Require
 * authentication" toggle for nod creation. Takes one message out of the caller's
 * allowance, so call it only when the AI is about to be used. Throws when AI
 * can't be used; null when `isOn` says the admin turned the feature off.
 */
async function prepareComposerAi(isOn: (settings: typeof aiAgentSettings.$inferSelect) => boolean = () => true) {
  const headers = getRequestHeaders()
  const { session, suspended } = await readSession(headers)
  if (suspended) throw new Error('Account suspended')

  const [settings] = await db
    .select()
    .from(aiAgentSettings)
    .where(eq(aiAgentSettings.id, 'default'))
    .limit(1)

  if (!session && !guestAiAllowed(settings?.visibility, 'nodCreation')) throw new Error('Unauthorized')

  const connection = aiConnection(settings)
  if (!settings || !connection) throw new Error('AI is not available right now')
  if (!isOn(settings)) return null

  if (!(await reserveAiMessage(session?.user.id ?? null, headers, settings))) {
    throw new Error(session ? 'You’ve reached your AI limit. Please try again later.' : 'AI limit reached. Create an account to keep using AI.')
  }

  return createOpenAI({ baseURL: openRouterUrl(), apiKey: connection.apiKey })(connection.model)
}

export const enhanceMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => enhanceInputSchema.parse(data))
  .handler(async ({ data }) => {
    const model = await prepareComposerAi()
    if (!model) throw new Error('AI is not available right now')
    const toneDescription = TONE_LABELS[data.tone] ?? data.tone

    try {
      const result = await generateText({
        model,
        system: `You are a message enhancement assistant. Rewrite the user's message in a ${toneDescription} tone. Return ONLY the rewritten message — no preamble, no quotes, no explanation. Preserve the core meaning and intent. Keep the length similar unless the tone is "concise", in which case make it shorter while keeping the emotional core.`,
        prompt: data.message,
        maxOutputTokens: 512,
        temperature: 0.8,
      })

      return { enhanced: result.text }
    } catch (e) {
      // The AI company's own message can name our key or plan, so it stays in the log.
      console.error('[ai] Rewriting a message failed:', e)
      throw new Error('We couldn’t rewrite your message. Please try again.', { cause: e })
    }
  })

export type GiftRecommendationCandidate = {
  id: string
  name: string
  description: string | null
  category: string | null
  price: number
  currencyCode: string
}

/**
 * The AI reads a nod and returns its occasion and up to 3 product ids from
 * `candidates`. Server-only; `getSendRowGifts` in shop.functions.ts validates
 * the result and merges it with the admin rules. Returns null when the admin
 * turned AI gift suggestions off. Throws when AI can't be used or the call
 * takes longer than `timeoutMs`.
 */
export const recommendGifts = createServerOnlyFn(
  async ({
    message,
    recipientName,
    candidates,
    timeoutMs,
  }: {
    message: string
    recipientName: string
    candidates: GiftRecommendationCandidate[]
    timeoutMs: number
  }): Promise<{ occasion: string | null; productIds: string[] } | null> => {
    const model = await prepareComposerAi((settings) => settings.giftSuggestionsEnabled)
    if (!model) return null

    const catalog = candidates
      .map((c) =>
        [
          c.id,
          c.name,
          c.category ?? '',
          `${c.currencyCode} ${c.price}`,
          descriptionText(c.description).replace(/\s+/g, ' ').slice(0, 200),
        ].join(' | '),
      )
      .join('\n')

    const { output } = await generateText({
      model,
      output: Output.object({ schema: giftRecommendationSchema }),
      system: `You pick gifts to send with a short personal note ("a nod"). Read the note, decide its occasion, and choose up to 3 products from the catalog that suit the note and the recipient. Prefer a range of prices. Use only ids from the catalog. The occasion is one of: ${OCCASIONS.map((o) => o.key).join(', ')}; use null if none fits.

Catalog (id | name | category | price | description):
${catalog}`,
      prompt: `Recipient: ${recipientName || 'unknown'}\n\nNote:\n${message}`,
      maxOutputTokens: 300,
      temperature: 0.3,
      timeout: timeoutMs,
    })

    return output
  },
)
