import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { sql } from 'drizzle-orm'

async function backfill() {
  const url = process.env.DATABASE_URL
  if (!url) {
    console.error('DATABASE_URL is required')
    process.exit(1)
  }

  const client = neon(url)
  const db = drizzle({ client })

  console.log('Backfilling post_type for existing nods...')
  await db.execute(
    sql`UPDATE nods SET post_type = 'peer_recognition' WHERE post_type IS NULL`,
  )

  console.log('Backfilling reaction_count...')
  await db.execute(sql`
    UPDATE nods SET reaction_count = sub.cnt
    FROM (
      SELECT nod_id, COUNT(*)::int AS cnt
      FROM nod_reactions
      GROUP BY nod_id
    ) sub
    WHERE nods.id = sub.nod_id
  `)

  console.log('Backfilling comment_count...')
  await db.execute(sql`
    UPDATE nods SET comment_count = sub.cnt
    FROM (
      SELECT nod_id, COUNT(*)::int AS cnt
      FROM nod_responses
      GROUP BY nod_id
    ) sub
    WHERE nods.id = sub.nod_id
  `)

  console.log('Backfilling boost_count and boost_points_total...')
  await db.execute(sql`
    UPDATE nods SET
      boost_count = sub.cnt,
      boost_points_total = sub.pts
    FROM (
      SELECT nod_id, COUNT(*)::int AS cnt, COALESCE(SUM(points_awarded), 0)::int AS pts
      FROM recognition_votes
      GROUP BY nod_id
    ) sub
    WHERE nods.id = sub.nod_id
  `)

  console.log('Backfill complete!')
}

backfill().catch((err) => {
  console.error('Backfill failed:', err)
  process.exit(1)
})
