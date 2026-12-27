import { eq } from 'drizzle-orm'
import { CONTACT_EMAILS } from '../contact-message'
import { db } from '../db'
import { orders, payments, users } from '../db/schema'
import { escapeHtml, sendEmail } from '../email'
import { buildNotificationEmailHtml } from '../email-templates'
import { env } from '../env'
import { isRefundUnderway, requestPaymentRefund } from '../payment-refund'
import { formatPrice } from '../utils'

/**
 * Sends back a payment that arrived after its order was cancelled, and tells the customer and us.
 * Throws until the provider accepts it, so the outbox keeps trying and then raises an alert.
 */
export async function refundLatePayment(paymentId: string) {
  const [payment] = await db
    .select({
      status: payments.status,
      orderId: payments.orderId,
      amount: payments.amount,
      currencyCode: payments.currencyCode,
      providerResponse: payments.providerResponse,
      orderNumber: orders.orderNumber,
      email: users.email,
    })
    .from(payments)
    .innerJoin(orders, eq(orders.id, payments.orderId))
    .innerJoin(users, eq(users.id, payments.userId))
    .where(eq(payments.id, paymentId))
    .limit(1)
  if (!payment || isRefundUnderway(payment)) return

  await requestPaymentRefund({ orderId: payment.orderId, paymentId, reason: 'Paid after the order was cancelled' })

  const amount = formatPrice(payment.amount, payment.currencyCode)
  const orderUrl = `${env.APP_URL}/shop/order/${payment.orderId}`
  const text = `Your payment of ${amount} for order #${payment.orderNumber} reached us after the order had been cancelled, so we've sent it back. It can take a few days to show in your account. You're welcome to order again.`
  await Promise.all([
    sendEmail({
      to: payment.email,
      subject: `We've refunded your payment for order #${payment.orderNumber}`,
      html: buildNotificationEmailHtml({
        headerTitle: 'We’ve sent your payment back',
        bodyHtml: `<p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">${escapeHtml(text)}</p>`,
        ctaUrl: orderUrl,
        ctaLabel: 'See the order',
      }),
      text: `${text}\n\n${orderUrl}`,
    }),
    sendEmail({
      to: CONTACT_EMAILS.enquiries,
      subject: `Late payment refunded: order #${payment.orderNumber}`,
      html: `<p>${amount} arrived for cancelled order #${escapeHtml(payment.orderNumber)} and a refund was requested. Nothing to do unless this happens often.</p>`,
      text: `${amount} arrived for cancelled order #${payment.orderNumber} and a refund was requested. Nothing to do unless this happens often.`,
    }),
  ])
}
