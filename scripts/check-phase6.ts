import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const requiredFiles = [
  'docs/phase6-test-matrix.md',
  'docs/phase6-exit-report.md',
  'src/modules/commerce/public.ts',
  'src/modules/commerce/domain/payment.ts',
  'src/modules/commerce/domain/payment.test.ts',
  'src/modules/commerce/application/contracts.ts',
  'src/modules/commerce/application/commerce-application.ts',
  'src/modules/commerce/application/commerce-application.test.ts',
  'src/modules/commerce/infrastructure/drizzle-commerce-repository.ts',
  'src/modules/commerce/infrastructure/paystack-provider.ts',
  'src/modules/commerce/infrastructure/paystack-provider.test.ts',
  'scripts/run-phase6-integration.ts',
]

for (const file of requiredFiles) await access(join(root, file))

const sourceRequirements: Record<string, string[]> = {
  'src/modules/commerce/infrastructure/drizzle-commerce-repository.ts': [
    'onConflictDoNothing',
    'payment.completed.v1',
    'enqueueOutboxEvent',
    'assertPaymentAmount',
    'reconcilePayments',
    'recoverCompletedPayment',
    'fulfillCompletedPayment',
  ],
  'src/modules/commerce/infrastructure/paystack-provider.ts': [
    'verifyPaystackSignature',
    'parsePaystackWebhook',
    'providerReference',
  ],
  'src/routes/api/webhooks/paystack.ts': [
    'handlePaymentWebhook',
    'parsePaystackWebhook',
  ],
  'src/lib/outbox-handlers.ts': [
    "registerOutboxHandler('payment.completed.v1'",
    'fulfillCompletedPayment',
  ],
  'src/routes/api/cron/process-queue.ts': [
    'commerce.reconcilePayments',
    'commerce_reconciliation_mismatch_count',
  ],
  'src/lib/gift-link.functions.ts': [
    'outbox consumer',
    'eq(giftLinks.orderId, params.orderId)',
  ],
}

for (const [file, requirements] of Object.entries(sourceRequirements)) {
  const source = await readFile(join(root, file), 'utf8')
  for (const requirement of requirements) {
    if (!source.includes(requirement)) {
      throw new Error(`${file} is missing the Phase 6 contract: ${requirement}`)
    }
  }
}

const route = await readFile(join(root, 'src/routes/api/webhooks/paystack.ts'), 'utf8')
if (/from ['"]@\/lib\/db/.test(route) || /from ['"]@\/lib\/gift-link/.test(route)) {
  throw new Error('Paystack route still owns Commerce persistence or fulfillment')
}

console.log(
  `Phase 6 control check passed: ${requiredFiles.length} Commerce boundary/evidence files, atomic webhook transition, reconciliation report, and replayable fulfillment consumer are present.`,
)
