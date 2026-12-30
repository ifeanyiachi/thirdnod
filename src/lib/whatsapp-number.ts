import { findDialCodeForValue } from './dialing-codes'

const HOME_DIAL_CODE = '+234'

/**
 * A typed phone number as WhatsApp needs it (+2348035550142), or null when it can't be one.
 * Drops the leading 0 people keep after picking a country code ("+234 0803…"). A local
 * number ("0803…") is read as Nigerian, like the phone field's default.
 */
export function toWhatsAppNumber(typed: string | null | undefined): string | null {
  const text = (typed ?? '').trim()
  let digits = text.replace(/\D/g, '')
  if (!text.startsWith('+')) {
    if (digits.startsWith('00')) digits = digits.slice(2)
    else if (digits.startsWith('0')) digits = HOME_DIAL_CODE.slice(1) + digits
  }
  const dialCode = findDialCodeForValue(`+${digits}`)
  const number = dialCode ? dialCode + `+${digits}`.slice(dialCode.length).replace(/^0+/, '') : `+${digits}`
  return /^\+[1-9]\d{7,14}$/.test(number) ? number : null
}
