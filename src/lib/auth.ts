import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { db } from './db'
import * as schema from './db/schema'
import { sendEmail, escapeHtml } from './email'
import { buildEmailHtml } from './email-templates'
import { env } from './env'

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    usePlural: true,
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
  },
  emailVerification: {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url, token }) => {
      const callbackURL = (() => {
        try {
          return new URL(url).searchParams.get('callbackURL') || '/nods'
        } catch {
          return '/nods'
        }
      })()
      const baseUrl = env.BETTER_AUTH_URL
      const verifyUrl = `${baseUrl}/verify-email?token=${token}&callbackURL=${encodeURIComponent(callbackURL)}`

      const html = buildEmailHtml({
        headerTitle: 'Verify your email',
        headerSubtitle: 'Welcome to Thirdnod!',
        bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(user.name)},<br><br>
            Thanks for signing up. Please verify your email address to get started.
          </p>`,
        ctaUrl: verifyUrl,
        ctaLabel: 'Verify email address',
      })

      const text = `Hi ${user.name},\n\nThanks for signing up for Thirdnod. Please verify your email address by visiting this link:\n\n${verifyUrl}\n\nSent with love via Thirdnod`

      await sendEmail({
        to: user.email,
        subject: 'Verify your email address',
        html,
        text,
      })
    },
  },
  socialProviders: (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
        },
      }
    : {}) as { google?: { clientId: string; clientSecret: string } },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60,
    },
  },
  defaultCookieAttributes: {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
  },
  advanced: {
    database: {
      generateId: 'uuid',
    },
  },
  plugins: [tanstackStartCookies()],
})
