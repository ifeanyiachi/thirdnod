import { AppError } from './errors'

export type Result<T, E extends Error = AppError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E }

export const ok = <T>(value: T): Result<T> => ({ ok: true, value })
export const err = <E extends Error>(error: E): Result<never, E> => ({ ok: false, error })

export function isOk<T, E extends Error>(result: Result<T, E>): result is { ok: true; value: T } {
  return result.ok
}

export function isErr<T, E extends Error>(result: Result<T, E>): result is { ok: false; error: E } {
  return !result.ok
}
