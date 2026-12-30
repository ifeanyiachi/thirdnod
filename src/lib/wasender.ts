/**
 * WasenderAPI client: WhatsApp messages from the number linked to our session.
 * https://wasenderapi.com/api-docs. It only talks to the API; what to send, pacing and
 * retries are in services/whatsapp-dispatch.ts.
 */

const API_URL = 'https://www.wasenderapi.com/api'
const TIMEOUT_MS = 10_000

export type WhatsAppSendResult =
  | { ok: true; messageId: string | null }
  /** `retryInMs` is null when trying again can't help, or could send it twice. */
  | { ok: false; error: string; retryInMs: number | null }

/** Off without a key: senders then share a wa.me link themselves. */
export function whatsAppEnabled(): boolean {
  return !!process.env.WASENDER_API_KEY
}

function call(path: string, init: RequestInit = {}) {
  return fetch(`${API_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.WASENDER_API_KEY}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
}

type ApiBody = { success?: boolean; message?: string; retry_after?: number; data?: { msgId?: number | string; status?: unknown } }

/** Hands over one text message. Accepted means queued by the provider, not delivered. */
export async function sendWhatsAppText(to: string, text: string): Promise<WhatsAppSendResult> {
  let response: Response
  try {
    response = await call('/send-message', { method: 'POST', body: JSON.stringify({ to, text }) })
  } catch (error) {
    // It may have been accepted before the answer was lost, so never send it again.
    return { ok: false, error: `No answer, may have been sent: ${error instanceof Error ? error.message : error}`, retryInMs: null }
  }

  const body = (await response.json().catch(() => ({}))) as ApiBody
  if (response.ok && body.success) return { ok: true, messageId: body.data?.msgId == null ? null : String(body.data.msgId) }

  const error = `${response.status}: ${body.message ?? 'Unexpected response'}`
  if (response.status === 429) return { ok: false, error, retryInMs: Math.max(1, Number(body.retry_after) || 60) * 1000 }
  // Our number is unlinked or reconnecting: nothing was sent.
  if (/not connected/i.test(body.message ?? '')) return { ok: false, error, retryInMs: 10 * 60_000 }
  if ([500, 502, 503].includes(response.status)) return { ok: false, error, retryInMs: 60_000 }
  return { ok: false, error, retryInMs: null }
}

/** How a sent message is doing: 0 error, 1 pending, 2 sent, 3 delivered, 4 read, 5 played. Null when unknown. */
export async function getWhatsAppStatus(messageId: string): Promise<number | null> {
  try {
    const response = await call(`/messages/${encodeURIComponent(messageId)}/info`)
    if (!response.ok) return null
    const status = ((await response.json()) as ApiBody).data?.status
    return typeof status === 'number' ? status : null
  } catch {
    return null
  }
}
