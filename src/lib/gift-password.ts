/** Gift passwords are six characters of the link-code alphabet, shown as "K7M-4XQ". */
export const GIFT_PASSWORD_LENGTH = 6

export function formatGiftPassword(code: string): string {
  return `${code.slice(0, 3)}-${code.slice(3)}`.toUpperCase()
}

/** What someone typed, as it is stored: any case, with or without the dash, and with the letters we never use read as the digits they look like. */
export function readGiftPassword(typed: string): string {
  return typed.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/[il]/g, '1').replace(/o/g, '0')
}
