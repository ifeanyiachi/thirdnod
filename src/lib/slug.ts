import { randomInt } from 'node:crypto'

const SUFFIX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'
/** No i, l, o or u: they are easy to misread. */
const CODE_ALPHABET = '0123456789abcdefghjkmnpqrstvwxyz'

const randomText = (alphabet: string, length: number) =>
  Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('')

/** A short random code for a link people share. It says nothing about what it opens. */
export function generateCode(length = 10): string {
  return randomText(CODE_ALPHABET, length)
}

/** The start of a slug can often be guessed from the text, so the random end has to be what isn't. */
export function generateSlug(text: string, suffixLength = 10): string {
  const stripped = text.replace(/<[^>]*>/g, '').trim()

  let base = stripped
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  if (!base) base = 'nod'

  const words = base.split('-').slice(0, 6)
  base = words.join('-').slice(0, 60).replace(/-$/, '')

  return `${base}-${randomText(SUFFIX_ALPHABET, suffixLength)}`
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}
