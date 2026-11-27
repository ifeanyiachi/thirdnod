export const PAPER_COLOR_HEX_RE = /^#[0-9a-fA-F]{6}$/

export function isValidPaperColorHex(value: unknown): value is string {
  return typeof value === 'string' && PAPER_COLOR_HEX_RE.test(value)
}
