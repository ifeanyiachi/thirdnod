import { buildNotificationEmailHtml } from './email-templates'

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildGroupThanksEmail(opts: {
  recipientName: string
  contributorName: string
  note: string
  viewUrl: string
}) {
  const recipientName = escapeHtml(opts.recipientName)
  const contributorName = escapeHtml(opts.contributorName)
  const note = escapeHtml(opts.note)

  return {
    subject: `${opts.recipientName} sent a thank-you for the card`,
    html: buildNotificationEmailHtml({
      headerTitle: 'A thank-you for your card',
      bodyHtml: `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${contributorName},<br><br>
            ${recipientName} just left a thank-you for the group card you signed.
          </p>
          <blockquote style="margin:0;padding:14px 16px;border-left:3px solid #e8614d;background:#fff7f2;color:#44403c;font-size:15px;line-height:1.6;">
            “${note}”
          </blockquote>`,
      ctaUrl: opts.viewUrl,
      ctaLabel: 'See the card',
    }),
    text: `Hi ${opts.contributorName},\n\n${opts.recipientName} just left a thank-you for the group card you signed:\n\n“${opts.note}”\n\nSee the card: ${opts.viewUrl}\n\nSent with love via Thirdnod`,
  }
}
