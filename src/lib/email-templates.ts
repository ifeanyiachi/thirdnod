export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * A name or title someone typed, made safe to put in an email from us. Mail apps turn anything
 * shaped like an address into a link, so "Payroll: visit evil.example" would be a working link
 * from our domain. A space after each dot stops that and still reads right ("St. John").
 */
export function nameForEmail(name: string, maxLength = 100): string {
  return name
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\//gi, '')
    .replace(/([.\u3002\uff0e\uff61])(?=[^\s.])/gu, '$1 ')
    .replace(/@/g, ' at ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

type EmailTemplateOptions = {
  /** Plain text, like every field but bodyHtml: it is escaped here. */
  headerTitle: string
  headerSubtitle?: string
  /** Inserted as is: escape any user text in it with escapeHtml. */
  bodyHtml: string
  /** Omit both for an email without a button (e.g. a sign-in code). */
  ctaUrl?: string
  ctaLabel?: string
  footer?: string
}

export function buildEmailHtml(opts: EmailTemplateOptions): string {
  const footer = opts.footer ?? 'Sent with love via Thirdnod'
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#fde8da;padding:40px 32px;text-align:center;">
          ${opts.headerSubtitle ? `<p style="margin:0;font-size:14px;color:#78716c;">${escapeHtml(opts.headerSubtitle)}</p>` : ''}
          <p style="margin:${opts.headerSubtitle ? '8px 0 0' : '0'};font-size:22px;font-weight:700;color:#1c1917;">${escapeHtml(opts.headerTitle)}</p>
        </td></tr>
        <tr><td style="padding:32px;">
          ${opts.bodyHtml}
          ${opts.ctaUrl && opts.ctaLabel ? `<table width="100%" cellpadding="0" cellspacing="0">
            <tr><td align="center">
              <a href="${opts.ctaUrl}" style="display:inline-block;background:#e8614d;color:#ffffff;font-size:15px;font-weight:600;padding:12px 32px;border-radius:999px;text-decoration:none;">
                ${escapeHtml(opts.ctaLabel)}
              </a>
            </td></tr>
          </table>
          <p style="margin:24px 0 0;font-size:12px;color:#a8a29e;text-align:center;">
            Or copy this link: ${opts.ctaUrl}
          </p>` : ''}
        </td></tr>
      </table>
      <p style="margin:24px 0 0;font-size:11px;color:#a8a29e;text-align:center;">
        ${escapeHtml(footer)}
      </p>
    </td></tr>
  </table>
</body>
</html>`
}

export function buildNotificationEmailHtml(opts: {
  headerTitle: string
  bodyHtml: string
  ctaUrl: string
  ctaLabel: string
}): string {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#fde8da;padding:32px;text-align:center;">
          <p style="margin:0;font-size:20px;font-weight:700;color:#1c1917;">${escapeHtml(opts.headerTitle)}</p>
        </td></tr>
        <tr><td style="padding:32px;">
          ${opts.bodyHtml}
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
            <tr><td align="center">
              <a href="${opts.ctaUrl}" style="display:inline-block;background:#e8614d;color:#ffffff;font-size:14px;font-weight:600;padding:10px 28px;border-radius:999px;text-decoration:none;">
                ${escapeHtml(opts.ctaLabel)}
              </a>
            </td></tr>
          </table>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:11px;color:#a8a29e;text-align:center;">Thirdnod</p>
    </td></tr>
  </table>
</body>
</html>`
}
