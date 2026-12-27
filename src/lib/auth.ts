import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { emailOTP } from 'better-auth/plugins'
import { APIError, createAuthMiddleware } from 'better-auth/api'
import { eq } from 'drizzle-orm'
import { db } from './db'
import * as schema from './db/schema'
import { sendEmail, escapeHtml } from './email'
import { buildEmailHtml, nameForEmail } from './email-templates'
import { env } from './env'
import { clientIpHeaders, rateLimit, rateLimitByHeaders } from './rate-limit'
import { captureDevOtp, devOtpCaptureEnabled } from './dev-otp-sink'

const OTP_EXPIRES_IN_SECONDS = 10 * 60

async function sendSignInCode(email: string, otp: string) {
  if (devOtpCaptureEnabled(env.NODE_ENV)) captureDevOtp(email, otp)

  const html = buildEmailHtml({
    headerTitle: 'Your sign-in code',
    bodyHtml: `<p style="margin:0 0 8px;font-size:15px;line-height:1.6;color:#44403c;text-align:center;">
        Enter this code to sign in to Thirdnod:
      </p>
      <p style="margin:0 0 8px;font-size:36px;font-weight:700;letter-spacing:8px;color:#1c1917;text-align:center;">${escapeHtml(otp)}</p>
      <p style="margin:0;font-size:13px;color:#78716c;text-align:center;">Expires in 10 minutes.</p>`,
  })
  const text = `Your Thirdnod code is ${otp}

Expires in 10 minutes. If you didn't ask for it, you can ignore this email.`

  const result = await sendEmail({ to: email, subject: `Your Thirdnod code: ${otp}`, html, text })
  if (!result.ok) console.error('[auth] sign-in code email failed', result.error)
}

async function sendPasswordResetEmail({ user, token }: { user: { email: string; name: string }; token: string }) {
  const resetUrl = `${env.BETTER_AUTH_URL}/reset-password?token=${encodeURIComponent(token)}`
  const name = nameForEmail(user.name)
  const result = await sendEmail({
    to: user.email,
    subject: 'Reset your Thirdnod password',
    html: buildEmailHtml({
      headerTitle: 'Reset your password',
      bodyHtml: `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(name)},<br><br>
            Someone asked to reset your Thirdnod password. The link works for one hour. Setting a new password signs you out on every device.<br><br>
            If it wasn’t you, ignore this email and your password stays the same.
          </p>`,
      ctaUrl: resetUrl,
      ctaLabel: 'Choose a new password',
    }),
    text: `Hi ${name},\n\nSomeone asked to reset your Thirdnod password. Choose a new one here within one hour:\n\n${resetUrl}\n\nIf it wasn't you, ignore this email and your password stays the same.`,
  })
  if (!result.ok) console.error('[auth] password reset email failed', result.error)
}

export const auth = betterAuth({
  // The email code plugin also adds these. The app only signs in with codes, and codes for the
  // rest would be made but never emailed, so all they allow is guessing.
  disabledPaths: [
    '/email-otp/check-verification-otp',
    '/email-otp/verify-email',
    '/email-otp/request-password-reset',
    '/email-otp/reset-password',
    '/forget-password/email-otp',
    '/email-otp/request-email-change',
    '/email-otp/change-email',
  ],
  database: drizzleAdapter(db, {
    provider: 'pg',
    usePlural: true,
    schema,
  }),
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    sendResetPassword: sendPasswordResetEmail,
    // Whoever else is signed in may be why it's being reset.
    revokeSessionsOnPasswordReset: true,
  },
  databaseHooks: {
    session: {
      create: {
        before: async (session) => {
          const [user] = await db.select({ status: schema.users.status }).from(schema.users).where(eq(schema.users.id, session.userId)).limit(1)
          if (user?.status === 'suspended' || user?.status === 'banned') {
            throw new APIError('FORBIDDEN', { message: 'This account is closed or suspended. Email hello@thirdnod.com for help.' })
          }
        },
      },
    },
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
            Hi ${escapeHtml(nameForEmail(user.name))},<br><br>
            Thanks for signing up. Please verify your email address to get started.
          </p>`,
        ctaUrl: verifyUrl,
        ctaLabel: 'Verify email address',
      })

      const text = `Hi ${nameForEmail(user.name)},\n\nThanks for signing up for Thirdnod. Please verify your email address by visiting this link:\n\n${verifyUrl}\n\nSent with love via Thirdnod`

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
    ipAddress: {
      ipAddressHeaders: clientIpHeaders(),
    },
  },
  hooks: {
    // Code sends: 5 per hour per IP and 3 per 10 minutes per email, on top of
    // the plugin's own per-path limit. Counted in Postgres so every instance agrees.
    before: createAuthMiddleware(async (ctx) => {
      // Guesses are counted per email too: a guesser can change address, not target.
      if (ctx.path === '/sign-in/email-otp' && typeof ctx.body?.email === 'string') {
        const guesses = await rateLimit({
          name: 'email-otp-guess-email',
          key: ctx.body.email.trim().toLowerCase().slice(0, 255),
          limit: 10,
          windowMs: 60 * 60_000,
        })
        if (!guesses.ok) {
          throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many attempts. Please wait an hour, or sign in another way.' })
        }
        return
      }
      // Counted for every address, with an account or not, so the answer doesn't say which.
      if (ctx.path === '/request-password-reset' && typeof ctx.body?.email === 'string') {
        const resets = await rateLimit({
          name: 'password-reset-email',
          key: ctx.body.email.trim().toLowerCase().slice(0, 255),
          limit: 3,
          windowMs: 60 * 60_000,
        })
        if (!resets.ok) throw new APIError('TOO_MANY_REQUESTS', { message: 'Too many reset emails requested. Please try again in an hour.' })
        return
      }
      if (ctx.path !== '/email-otp/send-verification-otp') return
      const tooMany = () =>
        new APIError('TOO_MANY_REQUESTS', { message: 'Too many codes requested. Please wait a few minutes and try again.' })
      const byIp = await rateLimitByHeaders(ctx.headers ?? new Headers(), {
        name: 'email-otp-send-ip',
        limit: 5,
        windowMs: 60 * 60_000,
      })
      if (!byIp.ok) throw tooMany()
      const email = typeof ctx.body?.email === 'string' ? ctx.body.email.trim().toLowerCase() : ''
      if (email) {
        const byEmail = await rateLimit({ name: 'email-otp-send-email', key: email, limit: 3, windowMs: 10 * 60_000 })
        if (!byEmail.ok) throw tooMany()
      }
    }),
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: OTP_EXPIRES_IN_SECONDS,
      allowedAttempts: 5,
      // Per-IP, per-path limit for sends and verifies. Kept above 5/min so
      // a user can use all 5 attempts; the hook above caps sends tighter.
      rateLimit: { window: 60, max: 10 },
      // Only sign-in codes are used (the composer's send-time sheet).
      // Signup links and password resets keep their existing flows.
      sendVerificationOTP: async ({ email, otp, type }) => {
        if (type !== 'sign-in') return
        await sendSignInCode(email, otp)
      },
    }),
    // Must stay last so it sees cookies set by the plugins above.
    tanstackStartCookies(),
  ],
})
