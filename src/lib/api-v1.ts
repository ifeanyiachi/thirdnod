import { createHash, randomUUID } from 'node:crypto'

export type ApiErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'

export function getRequestId(request: Request): string {
  const supplied = request.headers.get('x-request-id')?.trim()
  return supplied && /^[A-Za-z0-9._:-]{1,120}$/.test(supplied) ? supplied : randomUUID()
}

export function apiResponse<T>(data: T, requestId: string, init?: ResponseInit) {
  return Response.json({ data, meta: { requestId } }, {
    ...init,
    headers: {
      ...Object.fromEntries(new Headers(init?.headers).entries()),
      'x-request-id': requestId,
    },
  })
}

export function apiError(
  status: number,
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: unknown,
) {
  return Response.json(
    { error: { code, message, requestId, ...(details === undefined ? {} : { details }) }, meta: { requestId } },
    {
      status,
      headers: {
        ...Object.fromEntries(new Headers().entries()),
        'x-request-id': requestId,
      },
    },
  )
}

export function getIdempotencyKey(request: Request): string | null {
  const value = request.headers.get('idempotency-key')?.trim()
  if (!value) return null
  return value.length <= 255 ? value : null
}

export function hashRequestBody(body: string): string {
  return createHash('sha256').update(body).digest('hex')
}

export function hasExceededBodyLimit(request: Request, maxBytes: number): boolean {
  const contentLength = request.headers.get('content-length')
  return contentLength !== null && Number.isFinite(Number(contentLength)) && Number(contentLength) > maxBytes
}
