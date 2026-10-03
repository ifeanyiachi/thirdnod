import { createFileRoute } from '@tanstack/react-router'
import { env } from '@/lib/env'
import { devOtpCaptureEnabled, readDevOtp } from '@/lib/dev-otp-sink'

// Dev/test only: the last sign-in code sent to an email, for e2e tests.
export const Route = createFileRoute('/api/test/last-otp')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!devOtpCaptureEnabled(env.NODE_ENV)) return new Response('Not found', { status: 404 })
        const email = new URL(request.url).searchParams.get('email') ?? ''
        const otp = readDevOtp(email)
        if (!otp) return new Response('Not found', { status: 404 })
        return Response.json({ otp })
      },
    },
  },
})
