// Dev/test-only record of the last sign-in code sent to each email, so e2e
// tests can sign in with a code without a real inbox. Read via
// /api/test/last-otp, which 404s outside development and test.
const sink: Map<string, string> = ((globalThis as { __devOtpSink?: Map<string, string> }).__devOtpSink ??= new Map())

export function devOtpCaptureEnabled(nodeEnv: string): boolean {
  return nodeEnv === 'development' || nodeEnv === 'test'
}

export function captureDevOtp(email: string, otp: string) {
  sink.set(email.toLowerCase(), otp)
}

export function readDevOtp(email: string): string | undefined {
  return sink.get(email.toLowerCase())
}
