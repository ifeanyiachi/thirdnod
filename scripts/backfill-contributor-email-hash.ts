/**
 * Group card redo Phase 0 (B6): fill group_nod_contributors.contributor_email_hash
 * for rows created before migration 0044. Reads the encrypted email (decrypted
 * by the encryptedText column type), hashes it, and writes the hash.
 *
 * Dry run by default. To write:
 *   BACKFILL_CONFIRM=I_UNDERSTAND pnpm tsx --env-file=.env scripts/backfill-contributor-email-hash.ts
 * Override DATABASE_URL to choose the environment; the endpoint is printed first.
 */
import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { and, eq, isNotNull, isNull } from 'drizzle-orm'
import { groupNodContributors } from '../src/lib/db/schema'
import { hashContributorEmail } from '../src/lib/contributor-email-hash'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const endpoint = new URL(databaseUrl).hostname.split('.')[0]
const write = process.env.BACKFILL_CONFIRM === 'I_UNDERSTAND'
console.log(`Endpoint: ${endpoint} · mode: ${write ? 'WRITE' : 'dry run'}`)

const db = drizzle({ client: neon(databaseUrl) })

const rows = await db
  .select({ id: groupNodContributors.id, email: groupNodContributors.contributorEmail })
  .from(groupNodContributors)
  .where(and(isNotNull(groupNodContributors.contributorEmail), isNull(groupNodContributors.contributorEmailHash)))

let updated = 0
let failed = 0
for (const row of rows) {
  try {
    const hash = hashContributorEmail(row.email)
    if (!hash) continue
    if (write) {
      await db
        .update(groupNodContributors)
        .set({ contributorEmailHash: hash })
        .where(eq(groupNodContributors.id, row.id))
    }
    updated++
  } catch (e) {
    failed++
    console.error(`Row ${row.id}:`, e instanceof Error ? e.message : e)
  }
}

console.log(`Rows needing a hash: ${rows.length} · ${write ? 'updated' : 'would update'}: ${updated} · failed: ${failed}`)
if (failed > 0) process.exitCode = 1
