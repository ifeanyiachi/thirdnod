/**
 * Calls server functions straight over HTTP, as a chosen person or signed out. Every
 * `createServerFn` is a public endpoint: route guards and the UI never see these requests, so
 * this is how access checks have to be tested.
 *
 * Only runs against the local CI database, on a production build (that is what fixes the ids).
 */
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import { type APIRequestContext } from '@playwright/test'
import { drizzle } from 'drizzle-orm/neon-http'
import { createPlugin, fromCrossJSON, toJSON, type SerovalNode } from 'seroval'
import { sessions, users } from '../../../src/lib/db/schema/users'
import { neon } from '../db'

const databaseUrl = process.env.DATABASE_URL ?? ''

/** CI always has the local database, so these specs can't be skipped there without failing. */
export const canRun = !!process.env.CI || (databaseUrl !== '' && new URL(databaseUrl).hostname === 'db.localtest.me')

// The placeholder only has to parse: skipped specs still load this file.
export const db = drizzle({ client: neon(databaseUrl || 'postgres://u:p@db.localtest.me/none') })

export type Person = { id: string; email: string; name: string; username: string; cookie: string }

/** A signed-in person with their own session, without using up the sign-in rate limit. */
export async function createPerson(label: string): Promise<Person> {
  const tag = randomBytes(4).toString('hex')
  const email = `${label}.${tag}@security.example`
  const username = `${label}_${tag}`
  const name = `${label} ${tag}`
  const [user] = await db
    .insert(users)
    .values({ email, name, displayName: name, username, emailVerified: true, status: 'active' })
    .returning({ id: users.id })
  const token = randomBytes(24).toString('hex')
  // A full-length session: a shorter one gets renewed, and the request client would keep the renewed
  // cookie and send it with later signed-out calls.
  await db.insert(sessions).values({ userId: user!.id, token, expiresAt: new Date(Date.now() + 30 * 24 * 3_600_000) })
  // How Better Auth signs its session cookie.
  const signature = createHmac('sha256', process.env.BETTER_AUTH_SECRET!).update(token).digest('base64')
  return { id: user!.id, email, name, username, cookie: `better-auth.session_token=${encodeURIComponent(`${token}.${signature}`)}` }
}

/** How the server sends an error a function threw. Only reading it is needed here. */
const errorPlugin = createPlugin<Error, { message: SerovalNode }>({
  tag: '$TSR/Error',
  test: () => false,
  parse: {},
  serialize: () => '',
  deserialize: (node, ctx) => new Error(ctx.deserialize(node.message) as string),
})

/** Headers of a same-site browser request, each from its own address so limits don't mix. */
export function requestHeaders(who: Person | null, ip = randomIp(), origin = 'http://localhost:3100'): Record<string, string> {
  return {
    origin,
    'x-forwarded-for': ip,
    // Always set: without it, the request client adds whatever cookies earlier calls left behind.
    cookie: who?.cookie ?? '',
  }
}

export function randomIp() {
  return `10.${[...randomBytes(3)].join('.')}`
}

export type CallResult = {
  ok: boolean
  status: number
  /** Everything the server sent, for checking that something private isn't in it. */
  raw: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- shape depends on the function
  result: any
  error: string | null
}

/** `file` is relative to src/lib, e.g. 'order.functions.ts'. */
export async function callServerFn(
  request: APIRequestContext,
  who: Person | null,
  file: string,
  name: string,
  options: { data?: unknown; form?: Record<string, { name: string; mimeType: string; buffer: Buffer }>; method?: 'GET' | 'POST'; ip?: string; origin?: string; keptCookies?: boolean } = {},
): Promise<CallResult> {
  const id = createHash('sha256').update(`src/lib/${file}--${name}_createServerFn_handler`).digest('hex')
  const method = options.form ? 'POST' : (options.method ?? 'POST')
  const headers = { ...requestHeaders(who, options.ip, options.origin), 'x-tsr-serverFn': 'true', accept: 'application/json' }
  // As the browser that signed in through this request context, rather than as `who`.
  if (options.keptCookies) delete (headers as Record<string, string>).cookie
  const payload = options.data === undefined ? undefined : JSON.stringify(toJSON({ data: options.data }))

  const res = await request.fetch(`/_serverFn/${id}`, {
    method,
    headers: options.form || !payload || method === 'GET' ? headers : { ...headers, 'content-type': 'application/json' },
    ...(options.form ? { multipart: options.form } : {}),
    ...(payload && method === 'GET' ? { params: { payload } } : {}),
    ...(payload && method === 'POST' && !options.form ? { data: payload } : {}),
  })

  const raw = await res.text()
  let decoded: unknown = null
  try {
    decoded = fromCrossJSON(JSON.parse(raw), { refs: new Map(), plugins: [errorPlugin] })
  } catch (cause) {
    // A plain 404 or 500 isn't a serialized result. A 200 always is: never guess at one.
    if (res.ok()) throw new Error(`Can't read the response of ${name}: ${raw.slice(0, 300)}`, { cause })
  }
  const envelope = decoded as { result?: unknown; error?: unknown } | Error | null
  const thrown = envelope instanceof Error ? envelope : envelope?.error
  const error = thrown instanceof Error ? thrown.message : thrown ? String(thrown) : res.ok() ? null : raw.slice(0, 300)
  return {
    ok: res.ok() && !error,
    status: res.status(),
    raw,
    result: envelope && !(envelope instanceof Error) ? envelope.result : undefined,
    error,
  }
}

export const uuid = randomUUID
