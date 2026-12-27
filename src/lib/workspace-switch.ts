/**
 * Workspaces stay off in production until their access checks are finished (secfix.md, phases 5
 * to 7). Hiding their pages isn't enough: every server function is an endpoint of its own.
 */
const WORKSPACE_FUNCTION_FILE = /(^|\/)src\/lib\/(workspace[a-z-]*|teams|departments)\.functions\.ts$/

const WORKSPACE_PAGES = /^\/(workspace|open-workspace|workspace-invite|workspace-join|card|milestone-card|claim-account)(\/|$)/

/** On only when asked for, or in development and tests. */
export function workspacesEnabled(source: Record<string, string | undefined>): boolean {
  if (source.WORKSPACES_ENABLED) return source.WORKSPACES_ENABLED === 'true'
  return source.NODE_ENV === 'development' || source.NODE_ENV === 'test'
}

export function isWorkspaceFunction(filename: string): boolean {
  return WORKSPACE_FUNCTION_FILE.test(filename.replace(/\\/g, '/').split('?')[0]!)
}

export function isWorkspacePage(pathname: string): boolean {
  return WORKSPACE_PAGES.test(pathname)
}

export function isWorkspaceApi(pathname: string): boolean {
  return pathname.startsWith('/api/v1/workspaces')
}
