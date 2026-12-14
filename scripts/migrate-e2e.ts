/**
 * Applies drizzle/ migrations to the local CI database. Same journal and `drizzle.__drizzle_migrations`
 * bookkeeping as `drizzle-kit migrate`, but runs in-process so the local Neon proxy config applies
 * (drizzle-kit loads its own copy of the driver) and failures print the real error.
 */
import { neonConfig, Pool } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-serverless'
import { migrate } from 'drizzle-orm/neon-serverless/migrator'
import ws from 'ws'
import { useLocalNeonProxy } from '../src/lib/db/local-proxy'

const url = process.env.DATABASE_URL
if (!url || new URL(url).hostname !== 'db.localtest.me') {
  console.error('migrate-e2e only runs against the local CI database (db.localtest.me).')
  process.exit(1)
}
neonConfig.webSocketConstructor = ws
useLocalNeonProxy(url)

const pool = new Pool({ connectionString: url })
try {
  await migrate(drizzle({ client: pool }), { migrationsFolder: './drizzle' })
  console.log('migrate-e2e: migrations applied')
} catch (err) {
  console.error('migrate-e2e failed:', err)
  process.exitCode = 1
} finally {
  await pool.end()
}
