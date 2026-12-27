import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { isWorkspaceApi, isWorkspaceFunction, isWorkspacePage, workspacesEnabled } from '@/lib/workspace-switch'

// Start only adds this by itself when there is no start.ts.
const csrf = createCsrfMiddleware({ filter: (ctx) => ctx.handlerType === 'serverFn' })

const workspacePages = createMiddleware().server(({ request, next }) => {
  const { pathname } = new URL(request.url)
  if (!workspacesEnabled(process.env)) {
    if (isWorkspaceApi(pathname)) return new Response('Not found', { status: 404 })
    if (isWorkspacePage(pathname)) return new Response(null, { status: 302, headers: { location: '/' } })
  }
  return next()
})

/** Covers every function in those files, including ones no page uses. */
const workspaceFunctions = createMiddleware({ type: 'function' }).server(({ next, serverFnMeta }) => {
  if (isWorkspaceFunction(serverFnMeta.filename) && !workspacesEnabled(process.env)) {
    throw new Error('Workspaces are not available')
  }
  return next()
})

export const startInstance = createStart(() => ({
  requestMiddleware: [csrf, workspacePages],
  functionMiddleware: [workspaceFunctions],
}))
