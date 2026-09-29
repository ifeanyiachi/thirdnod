import { createFileRoute, redirect, Outlet } from '@tanstack/react-router'
import { effectiveRole, hasMinRole } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'

export const Route = createFileRoute('/_protected/workspace/$slug/org/departments')({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasMinRole(role, 'workspace_admin')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/org/people` as '/' })
    }
  },
  component: Outlet,
})
