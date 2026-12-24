import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { CONTACT_EMAILS, contactMessageSchema } from './contact-message'
import { escapeHtml, sendEmail } from './email'
import { rateLimitByHeaders } from './rate-limit'

/** Public contact form: emails the message to the enquiries inbox. */
export const sendContactMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => contactMessageSchema.parse(data))
  .handler(async ({ data }) => {
    const rl = await rateLimitByHeaders(getRequestHeaders(), {
      name: 'contact-message',
      limit: 5,
      windowMs: 60 * 60_000,
    })
    if (!rl.ok) return { ok: false as const, reason: 'rate-limited' as const }

    const text = `Name: ${data.name}\nEmail: ${data.email}\nTopic: ${data.topic}\n\n${data.message}`

    const result = await sendEmail({
      to: CONTACT_EMAILS.enquiries,
      subject: `Contact form: ${data.topic}`,
      html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;white-space:pre-wrap">${escapeHtml(text)}</div>`,
      text,
      replyTo: data.email,
    })
    if (!result.ok) {
      console.error('[contact] message email failed', result.error)
      return { ok: false as const, reason: 'send-failed' as const }
    }
    return { ok: true as const }
  })
