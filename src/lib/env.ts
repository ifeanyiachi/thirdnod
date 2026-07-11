import { z } from 'zod/v4'

const isDev = process.env.NODE_ENV !== 'production'
const optInDev = <T extends z.ZodType>(schema: T) =>
  isDev ? schema.optional() : schema

const envSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  GOOGLE_CLIENT_ID: optInDev(z.string().min(1)),
  GOOGLE_CLIENT_SECRET: optInDev(z.string().min(1)),
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET: z.string().min(1),
  R2_PUBLIC_URL: z.url(),
  AWS_SES_REGION: optInDev(z.string().min(1)),
  AWS_SES_ACCESS_KEY_ID: optInDev(z.string().min(1)),
  AWS_SES_SECRET_ACCESS_KEY: optInDev(z.string().min(1)),
  SES_FROM_EMAIL: optInDev(z.email()),
  PAYSTACK_SECRET_KEY: optInDev(z.string().startsWith('sk_')),
  PAYSTACK_PUBLIC_KEY: optInDev(z.string().startsWith('pk_')),
  PAYSTACK_WEBHOOK_SECRET: optInDev(z.string().min(1)),
  ENCRYPTION_KEY: z.string().length(64),
  APP_URL: z.url(),
  NODE_ENV: z.enum(['development', 'production', 'test']),
  CRON_SECRET: z.string().min(32),
})

export type Env = z.infer<typeof envSchema>

function validateEnv(): Env {
  const input: Record<string, string | undefined> = { ...process.env }
  if (isDev) {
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
  return result.data
}

export const env = typeof window === 'undefined' ? validateEnv() : ({} as Env)
