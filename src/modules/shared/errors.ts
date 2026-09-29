export type AppErrorCode =
  | 'VALIDATION'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'RATE_LIMITED'
  | 'DEPENDENCY_FAILURE'
  | 'INTERNAL'

export class AppError extends Error {
  readonly name = 'AppError'

  constructor(
    readonly code: AppErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
    options?: ErrorOptions,
  ) {
    super(message, options)
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError
}

export function toAppError(error: unknown, fallbackMessage = 'Unexpected application error') {
  if (isAppError(error)) return error
  return new AppError('INTERNAL', error instanceof Error ? error.message : fallbackMessage, undefined, {
    cause: error,
  })
}
