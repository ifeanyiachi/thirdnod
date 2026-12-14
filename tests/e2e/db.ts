import { neon } from '@neondatabase/serverless'
import { useLocalNeonProxy } from '../../src/lib/db/local-proxy'

// Specs query the database directly; in CI that database sits behind Neon's local proxy.
if (process.env.DATABASE_URL) useLocalNeonProxy(process.env.DATABASE_URL)

export { neon }
