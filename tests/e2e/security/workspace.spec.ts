/**
 * Belonging to (or owning) one workspace gives nothing in another, and a member can't act as an
 * admin. The server must run with WORKSPACES_ENABLED=true.
 */
import { expect, test } from '@playwright/test'
import { eq, sql } from 'drizzle-orm'
import { badgeDefinitions } from '../../../src/lib/db/schema/badges'
import { workspaceMembers, workspaces } from '../../../src/lib/db/schema/workspaces'
import { callServerFn, canRun, createPerson, db, uuid, type Person } from './call'

test.skip(!canRun, 'needs the local CI database (db.localtest.me)')

async function createWorkspace(owner: Person) {
  const slug = `sec-${uuid()}`
  const [ws] = await db.insert(workspaces).values({ name: slug, slug, ownerId: owner.id }).returning({ id: workspaces.id })
  return { id: ws!.id, slug, ownerMemberId: await addMember(ws!.id, owner, 'workspace_admin') }
}

async function addMember(workspaceId: string, person: Person, role: 'workspace_admin' | 'manager' | 'member') {
  const [member] = await db
    .insert(workspaceMembers)
    .values({ workspaceId, userId: person.id, role, status: 'active' })
    .returning({ id: workspaceMembers.id })
  return member!.id
}

let boss: Person
let manager: Person
let member: Person
let ours: Awaited<ReturnType<typeof createWorkspace>>
let theirs: Awaited<ReturnType<typeof createWorkspace>>
let memberId: string

test.beforeAll(async () => {
  // The migrations never add this column (long-lived databases got it from db:push), so a database
  // built from them can't create a workspace. Goes away with the catch-up migration (secfix.md).
  await db.execute(sql`alter table workspaces add column if not exists allow_member_card_creation boolean default false`)
  ;[boss, manager, member] = await Promise.all([createPerson('boss'), createPerson('manager'), createPerson('member')])
  ours = await createWorkspace(boss)
  // Anyone can own a workspace: this is the member's way in.
  theirs = await createWorkspace(member)
  await addMember(ours.id, manager, 'manager')
  memberId = await addMember(ours.id, member, 'member')
})

test.describe('badges', () => {
  async function insertBadge(workspaceId: string) {
    const [badge] = await db
      .insert(badgeDefinitions)
      .values({
        workspaceId,
        // Names are unique in a workspace, and these tests share one when they run in turn.
        name: `Giver ${uuid().slice(0, 8)}`,
        category: 'automatic',
        triggerRule: { type: 'recognition_given_count', threshold: 100 },
        bonusPoints: 5,
      })
      .returning({ id: badgeDefinitions.id })
    return badge!.id
  }
  const read = async (id: string) => (await db.select().from(badgeDefinitions).where(eq(badgeDefinitions.id, id)))[0]!

  test("owning one workspace doesn't let you change another's badge", async ({ request }) => {
    const badgeDefinitionId = await insertBadge(ours.id)
    const update = await callServerFn(request, member, 'workspace-badges.functions.ts', 'updateBadgeDefinition', {
      data: { slug: theirs.slug, badgeDefinitionId, bonusPoints: 900, triggerRule: { type: 'recognition_given_count', threshold: 1 } },
    })
    const remove = await callServerFn(request, member, 'workspace-badges.functions.ts', 'deleteBadgeDefinition', {
      data: { slug: theirs.slug, badgeDefinitionId },
    })
    expect.soft(update.ok).toBe(false)
    expect.soft(remove.ok).toBe(false)
    expect(await read(badgeDefinitionId)).toMatchObject({ bonusPoints: 5, isActive: true, retiredAt: null })
  })

  test('an admin can change and retire their own, within the points cap', async ({ request }) => {
    const badgeDefinitionId = await insertBadge(ours.id)
    const call = (name: string, data: object) =>
      callServerFn(request, boss, 'workspace-badges.functions.ts', name, { data: { slug: ours.slug, badgeDefinitionId, ...data } })
    expect((await call('updateBadgeDefinition', { bonusPoints: 50 })).error).toBeNull()
    expect((await call('updateBadgeDefinition', { bonusPoints: 1_000_000 })).ok).toBe(false)
    expect((await read(badgeDefinitionId)).bonusPoints).toBe(50)
    expect((await call('deleteBadgeDefinition', {})).error).toBeNull()
    expect((await read(badgeDefinitionId)).retiredAt).not.toBeNull()
  })
})

test.describe('member profiles', () => {
  const edit = (request: Parameters<typeof callServerFn>[0], who: Person, data: object) =>
    callServerFn(request, who, 'workspace-members.functions.ts', 'updateMemberProfile', { data: { slug: ours.slug, ...data } })
  const read = async (id: string) => (await db.select().from(workspaceMembers).where(eq(workspaceMembers.id, id)))[0]!

  test("members and managers can't edit a colleague", async ({ request }) => {
    for (const who of [member, manager]) {
      const res = await edit(request, who, { memberId: ours.ownerMemberId, workPhone: '+10000000000', jobTitle: 'Intern' })
      expect.soft(res.ok).toBe(false)
    }
    expect(await read(ours.ownerMemberId)).toMatchObject({ workPhone: null, jobTitle: null })
  })

  test('people can edit themselves, and admins can edit others', async ({ request }) => {
    expect((await edit(request, member, { jobTitle: 'Designer' })).error).toBeNull()
    expect((await edit(request, member, { memberId, jobTitle: 'Lead designer' })).error).toBeNull()
    expect((await edit(request, boss, { memberId, workPhone: '+2340000000' })).error).toBeNull()
    expect(await read(memberId)).toMatchObject({ jobTitle: 'Lead designer', workPhone: '+2340000000' })
  })
})
