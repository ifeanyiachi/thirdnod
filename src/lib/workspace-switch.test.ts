import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { isWorkspaceApi, isWorkspaceFunction, isWorkspacePage, workspacesEnabled } from './workspace-switch'

describe('workspacesEnabled', () => {
  it('is off unless asked for, or in development and tests', () => {
    expect(workspacesEnabled({ NODE_ENV: 'production' })).toBe(false)
    expect(workspacesEnabled({})).toBe(false)
    expect(workspacesEnabled({ NODE_ENV: 'staging' })).toBe(false)
    expect(workspacesEnabled({ NODE_ENV: 'development' })).toBe(true)
    expect(workspacesEnabled({ NODE_ENV: 'test' })).toBe(true)
  })

  it('follows the setting over the mode', () => {
    expect(workspacesEnabled({ NODE_ENV: 'production', WORKSPACES_ENABLED: 'true' })).toBe(true)
    expect(workspacesEnabled({ NODE_ENV: 'development', WORKSPACES_ENABLED: 'false' })).toBe(false)
  })
})

describe('what counts as workspaces', () => {
  it('covers every file of server functions that uses the workspace checks', () => {
    // These use a workspace check for one upload each; the rest of the file is personal.
    const mixed = ['upload.functions.ts']
    const files = readdirSync('src/lib').filter((f) => f.endsWith('.functions.ts'))
    const usesChecks = files.filter((f) => readFileSync(`src/lib/${f}`, 'utf8').includes("from './workspace-auth'"))
    expect(usesChecks.length).toBeGreaterThan(15)
    for (const f of usesChecks) if (!mixed.includes(f)) expect(isWorkspaceFunction(`src/lib/${f}`), f).toBe(true)
  })

  it('leaves the personal product alone', () => {
    for (const f of ['nods', 'order', 'group-nods', 'wall', 'auth', 'upload']) {
      expect(isWorkspaceFunction(`src/lib/${f}.functions.ts`), f).toBe(false)
    }
  })

  it('reads Windows and build-time file names', () => {
    expect(isWorkspaceFunction('src\\lib\\teams.functions.ts')).toBe(true)
    expect(isWorkspaceFunction('/src/lib/workspace-feed.functions.ts?tss-serverfn-split')).toBe(true)
  })

  it('knows the pages and the API', () => {
    for (const p of ['/workspace/acme/feed', '/open-workspace', '/card/abc', '/claim-account']) expect(isWorkspacePage(p), p).toBe(true)
    for (const p of ['/', '/nods', '/cards', '/wall', '/groups/new']) expect(isWorkspacePage(p), p).toBe(false)
    expect(isWorkspaceApi('/api/v1/workspaces/1/members')).toBe(true)
    expect(isWorkspaceApi('/api/v1/health')).toBe(false)
  })
})
