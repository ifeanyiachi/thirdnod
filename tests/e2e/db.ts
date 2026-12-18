import { neon } from '@neondatabase/serverless'
import { useLocalNeonProxy } from '../../src/lib/db/local-proxy'

// Specs query the database directly; in CI that database sits behind Neon's local proxy.
if (process.env.DATABASE_URL) useLocalNeonProxy(process.env.DATABASE_URL)

/** Databases these specs may write to: staging (ep-dry-snow) or the local CI one. Never production. */
export const TEST_DB_HOSTS = /^(ep-dry-snow[^.]*\..+|db\.localtest\.me)$/

export { neon }
