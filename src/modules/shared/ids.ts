/**
 * Branded identifiers keep application contracts from accepting the wrong
 * entity ID while remaining plain strings at runtime.
 */
export type BrandedId<T extends string> = string & { readonly __brand: T }

export type UserId = BrandedId<'UserId'>
export type SessionId = BrandedId<'SessionId'>
export type WorkspaceId = BrandedId<'WorkspaceId'>
export type MemberId = BrandedId<'MemberId'>
export type RecognitionId = BrandedId<'RecognitionId'>
export type EventId = BrandedId<'EventId'>

function asId<T extends string>(value: string, name: string): BrandedId<T> {
  if (!value.trim()) throw new Error(`${name} cannot be empty`)
  return value as BrandedId<T>
}

export const asUserId = (value: string) => asId<'UserId'>(value, 'User ID')
export const asSessionId = (value: string) => asId<'SessionId'>(value, 'Session ID')
export const asWorkspaceId = (value: string) => asId<'WorkspaceId'>(value, 'Workspace ID')
export const asMemberId = (value: string) => asId<'MemberId'>(value, 'Member ID')
export const asRecognitionId = (value: string) => asId<'RecognitionId'>(value, 'Recognition ID')
export const asEventId = (value: string) => asId<'EventId'>(value, 'Event ID')
