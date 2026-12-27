import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { apiError, apiResponse, getIdempotencyKey, getRequestId, hasExceededBodyLimit, hashRequestBody } from '@/lib/api-v1'
import { getApiWorkspaceAccess } from '@/lib/api-v1-auth'
import { claimIdempotencyKey, completeIdempotencyKey, releaseIdempotencyKey } from '@/lib/idempotency'
import { getApplicationComposition } from '@/modules/composition-root'
import { asMemberId, asUserId, asWorkspaceId } from '@/modules/shared/ids'

// Room for the longest message in any alphabet.
const MAX_BODY_BYTES = 256 * 1024

const recognitionSchema = z.object({
  recipientUserId: z.uuid(),
  message: z.string().trim().min(1).max(30000),
  summary: z.string().trim().max(150).optional(),
  valueIds: z.array(z.uuid()).max(5).optional(),
  points: z.number().int().min(0).max(10000).default(0),
})

function replayResponse(responseBody: unknown, statusCode: number, requestId: string) {
  return Response.json(responseBody, {
    status: statusCode,
    headers: { 'x-request-id': requestId },
  })
}

export const Route = createFileRoute('/api/v1/workspaces/$workspaceId/recognitions')({
  server: {
    handlers: {
      POST: async ({ request, params }: { request: Request; params: { workspaceId: string } }) => {
        const requestId = getRequestId(request)
        try {
          // Before reading the body: a stranger shouldn't be able to make the server hold a large one.
          const access = await getApiWorkspaceAccess(request, params.workspaceId, 'nods.send')
          if (access.status === 401) return apiError(401, 'UNAUTHORIZED', 'Authentication required', requestId)
          if (access.status === 403) return apiError(403, 'FORBIDDEN', 'Recognition access denied', requestId)

          const idempotencyKey = getIdempotencyKey(request)
          if (!idempotencyKey) {
            return apiError(400, 'BAD_REQUEST', 'Idempotency-Key header is required and must be at most 255 characters', requestId)
          }
          if (hasExceededBodyLimit(request, MAX_BODY_BYTES)) {
            return apiError(413, 'BAD_REQUEST', 'Request body is too large', requestId)
          }

          const rawBody = await request.text()
          let payload: z.infer<typeof recognitionSchema>
          try {
            payload = recognitionSchema.parse(JSON.parse(rawBody))
          } catch (error) {
            return apiError(400, 'BAD_REQUEST', 'Invalid recognition payload', requestId, error instanceof z.ZodError ? error.flatten() : undefined)
          }

          const scope = `workspace:${params.workspaceId}:recognitions:${access.session.user.id}`
          const claim = await claimIdempotencyKey({
            scope,
            key: idempotencyKey,
            requestHash: hashRequestBody(rawBody),
          })
          if (claim.state === 'conflict') return apiError(409, 'CONFLICT', 'Idempotency key was used with a different request', requestId)
          if (claim.state === 'in_progress') return apiError(409, 'CONFLICT', 'A request with this idempotency key is already in progress', requestId)
          if (claim.state === 'replay') return replayResponse(claim.responseBody, claim.statusCode, requestId)

          try {
            const application = getApplicationComposition().recognition
            const result = await application.createPublished({
              actor: {
                userId: asUserId(access.session.user.id),
                sessionId: null,
                workspaceId: asWorkspaceId(params.workspaceId),
                memberId: asMemberId(access.member.id),
                effectiveRole: access.member.role,
              },
              workspaceId: asWorkspaceId(params.workspaceId),
              recognitionMode: access.workspace.recognitionMode ?? 'points',
              recipientUserId: asUserId(payload.recipientUserId),
              message: payload.message,
              summary: payload.summary,
              valueIds: payload.valueIds,
              points: payload.points,
              requestId,
            })

            const responseResult = {
              id: result.id,
              slug: result.slug,
              recipientUserId: result.recipientUserId,
              status: result.status,
            }

            const responseBody = { data: responseResult, meta: { requestId } }
            if (claim.id) await completeIdempotencyKey(claim.id, { statusCode: 201, responseBody })
            return apiResponse(responseResult, requestId, { status: 201 })
          } catch (error) {
            if (claim.id) await releaseIdempotencyKey(claim.id)
            throw error
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unable to create recognition'
          if (message.includes('yourself') || message.includes('active workspace member')) {
            return apiError(400, 'BAD_REQUEST', message, requestId)
          }
          if (message.includes('Insufficient allowance')) {
            return apiError(409, 'CONFLICT', message, requestId)
          }
          console.error('[api/v1/recognitions]', { requestId, error })
          return apiError(500, 'INTERNAL_ERROR', 'Unable to create recognition', requestId)
        }
      },
    },
  },
})
