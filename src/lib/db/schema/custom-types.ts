import { customType } from 'drizzle-orm/pg-core'
import { encrypt, decrypt } from '@/lib/crypto'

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
