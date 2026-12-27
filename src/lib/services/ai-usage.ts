import { eq } from 'drizzle-orm'
import { guestAiRateLimit, userAiLimit } from '../ai-agent.types'
import { decrypt } from '../crypto'
import { db } from '../db'
import { aiAgentUsage, type aiAgentSettings } from '../db/schema'
import { rateLimitByHeaders } from '../rate-limit'

type Settings = typeof aiAgentSettings.$inferSelect

/** OPENROUTER_BASE_URL points at a stand-in for tests; unset in real environments. */
export const openRouterUrl = () => process.env.OPENROUTER_BASE_URL ?? 'https://openrouter.ai/api/v1'

/** The key and model to use, or null while the admin hasn't set them. */
export function aiConnection(settings: Settings | undefined) {
  const model = settings?.activeModelSlot === 'b' ? settings.modelSlotB : settings?.modelSlotA
  let apiKey = settings?.openrouterApiKey
  if (!apiKey || !model) return null
  // The encryptedText custom type may silently fail to decrypt in some server contexts, returning ciphertext.
  if (!apiKey.startsWith('sk-') && apiKey.split(':').length === 3) apiKey = decrypt(apiKey)
  return { apiKey, model }
}

function getPeriodStart(period: string): Date {
  const now = new Date()
  switch (period) {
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

/**
 * Takes one message out of the caller's allowance; false when it's used up. Always called before
 * the AI, never after: counting afterwards lets any number of simultaneous calls through.
 */
export async function reserveAiMessage(userId: string | null, headers: Headers, settings: Settings): Promise<boolean> {
  if (!userId) return (await rateLimitByHeaders(headers, guestAiRateLimit(settings))).ok

  const { limit, period } = userAiLimit(settings)
  const periodStart = getPeriodStart(period)
  return db.transaction(async (tx) => {
    await tx
      .insert(aiAgentUsage)
      .values({ userId, messageCount: 0, periodStart })
      .onConflictDoNothing({ target: aiAgentUsage.userId })

    const [usage] = await tx.select().from(aiAgentUsage).where(eq(aiAgentUsage.userId, userId)).for('update').limit(1)
    if (!usage) return false

    const used = usage.periodStart < periodStart ? 0 : usage.messageCount
    if (used >= limit) return false
    await tx
      .update(aiAgentUsage)
      .set({ messageCount: used + 1, periodStart: used === 0 ? periodStart : usage.periodStart, updatedAt: new Date() })
      .where(eq(aiAgentUsage.id, usage.id))
    return true
  })
}
