/**
 * Phase 7 staging load runner.
 *
 * This is intentionally opt-in. Set PHASE7_BASE_URL and provide the route
 * paths/body required by the staging fixture before running it. The runner
 * reports p50/p95/max and error rate for authenticated reads, recognition
 * writes, queue processing, analytics, and webhook ingress.
 */
type ScenarioName = 'authenticated-read' | 'recognition-write' | 'queue' | 'analytics' | 'webhook'

type Scenario = {
  name: ScenarioName
  method: 'GET' | 'POST'
  path: string
  body?: string
  headers?: Record<string, string>
}

type Result = {
  name: ScenarioName
  requests: number
  errors: number
  p50Ms: number
  p95Ms: number
  maxMs: number
}

const baseUrl = process.env.PHASE7_BASE_URL
const durationMs = Number(process.env.PHASE7_DURATION_MS ?? 30_000)
const concurrency = Math.max(1, Number(process.env.PHASE7_CONCURRENCY ?? 5))
const authHeader = process.env.PHASE7_AUTHORIZATION

if (!baseUrl) {
  throw new Error('PHASE7_BASE_URL is required; refusing to run a load test without an explicit staging target')
}

function scenarioFromEnv(name: ScenarioName, method: Scenario['method'], defaultPath: string): Scenario {
  const envKey = name.toUpperCase().replaceAll('-', '_')
  const body = process.env[`PHASE7_${envKey}_BODY`]
  const headers: Record<string, string> = {}
  if (authHeader && name !== 'webhook') headers.authorization = authHeader
  if (body) headers['content-type'] = 'application/json'
  if (name === 'webhook' && process.env.PHASE7_WEBHOOK_SIGNATURE) {
    headers['x-paystack-signature'] = process.env.PHASE7_WEBHOOK_SIGNATURE
  }
  return {
    name,
    method,
    path: process.env[`PHASE7_${envKey}_PATH`] ?? defaultPath,
    body,
    headers,
  }
}

const scenarios: Scenario[] = [
  scenarioFromEnv('authenticated-read', 'GET', '/api/v1/health'),
  scenarioFromEnv('recognition-write', 'POST', '/api/v1/recognitions'),
  scenarioFromEnv('queue', 'GET', '/api/v1/health'),
  scenarioFromEnv('analytics', 'GET', '/api/v1/health'),
  scenarioFromEnv('webhook', 'POST', '/api/webhooks/paystack'),
]

async function runScenario(scenario: Scenario): Promise<Result> {
  const durations: number[] = []
  let errors = 0
  const deadline = Date.now() + durationMs

  async function worker() {
    while (Date.now() < deadline) {
      const started = performance.now()
      try {
        const response = await fetch(new URL(scenario.path, baseUrl), {
          method: scenario.method,
          headers: scenario.headers,
          body: scenario.body,
        })
        durations.push(performance.now() - started)
        if (!response.ok) errors++
        await response.arrayBuffer()
      } catch {
        durations.push(performance.now() - started)
        errors++
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  durations.sort((a, b) => a - b)
  const percentile = (p: number) => durations.length === 0
    ? 0
    : Math.round(durations[Math.min(durations.length - 1, Math.floor(durations.length * p))]!)
  return {
    name: scenario.name,
    requests: durations.length,
    errors,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    maxMs: Math.round(durations.at(-1) ?? 0),
  }
}

const results = await Promise.all(scenarios.map(runScenario))
console.log(JSON.stringify({
  target: baseUrl,
  durationMs,
  concurrency,
  results,
}, null, 2))

if (results.some((result) => result.requests === 0 || result.errors > result.requests * 0.05)) {
  process.exitCode = 1
}
