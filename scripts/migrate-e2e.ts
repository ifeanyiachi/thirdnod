/**
 * Applies drizzle/ migrations to the fresh local CI database, one transaction per migration.
 *
 * drizzle's migrator (and `drizzle-kit migrate`) runs every pending migration in ONE transaction, so
 * on an empty database a migration that uses an enum value added by an earlier one fails with 55P04
 * ("New enum values must be committed before they can be used"). Long-lived databases never hit it
 * because they applied migrations across separate runs. Bookkeeping matches drizzle's: one row per
 * migration in drizzle.__drizzle_migrations (sha256 hash + journal `when`).
 */
import { neonConfig, Pool } from '@neondatabase/serverless'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import ws from 'ws'
import { useLocalNeonProxy } from '../src/lib/db/local-proxy'

const url = process.env.DATABASE_URL
if (!url || new URL(url).hostname !== 'db.localtest.me') {
  console.error('migrate-e2e only runs against the local CI database (db.localtest.me).')
  process.exit(1)
}
neonConfig.webSocketConstructor = ws
useLocalNeonProxy(url)

const ADD_ENUM_VALUE = /ALTER\s+TYPE\s+[^;]+?\s+ADD\s+VALUE\s+[^;]+;/gi

const pool = new Pool({ connectionString: url })
const client = await pool.connect()
try {
  await client.query('CREATE SCHEMA IF NOT EXISTS drizzle')
  await client.query(
    'CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)',
  )
  const applied = new Set(
    (await client.query<{ hash: string }>('SELECT hash FROM drizzle.__drizzle_migrations')).rows.map((r) => r.hash),
  )
  let count = 0
  for (const m of readMigrationFiles({ migrationsFolder: './drizzle' })) {
    if (applied.has(m.hash)) continue
    // Some files add an enum value and use it in the same statement block (e.g. 0024), which no
    // transaction allows: commit the ADD VALUEs first, then run the rest transactionally.
    const statements = m.sql.flatMap((block) => {
      const adds = block.match(ADD_ENUM_VALUE) ?? []
      for (const add of adds) block = block.replace(add, '')
      return [...adds.map((sql) => ({ sql, ownTx: true })), { sql: block, ownTx: false }]
    })
    for (const s of statements) if (s.ownTx) await client.query(s.sql)
    await client.query('BEGIN')
    try {
      for (const s of statements) if (!s.ownTx && s.sql.replace(/--.*$/gm, '').trim()) await client.query(s.sql)
      await client.query('INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)', [m.hash, m.folderMillis])
      await client.query('COMMIT')
      count++
    } catch (err) {
      await client.query('ROLLBACK')
      throw new Error(`migration with journal when=${m.folderMillis} failed: ${(err as Error).message}`, { cause: err })
    }
  }
  console.log(`migrate-e2e: applied ${count} migration(s)`)
} catch (err) {
  console.error('migrate-e2e failed:', err)
  process.exitCode = 1
} finally {
  client.release()
  await pool.end()
}
