import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { PHASE0_FIXTURE } from './phase0-fixture'

type BaselineObservation = {
  method: string
  path: string
  status: number | 'network-error'
  durationMs: number
  contentType: string | null
  requestId: string | null
  body: {
    kind: 'json' | 'text' | 'empty' | 'unavailable'
    keys?: string[]
    errorCode?: string
    errorMessage?: string
    text?: string
  }
}

const baseUrl = (process.env.PHASE0_BASELINE_URL ?? '').replace(/\/$/, '')
const workspaceId = process.env.PHASE0_BASELINE_WORKSPACE_ID ?? PHASE0_FIXTURE.workspaces.alpha.id
const outputPath = resolve(process.env.PHASE0_BASELINE_OUTPUT ?? 'docs/evidence/phase0-baseline.json')

if (!baseUrl) throw new Error('PHASE0_BASELINE_URL is required; point it at an approved staging deployment')

async function observe(path: string, init?: RequestInit): Promise<BaselineObservation> {
  const startedAt = Date.now()
  try {
    const response = await fetch(`${baseUrl}${path}`, init)
    const contentType = response.headers.get('content-type')
    const requestId = response.headers.get('x-request-id')
    const raw = await response.text()
    let body: BaselineObservation['body'] = { kind: raw ? 'text' : 'empty' }
    if (contentType?.includes('application/json') && raw) {
      try {
        const json = JSON.parse(raw) as Record<string, unknown>
        const error = typeof json.error === 'object' && json.error !== null
          ? json.error as Record<string, unknown>
          : undefined
        body = {
          kind: 'json',
          keys: Object.keys(json).sort(),
          errorCode: typeof error?.code === 'string' ? error.code : undefined,
          errorMessage: typeof error?.message === 'string' ? error.message : undefined,
        }
      } catch {
        body = { kind: 'text', text: raw.slice(0, 160) }
      }
    } else if (raw) {
      body = { kind: 'text', text: raw.slice(0, 160) }
    }
    return {
      method: init?.method ?? 'GET',
      path,
      status: response.status,
      durationMs: Date.now() - startedAt,
      contentType,
      requestId,
      body,
    }
  } catch {
    return {
      method: init?.method ?? 'GET',
      path,
      status: 'network-error',
      durationMs: Date.now() - startedAt,
      contentType: null,
      requestId: null,
      body: { kind: 'unavailable' },
    }
  }
}

const observations = await Promise.all([
  observe('/api/v1/health'),
  observe(`/api/v1/workspaces/${workspaceId}/members`),
  observe(`/api/v1/workspaces/${workspaceId}/analytics`),
  observe(`/api/v1/workspaces/${workspaceId}/recognitions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  }),
  observe('/api/cron/process-queue'),
  observe('/api/webhooks/paystack', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ event: 'phase0.baseline' }),
  }),
])

const document = {
  capturedAt: new Date().toISOString(),
  baseUrl,
  workspaceId,
  observations,
  notes: [
    'This file records response metadata, stable error contracts, and latency only; response payloads and secrets are intentionally not stored.',
    'Run against staging with PHASE0_BASELINE_URL. Do not point this command at production without an approved measurement window.',
  ],
}

await mkdir(dirname(outputPath), { recursive: true })
await writeFile(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8')
console.log(`Wrote ${outputPath}`)
