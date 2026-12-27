/** People see only what they were promised: nods, group cards, profiles and share images. */
import { createHmac } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { sql } from 'drizzle-orm'
import { giftLinks } from '../../../src/lib/db/schema/gift-links'
import { groupNodContributors, groupNods } from '../../../src/lib/db/schema/group-nods'
import { nodRecipients, nodResponses, nods } from '../../../src/lib/db/schema/nods'
import { orders } from '../../../src/lib/db/schema/orders'
import { workspaceMembers, workspaces } from '../../../src/lib/db/schema/workspaces'
import { hashContributorEmail } from '../../../src/lib/contributor-email-hash'
import { callServerFn, canRun, createPerson, db, requestHeaders, uuid, type Person } from './call'

test.skip(!canRun, 'needs the local CI database (db.localtest.me)')

type Request = Parameters<typeof callServerFn>[0]

let sender: Person
let colleague: Person
let outsider: Person

test.beforeAll(async () => {
  // See workspace.spec.ts.
  await db.execute(sql`alter table workspaces add column if not exists allow_member_card_creation boolean default false`)
  ;[sender, colleague, outsider] = await Promise.all([createPerson('sender'), createPerson('colleague'), createPerson('outsider')])
})

/** Text no other row has, so finding it in a response means that row leaked. */
const secret = (label: string) => `${label}-${uuid()}`

async function insertNod(values: Partial<typeof nods.$inferInsert> & { messageBody: string }) {
  const [nod] = await db
    .insert(nods)
    .values({ senderId: sender.id, status: 'published', publishedAt: new Date(), slug: `sec-${uuid()}`, ...values })
    .returning({ id: nods.id })
  return nod!.id
}

async function insertWorkspaceNod(messageBody: string) {
  const slug = `sec-${uuid()}`
  const [ws] = await db.insert(workspaces).values({ name: slug, slug, ownerId: sender.id }).returning({ id: workspaces.id })
  await db.insert(workspaceMembers).values([sender, colleague].map((p) => ({ workspaceId: ws!.id, userId: p.id, status: 'active' })))
  const id = await insertNod({ messageBody, workspaceId: ws!.id, hiddenFromWall: false })
  await db.insert(nodRecipients).values({ nodId: id, recipientName: colleague.name, claimedByUserId: colleague.id })
  return { id, workspaceId: ws!.id }
}

const get = (request: Request, who: Person | null, file: string, name: string, data: unknown) =>
  callServerFn(request, who, file, name, { method: 'GET', data })

test.describe('workspace nods', () => {
  test('stay out of public profiles', async ({ request }) => {
    const [internal, personal] = [secret('internal'), secret('personal')]
    await insertWorkspaceNod(internal)
    await insertNod({ messageBody: personal })
    for (const username of [sender.username, colleague.username]) {
      const profile = await get(request, null, 'profile.functions.ts', 'getPublicProfile', username)
      expect(profile.error).toBeNull()
      expect(profile.raw, username).not.toContain(internal)
      if (username === sender.username) expect(profile.raw).toContain(personal)
    }
  })

  test('can only be read, reacted to and commented on by members', async ({ request }) => {
    const [message, comment] = [secret('internal'), secret('comment')]
    const { id } = await insertWorkspaceNod(message)
    await db.insert(nodResponses).values({ nodId: id, userId: colleague.id, responseBody: comment })
    const data = { nodId: id, emoji: '👏' }

    for (const who of [null, outsider]) {
      expect.soft((await get(request, who, 'nod-view.functions.ts', 'getPublicNod', id)).result ?? null).toBeNull()
      expect.soft((await get(request, who, 'reactions.functions.ts', 'getNodInteractions', { nodId: id })).raw).not.toContain(comment)
    }
    expect.soft((await callServerFn(request, outsider, 'reactions.functions.ts', 'toggleReaction', { data })).ok).toBe(false)
    expect.soft((await callServerFn(request, outsider, 'reactions.functions.ts', 'addNodResponse', { data: { nodId: id, responseBody: 'hello' } })).ok).toBe(false)

    expect((await get(request, colleague, 'nod-view.functions.ts', 'getPublicNod', id)).result?.messageBody).toBe(message)
    expect((await get(request, colleague, 'reactions.functions.ts', 'getNodInteractions', { nodId: id })).raw).toContain(comment)
    expect((await callServerFn(request, colleague, 'reactions.functions.ts', 'toggleReaction', { data })).error).toBeNull()
  })

  test('someone who left loses access', async ({ request }) => {
    const { id, workspaceId } = await insertWorkspaceNod(secret('internal'))
    await db.delete(workspaceMembers).where(sql`${workspaceMembers.workspaceId} = ${workspaceId} and ${workspaceMembers.userId} = ${colleague.id}`)
    expect((await get(request, colleague, 'nod-view.functions.ts', 'getPublicNod', id)).result ?? null).toBeNull()
  })
})

test('personal nods stay open to everyone', async ({ request }) => {
  const message = secret('personal')
  const id = await insertNod({ messageBody: message })
  expect((await get(request, null, 'nod-view.functions.ts', 'getPublicNod', id)).result?.messageBody).toBe(message)
  const guestKey = 'guest-key-0123456789'
  expect((await callServerFn(request, null, 'reactions.functions.ts', 'addNodResponse', { data: { nodId: id, responseBody: 'Lovely', guestKey } })).error).toBeNull()
  const seen = await get(request, null, 'reactions.functions.ts', 'getNodInteractions', { nodId: id, guestKey })
  expect(seen.result).toMatchObject({ canInteract: true, responses: [{ responseBody: 'Lovely', isMine: true }] })
})

test.describe('group cards', () => {
  let organizer: Person
  let shy: Person
  let signer: Person

  test.beforeAll(async () => {
    ;[organizer, shy, signer] = await Promise.all([createPerson('organizer'), createPerson('shy'), createPerson('signer')])
  })

  async function insertGroup(status: 'draft' | 'published') {
    const inviteCode = `sec${uuid().slice(0, 9)}`
    const [group] = await db
      .insert(groupNods)
      .values({ organizerId: organizer.id, title: 'Farewell', inviteCode, status, isOpen: true, giftMode: 'individual', fundingAccountDetails: 'GTB 0123456789', publishedAt: status === 'published' ? new Date() : null })
      .returning({ id: groupNods.id })
    const groupId = group!.id
    await db.insert(nodRecipients).values({ groupNodId: groupId, recipientName: 'Ada' })
    const seat = async (person: Person | null, name: string, message: string | null, over: Partial<typeof groupNodContributors.$inferInsert> = {}) => {
      const nodId = message
        ? await insertNod({ senderId: person?.id ?? null, messageBody: message, groupNodId: groupId, nodType: 'group', publishedAt: null, slug: null })
        : null
      const [row] = await db
        .insert(groupNodContributors)
        .values({ groupNodId: groupId, userId: person?.id ?? null, contributorName: name, nodId, ...over })
        .returning({ id: groupNodContributors.id })
      return { id: row!.id, nodId }
    }
    return { groupId, inviteCode, seat }
  }

  test('a signer who chose Anonymous is named only to the organizer', async ({ request }) => {
    const { groupId, seat } = await insertGroup('published')
    await seat(organizer, organizer.name, 'From me')
    await seat(signer, signer.name, 'From a friend')
    await seat(shy, shy.name, 'From someone', { isAnonymous: true, ownGiftNote: 'A scarf' })
    await seat(null, 'Invited Butsilent', null)

    const recipientKey = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(`group-recipient:${groupId}`).digest('base64url').slice(0, 24)
    const views = {
      page: await get(request, null, 'group-publish.functions.ts', 'getPublishedGroupNod', { groupId }),
      recipient: await get(request, null, 'group-publish.functions.ts', 'getPublishedGroupNod', { groupId, recipientKey }),
      wall: await get(request, null, 'wall.functions.ts', 'getWallNods', { sort: 'recent' }),
      signer: await get(request, signer, 'group-nods.functions.ts', 'getGroupNod', groupId),
    }
    for (const [name, view] of Object.entries(views)) {
      expect(view.error, name).toBeNull()
      expect.soft(view.raw, name).not.toContain(shy.name)
      expect.soft(view.raw, name).not.toContain(shy.id)
    }
    expect(views.page.raw).toContain('From someone')
    expect(views.recipient.raw).toContain('A scarf')
    expect(views.wall.raw).toContain(groupId)
    // Only invited: they never agreed to be shown anywhere.
    expect(views.wall.raw).not.toContain('Butsilent')

    expect((await get(request, organizer, 'group-nods.functions.ts', 'getGroupNod', groupId)).raw).toContain(shy.name)
    expect((await get(request, shy, 'group-nods.functions.ts', 'getGroupNod', groupId)).raw).toContain(shy.name)
  })

  test("a signer can't read or replace someone else's card", async ({ request }) => {
    const { groupId, inviteCode, seat } = await insertGroup('draft')
    const theirs = await seat(null, 'Bola', secret('bola'))
    const mine = await seat(signer, signer.name, 'Mine')

    const seen = await get(request, signer, 'group-nods.functions.ts', 'getGroupNod', groupId)
    expect(seen.error).toBeNull()
    expect(seen.raw).not.toContain(theirs.id)
    expect(seen.raw).not.toContain(mine.id)
    expect((await get(request, organizer, 'group-nods.functions.ts', 'getGroupNod', groupId)).raw).toContain(theirs.id)

    // Bola's own link still opens their card.
    const own = await get(request, null, 'group-contributions.functions.ts', 'getGroupNodByInviteForContribute', { inviteCode, contributorId: theirs.id })
    expect(own.result?.existingCard?.messageBody).toContain('bola-')
  })

  test('knowing the id of a draft is not an invitation', async ({ request }) => {
    const { groupId, seat } = await insertGroup('draft')
    await seat(organizer, organizer.name, null)
    await seat(null, 'By email', null, { contributorEmailHash: hashContributorEmail(colleague.email) })

    const view = await get(request, outsider, 'group-contributions.functions.ts', 'getGroupNodForContribute', groupId)
    expect.soft(view.ok).toBe(false)
    expect.soft(view.raw).not.toContain('0123456789')
    const card = { groupId, messageBody: 'Hello', customization: {} }
    expect.soft((await callServerFn(request, outsider, 'group-contributions.functions.ts', 'contributeToGroupNod', { data: card })).ok).toBe(false)

    for (const who of [organizer, colleague]) {
      expect((await get(request, who, 'group-contributions.functions.ts', 'getGroupNodForContribute', groupId)).error, who.name).toBeNull()
      expect((await callServerFn(request, who, 'group-contributions.functions.ts', 'contributeToGroupNod', { data: card })).error, who.name).toBeNull()
    }
  })

  test("a message can't be read outside its card, or on its writer's profile", async ({ request }) => {
    const message = secret('surprise')
    const { seat } = await insertGroup('draft')
    const { nodId } = await seat(shy, shy.name, message, { isAnonymous: true })
    for (const who of [null, outsider, signer]) {
      expect.soft((await get(request, who, 'nod-view.functions.ts', 'getPublicNod', nodId)).result ?? null).toBeNull()
    }
    expect((await get(request, null, 'profile.functions.ts', 'getPublicProfile', shy.username)).raw).not.toContain(message)
  })
})

test("the buyer of a gift doesn't see where its claimer lives", async ({ request }) => {
  const address = secret('Claimer Street')
  const insertOrder = async (claimedByUserId: string | null) => {
    const [order] = await db
      .insert(orders)
      .values({ userId: sender.id, orderNumber: `S-${uuid().slice(0, 12)}`, subtotal: '1000.00', total: '1000.00', currencyCode: 'NGN', shippingAddress: { address, state: 'Lagos', country: 'NG' } })
      .returning({ id: orders.id })
    await db.insert(giftLinks).values({ token: uuid(), orderId: order!.id, createdByUserId: sender.id, claimedByUserId, status: claimedByUserId ? 'claimed' : 'pending', expiresAt: new Date(Date.now() + 86_400_000) })
    return order!.id
  }
  const read = async (id: string) => get(request, sender, 'order.functions.ts', 'getOrder', id)
  expect((await read(await insertOrder(colleague.id))).raw).not.toContain(address)
  for (const id of [await insertOrder(null), await insertOrder(sender.id)]) expect((await read(id)).raw).toContain(address)
})

test('media must come from our own storage', async ({ request }) => {
  const nod = (audioUrl: string) => ({
    messageBody: 'Hi', summary: '', audioUrl, audioDurationSecs: 3, customization: {}, publish: false,
    recipient: { recipientName: 'Ada', email: '', phoneNumber: '', isWhatsApp: false, instagramHandle: '', twitterHandle: '', facebookProfile: '', sendPhysicalCopy: false, physicalType: null, deliveryAddress: { address: '', state: '', country: '' } },
  })
  const save = (audioUrl: string) => callServerFn(request, sender, 'nods.functions.ts', 'saveNod', { data: nod(audioUrl) })
  const ours = process.env.R2_PUBLIC_URL!
  for (const url of ['https://evil.example/track.webm', `${ours}.evil.example/a.webm`, `${ours}/../x`, 'javascript:alert(1)']) {
    expect.soft((await save(url)).ok, url).toBe(false)
  }
  expect((await save(`${ours}/nod-audio/a.webm`)).error).toBeNull()
})

test.describe('share images', () => {
  const image = (request: Request, id: string, ip?: string) => request.get(`/api/og/${id}`, { headers: requestHeaders(null, ip), maxRedirects: 0 })

  test('are only drawn for nods anyone may read', async ({ request }) => {
    const { id: internal } = await insertWorkspaceNod(secret('internal'))
    const personal = await insertNod({ messageBody: 'Thank you' })
    for (const id of [internal, 'no-such-nod']) {
      const res = await image(request, id)
      expect(res.status()).toBe(302)
      expect(res.headers().location).toBe('/og-default.png')
    }
    expect((await request.get('/og-default.png')).headers()['content-type']).toBe('image/png')
    const drawn = await image(request, personal)
    expect(drawn.status()).toBe(200)
    expect(drawn.headers()['cache-control']).toContain('s-maxage=3600')
  })

  test('are limited per visitor', async ({ request }) => {
    const statuses = await Promise.all(Array.from({ length: 70 }, () => image(request, 'no-such-nod', '10.77.0.1').then((r) => r.status())))
    expect(statuses).toContain(429)
  })
})
