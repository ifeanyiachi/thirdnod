import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { eq } from 'drizzle-orm'
import { PHASE0_FIXTURE, PHASE0_FIXTURE_MARKER } from './phase0-fixture'
import { users, workspaceMembers, workspaces } from '../src/lib/db/schema'

if (!['development', 'staging'].includes(process.env.NODE_ENV ?? '') || process.env.PHASE0_FIXTURE_CONFIRM !== 'I_UNDERSTAND') {
  throw new Error(
    'Refusing to seed the Phase 0 fixture. Set NODE_ENV=staging (or development) and PHASE0_FIXTURE_CONFIRM=I_UNDERSTAND.',
  )
}

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const db = drizzle({ client: neon(databaseUrl) })

for (const user of PHASE0_FIXTURE.users) {
  await db
    .insert(users)
    .values({
      ...user,
      displayName: user.name,
      emailVerified: true,
      status: 'active',
    })
    .onConflictDoUpdate({
      target: users.id,
      set: { name: user.name, displayName: user.name, emailVerified: true, status: 'active' },
    })
}

for (const workspace of Object.values(PHASE0_FIXTURE.workspaces)) {
  await db
    .insert(workspaces)
    .values({
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
      ownerId: workspace.ownerId,
      subscriptionStatus: 'active',
      monthlyPointsAllowance: 100,
      description: PHASE0_FIXTURE_MARKER,
    })
    .onConflictDoUpdate({
      target: workspaces.id,
      set: {
        name: workspace.name,
        slug: workspace.slug,
        ownerId: workspace.ownerId,
        subscriptionStatus: 'active',
        monthlyPointsAllowance: 100,
        description: PHASE0_FIXTURE_MARKER,
      },
    })
}

for (const membership of PHASE0_FIXTURE.memberships) {
  await db
    .insert(workspaceMembers)
    .values({ ...membership, jobTitle: PHASE0_FIXTURE_MARKER })
    .onConflictDoUpdate({
      target: [workspaceMembers.workspaceId, workspaceMembers.userId],
      set: { role: membership.role, status: membership.status, jobTitle: PHASE0_FIXTURE_MARKER },
    })
}

const counts = await Promise.all(
  Object.values(PHASE0_FIXTURE.workspaces).map(async (workspace) => {
    const rows = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspace.id))
    return { workspace: workspace.slug, members: rows.length }
  }),
)

console.log(JSON.stringify({ marker: PHASE0_FIXTURE_MARKER, workspaces: counts }, null, 2))
