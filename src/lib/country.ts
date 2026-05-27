export type CountryTier = 'NG' | 'GLOBAL'

export function detectCountryFromHeaders(headers: Headers): string | null {
  const vercel = headers.get('x-vercel-ip-country')
  if (vercel && vercel !== 'XX') return vercel.toUpperCase()

  const cloudflare = headers.get('cf-ipcountry')
  if (cloudflare && cloudflare !== 'XX' && cloudflare !== 'T1')
    return cloudflare.toUpperCase()

  return null
}

export function getCountryTier(code: string | null): CountryTier {
  return code === 'NG' ? 'NG' : 'GLOBAL'
}

export function getCurrencyForCountry(code: string | null): string {
  return code === 'NG' ? 'NGN' : 'USD'
}

export const COUNTRY_OPTIONS = [
  { code: 'NG', name: 'Nigeria' },
  { code: 'US', name: 'United States' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'CA', name: 'Canada' },
  { code: 'GH', name: 'Ghana' },
  { code: 'KE', name: 'Kenya' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'AE', name: 'UAE' },
  { code: 'DE', name: 'Germany' },
  { code: 'FR', name: 'France' },
  { code: 'IN', name: 'India' },
  { code: 'AU', name: 'Australia' },
] as const
