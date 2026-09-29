import { createFileRoute } from '@tanstack/react-router'
import { apiError, apiResponse, getRequestId } from '@/lib/api-v1'
import { getApiWorkspaceAccess, getApiWorkspaceMembers } from '@/lib/api-v1-auth'

export const Route = createFileRoute('/api/v1/workspaces/$workspaceId/members')({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { workspaceId: string } }) => {
        const requestId = getRequestId(request)
        try {
          const access = await getApiWorkspaceAccess(request, params.workspaceId, 'members.list')
          if (access.status === 401) return apiError(401, 'UNAUTHORIZED', 'Authentication required', requestId)
          if (access.status === 403) return apiError(403, 'FORBIDDEN', 'Workspace access denied', requestId)

          const members = await getApiWorkspaceMembers(params.workspaceId)
          return apiResponse({
            workspaceId: params.workspaceId,
            members: members.map((member) => ({
              id: member.id,
              userId: member.userId,
              name: member.name ?? member.legalName,
              email: member.email,
              image: member.image,
              role: member.role,
              jobTitle: member.jobTitle,
              department: member.departmentName ?? member.department,
              departmentId: member.departmentId,
              status: member.status,
              joinedAt: member.joinedAt,
            })),
          }, requestId)
        } catch (error) {
          console.error('[api/v1/members]', { requestId, error })
          return apiError(500, 'INTERNAL_ERROR', 'Unable to load workspace members', requestId)
        }
      },
    },
  },
})
