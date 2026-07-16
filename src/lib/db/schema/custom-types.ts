import { customType } from 'drizzle-orm/pg-core'

export const tsvector = customType<{ data: string }>({
  dataType() {
    return 'tsvector'
  },
})

export const encryptedText = customType<{ data: string | null; driverData: string | null }>({
  dataType() {
    return 'text'
  },
  toDriver(value) {
    if (!value) return null
    const { encrypt } = loadCryptoModule()
    return encrypt(value)
  },
  fromDriver(value) {
    if (typeof value !== 'string') return null
    const parts = value.split(':')
    if (parts.length === 3) {
      try {
        const { decrypt } = loadCryptoModule()
        return decrypt(value)
      } catch (e) {
        console.error('[encryptedText] Decryption failed:', e instanceof Error ? e.message : e)
        return value
      }
    }
    return value
  },
})

let _mod: typeof import('@/lib/crypto') | undefined
function loadCryptoModule(): typeof import('@/lib/crypto') {
  if (!_mod) {
    // Dynamic path hides the import from Vite's static analysis so
    // node:crypto doesn't get pulled into the client bundle.
    const modPath = '@/lib/' + 'crypto'
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    _mod = require(modPath)
  }
  return _mod!
}
