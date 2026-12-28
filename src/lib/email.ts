import { eq } from 'drizzle-orm'
import { db } from './db'
import { platformSettings, emailTemplates } from './db/schema'
import { decryptFor } from './crypto'
import { escapeHtml } from './email-templates'

export { escapeHtml }

export type SmtpConfig = {
  host: string
  port: number
  username: string
  password: string
  passwordEncrypted: string
  fromEmail: string
  fromName: string
  encryption: 'tls' | 'ssl' | 'none'
}

type StoredSmtpConfig = Omit<SmtpConfig, 'password'>

export async function getSmtpConfig(): Promise<SmtpConfig | null> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'smtp_config'))
    .limit(1)

  if (!row) return null

  const stored = row.value as StoredSmtpConfig
  if (!stored.host || !stored.passwordEncrypted) return null

  return {
    ...stored,
    password: decryptFor('smtp.password', stored.passwordEncrypted),
  }
}

function getFromAddress(config: SmtpConfig): string {
  return config.fromName
    ? `${config.fromName} <${config.fromEmail}>`
    : config.fromEmail
}

async function sendViaSmtp(
  config: SmtpConfig,
  options: { from: string; to: string; subject: string; html: string; text?: string; replyTo?: string },
): Promise<void> {
  const { default: nodemailer } = await import('nodemailer')
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.encryption === 'ssl',
    auth: { user: config.username, pass: config.password },
    // Senders wait for the result, so a stuck mail server must not hold them up.
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    ...(config.encryption === 'tls' ? { requireTLS: true } : {}),
  })

  await transport.sendMail({
    from: options.from,
    to: options.to,
    subject: options.subject,
    html: options.html,
    ...(options.text ? { text: options.text } : {}),
    ...(options.replyTo ? { replyTo: options.replyTo } : {}),
  })
}

export function interpolateTemplate(
  template: string,
  variables: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    const value = variables[key]
    return value != null ? escapeHtml(value) : match
  })
}

export async function sendEmail(options: {
  to: string
  subject: string
  html: string
  text?: string
  replyTo?: string
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const config = await getSmtpConfig()
    if (!config) {
      return { ok: false, error: 'No email transport configured' }
    }
    const from = getFromAddress(config)
    const payload = { from, to: options.to, subject: options.subject, html: options.html, text: options.text, replyTo: options.replyTo }

    await sendViaSmtp(config, payload)

    return { ok: true }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error sending email'
    return { ok: false, error: message }
  }
}

export async function sendTemplatedEmail(
  slug: string,
  to: string,
  variables: Record<string, string>,
): Promise<{ ok: boolean; error?: string }> {
  const [template] = await db
    .select()
    .from(emailTemplates)
    .where(eq(emailTemplates.slug, slug))
    .limit(1)

  if (!template) return { ok: false, error: `Template "${slug}" not found` }
  if (!template.isActive) return { ok: false, error: `Template "${slug}" is inactive` }

  const html = interpolateTemplate(template.htmlBody, variables)
  const subject = interpolateTemplate(template.subject, variables)
  const text = template.textBody
    ? interpolateTemplate(template.textBody, variables)
    : undefined

  return sendEmail({ to, subject, html, text })
}
