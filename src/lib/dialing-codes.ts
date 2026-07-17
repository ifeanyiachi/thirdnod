export const DIALING_CODES = [
  { code: 'NG', name: 'Nigeria', dial: '+234' },
  { code: 'US', name: 'United States', dial: '+1' },
  { code: 'GB', name: 'United Kingdom', dial: '+44' },
  { code: 'CA', name: 'Canada', dial: '+1' },
  { code: 'GH', name: 'Ghana', dial: '+233' },
  { code: 'KE', name: 'Kenya', dial: '+254' },
  { code: 'ZA', name: 'South Africa', dial: '+27' },
  { code: 'AE', name: 'UAE', dial: '+971' },
  { code: 'DE', name: 'Germany', dial: '+49' },
  { code: 'FR', name: 'France', dial: '+33' },
  { code: 'IN', name: 'India', dial: '+91' },
  { code: 'AU', name: 'Australia', dial: '+61' },
] as const

export function countryFlag(code: string): string {
  return String.fromCodePoint(
    ...code
      .toUpperCase()
      .split('')
      .map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  )
}

export function findDialCodeForValue(value: string): string | null {
  if (!value.startsWith('+')) return null
  const sorted = [...DIALING_CODES].sort((a, b) => b.dial.length - a.dial.length)
  for (const entry of sorted) {
    if (value.startsWith(entry.dial)) return entry.dial
  }
  return null
}
