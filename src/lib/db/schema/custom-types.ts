import { customType } from 'drizzle-orm/pg-core'
import { decrypt, decryptFor, encrypt, encryptFor, type SecretPurpose } from '@/lib/crypto'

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
    return encrypt(value)
  },
  fromDriver(value) {
    if (typeof value !== 'string') return null
    const parts = value.split(':')
    if (parts.length === 3) {
      try {
        return decrypt(value)
      } catch (e) {
        console.error('[encryptedText] Decryption failed:', e instanceof Error ? e.message : e)
        return value
      }
    }
    return value
  },
})

/** A secret that only decrypts for its own purpose. Reads as null if it can't be decrypted. */
export const encryptedSecret = (purpose: SecretPurpose) =>
  customType<{ data: string | null; driverData: string | null }>({
    dataType() {
      return 'text'
    },
    toDriver(value) {
      return value ? encryptFor(purpose, value) : null
    },
    fromDriver(value) {
      if (typeof value !== 'string') return null
      try {
        return decryptFor(purpose, value)
      } catch (error) {
        console.error(`[encryptedSecret] Could not decrypt ${purpose}:`, error instanceof Error ? error.message : error)
        return null
      }
    },
  })
