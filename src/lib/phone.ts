/**
 * A typed phone number as +2348031234567, or null when it can't be one. Reads what the phone field
 * gives ("+234 0803 123 4567"), and a full number pasted after its country code.
 */
export function readPhone(typed: string): string | null {
  const start = typed.lastIndexOf('+')
  if (start < 0) return null
  const digits = typed.slice(start).replace(/\D/g, '')
  if (digits.startsWith('234')) {
    const local = digits.slice(3).replace(/^0/, '')
    return /^[1-9]\d{9}$/.test(local) ? `+234${local}` : null
  }
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null
}
