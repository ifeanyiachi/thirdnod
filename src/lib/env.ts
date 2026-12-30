/// <reference types="vite/client" />
import { z } from 'zod/v4'

export const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  R2_PUBLIC_URL: z.url(),
  PAYSTACK_SECRET_KEY: z.string().startsWith('sk_').optional(),
  PAYSTACK_PUBLIC_KEY: z.string().startsWith('pk_').optional(),
  PAYSTACK_WEBHOOK_SECRET: z.string().min(1).optional(),
  PAYMENT_PROVIDER: z.enum(['paystack', 'bachs']).default('bachs'),
  BACHS_API_KEY: z.string().startsWith('sk_').optional(),
  BACHS_WEBHOOK_SECRET: z.string().min(1).optional(),
  BACHS_API_BASE_URL: z.url().default('https://sandbox-api.bachs.io'),
  PAYMENT_WEBHOOK_TOLERANCE_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  ADMIN_PAYMENT_API_SECRET: z.string().min(32).optional(),
  ENCRYPTION_KEY: z.string().length(64),
  APP_URL: z.url(),
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  CRON_SECRET: z.string().min(32),
  // Workspaces are off in production until this is 'true' (src/lib/workspace-switch.ts).
  WORKSPACES_ENABLED: z.enum(['true', 'false']).optional(),
  // Upstash QStash: calls process-queue when queued work is due (src/lib/queue-wake.ts).
  QSTASH_URL: z.url().optional(),
  QSTASH_TOKEN: z.string().min(1).optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().min(1).optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().min(1).optional(),
  // WasenderAPI: sends nods on WhatsApp from our own number (src/lib/wasender.ts). Off without the key.
  WASENDER_API_KEY: z.string().min(1).optional(),
  WASENDER_WEBHOOK_SECRET: z.string().min(1).optional(),
}).superRefine((input, context) => {
  if (input.PAYMENT_PROVIDER === 'paystack') {
    if (!input.PAYSTACK_SECRET_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['PAYSTACK_SECRET_KEY'],
        message: 'Required when PAYMENT_PROVIDER is paystack',
      })
    }
    if (!input.PAYSTACK_WEBHOOK_SECRET) {
      context.addIssue({
        code: 'custom',
        path: ['PAYSTACK_WEBHOOK_SECRET'],
        message: 'Required when PAYMENT_PROVIDER is paystack',
      })
    }
  }

  if (input.PAYMENT_PROVIDER === 'bachs') {
    if (!input.BACHS_API_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['BACHS_API_KEY'],
        message: 'Required when PAYMENT_PROVIDER is bachs',
      })
    }
    if (!input.BACHS_WEBHOOK_SECRET) {
      context.addIssue({
        code: 'custom',
        path: ['BACHS_WEBHOOK_SECRET'],
        message: 'Required when PAYMENT_PROVIDER is bachs',
      })
    }
  }

  if (input.NODE_ENV !== 'development' && !input.ADMIN_PAYMENT_API_SECRET) {
    context.addIssue({
      code: 'custom',
      path: ['ADMIN_PAYMENT_API_SECRET'],
      message: 'Required outside development for the admin payment boundary',
    })
  }
})

export type Env = z.infer<typeof envSchema>

export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const input: Record<string, string | undefined> = { ...source }
  // A built server is production unless it says otherwise. Treating an unset NODE_ENV as
  // development would turn on dev-only endpoints such as /api/test/last-otp on a VPS.
  if (!input.NODE_ENV) input.NODE_ENV = import.meta.env?.PROD ? 'production' : 'development'
  if (input.NODE_ENV !== 'production') {
    for (const key in input) {
      if (input[key] === '') input[key] = undefined
    }
  }
  const result = envSchema.safeParse(input)
  if (!result.success) {
    const formatted = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n')
    throw new Error(`Missing or invalid environment variables:\n${formatted}`)
  }
  if (result.data.NODE_ENV === 'production' && !isOnVercel(input) && !input.CLIENT_IP_HEADER) {
    throw new Error(
      'CLIENT_IP_HEADER is required in production outside Vercel. Without it, clients choose the IP address their rate limits count against. Behind Cloudflare, use cf-connecting-ip.',
    )
  }
  return result.data
}

/** Vercel overwrites the forwarded headers itself, so they can be trusted there. */
function isOnVercel(source: Record<string, string | undefined>) {
  return !!(source.VERCEL || source.VERCEL_ENV || source.VERCEL_REGION || source.VERCEL_DEPLOYMENT_ID)
}

export const env = typeof window === 'undefined' ? parseEnv() : ({} as Env)
