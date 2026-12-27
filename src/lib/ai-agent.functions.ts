import { z } from 'zod/v4'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq } from 'drizzle-orm'
import { createOpenAI } from '@ai-sdk/openai'
import { generateText, Output } from 'ai'
import { auth } from './auth'
import { db } from './db'
import { aiAgentSettings, aiAgentUsage } from './db/schema'
import { decrypt } from './crypto'
import { guestAiAllowed, guestAiRateLimit, type VisibilityConfig } from './ai-agent.types'
import { rateLimitByHeaders } from './rate-limit'
import { OCCASIONS } from './occasions'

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

export const checkAiRateLimit = createServerFn({ method: 'POST' }).handler(
  async () => {
    const headers = getRequestHeaders()
    const session = await auth.api.getSession({ headers })
    if (!session?.user) throw new Error('Unauthorized')

    const [settings] = await db
      .select({
        userMessageLimit: aiAgentSettings.userMessageLimit,
        userLimitPeriod: aiAgentSettings.userLimitPeriod,
        userLimitExpiresAt: aiAgentSettings.userLimitExpiresAt,
      })
      .from(aiAgentSettings)
      .where(eq(aiAgentSettings.id, 'default'))
      .limit(1)

    if (!settings?.userMessageLimit || !settings.userLimitPeriod) {
      return { allowed: true, remaining: null }
    }

    if (
      settings.userLimitExpiresAt &&
      new Date() > settings.userLimitExpiresAt
    ) {
      return { allowed: true, remaining: null }
    }

    const [usage] = await db
      .select()
      .from(aiAgentUsage)
      .where(eq(aiAgentUsage.userId, session.user.id))
      .limit(1)

    if (!usage) {
      return { allowed: true, remaining: settings.userMessageLimit }
    }

    const periodStart = getPeriodStart(settings.userLimitPeriod)

    if (usage.periodStart < periodStart) {
      await db
        .update(aiAgentUsage)
        .set({ messageCount: 0, periodStart, updatedAt: new Date() })
        .where(eq(aiAgentUsage.id, usage.id))
      return { allowed: true, remaining: settings.userMessageLimit }
    }

    const remaining = settings.userMessageLimit - usage.messageCount
    return { allowed: remaining > 0, remaining: Math.max(0, remaining) }
  },
)

export const incrementAiUsage = createServerFn({ method: 'POST' }).handler(
  async () => {
    const headers = getRequestHeaders()
    const session = await auth.api.getSession({ headers })
    if (!session?.user) throw new Error('Unauthorized')

    const [existing] = await db
      .select()
      .from(aiAgentUsage)
      .where(eq(aiAgentUsage.userId, session.user.id))
      .limit(1)

    const now = new Date()

    if (existing) {
      await db
        .update(aiAgentUsage)
        .set({
          messageCount: existing.messageCount + 1,
          updatedAt: now,
        })
        .where(eq(aiAgentUsage.id, existing.id))
    } else {
      await db.insert(aiAgentUsage).values({
        userId: session.user.id,
        messageCount: 1,
        periodStart: now,
      })
    }

    return { success: true }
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
  message: z.string().min(1),
  tone: z.enum(['warm', 'professional', 'playful', 'poetic', 'heartfelt', 'concise']),
})

const giftRecommendationSchema = z.object({
  occasion: z.string().nullable(),
  productIds: z.array(z.string()).max(3),
})

/**
 * The model for an AI feature in the nod composer (Enhance, gift suggestions),
 * after the access checks they share: guests follow the admin's "Require
 * authentication" toggle for nod creation and the per-IP guest limit;
 * signed-in users their per-user quota. Throws when AI can't be used.
 * Call `recordUsage` after a successful call.
 */
async function prepareComposerAi() {
  const headers = getRequestHeaders()
  const session = await auth.api.getSession({ headers })

  const [settings] = await db
    .select()
    .from(aiAgentSettings)
    .where(eq(aiAgentSettings.id, 'default'))
    .limit(1)

  if (!session?.user) {
    if (!settings || !guestAiAllowed(settings.visibility, 'nodCreation')) throw new Error('Unauthorized')
    const guestLimit = guestAiRateLimit(settings)
    if (guestLimit && !(await rateLimitByHeaders(headers, guestLimit)).ok) {
      throw new Error('AI limit reached. Create an account to keep using AI.')
    }
  }

  if (!settings?.openrouterApiKey) {
    throw new Error('AI is not configured for this workspace')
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
    throw new Error('No AI model configured')
  }

  // Per-user quota; guests were already capped per IP above.
  if (session?.user) {
    const rateCheck = await checkAiRateLimit()
    if (!rateCheck.allowed) {
      throw new Error('Rate limit exceeded. Please try again later.')
    }
  }

  const openrouter = createOpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey,
  })

  return {
    model: openrouter(activeModel),
    settings,
    recordUsage: async () => {
      if (session?.user) await incrementAiUsage()
    },
  }
}

export const enhanceMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => enhanceInputSchema.parse(data))
  .handler(async ({ data }) => {
    const { model, recordUsage } = await prepareComposerAi()
    const toneDescription = TONE_LABELS[data.tone] ?? data.tone

    try {
      const result = await generateText({
        model,
        system: `You are a message enhancement assistant. Rewrite the user's message in a ${toneDescription} tone. Return ONLY the rewritten message — no preamble, no quotes, no explanation. Preserve the core meaning and intent. Keep the length similar unless the tone is "concise", in which case make it shorter while keeping the emotional core.`,
        prompt: data.message,
        maxOutputTokens: 512,
        temperature: 0.8,
      })

      await recordUsage()

      return { enhanced: result.text }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error'
      throw new Error(`Enhancement failed: ${message}`, { cause: e })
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
    const { model, settings, recordUsage } = await prepareComposerAi()
    if (!settings.giftSuggestionsEnabled) return null

    const catalog = candidates
      .map((c) =>
        [
          c.id,
          c.name,
          c.category ?? '',
          `${c.currencyCode} ${c.price}`,
          (c.description ?? '').replace(/\s+/g, ' ').slice(0, 200),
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

    await recordUsage()
    return output
  },
)
