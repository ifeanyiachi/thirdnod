import type { Clock } from './clock'
import type { EventEnvelope } from './events'
import type { MemberId, UserId, WorkspaceId } from './ids'

export type EffectiveRole = 'owner' | 'workspace_admin' | 'manager' | 'member'

export type AuthContext = {
  userId: UserId
  sessionId: string | null
  workspaceId: WorkspaceId | null
  memberId: MemberId | null
  effectiveRole: EffectiveRole | null
}

export interface AuthContextPort {
  getCurrentContext(): Promise<AuthContext | null>
}

export type PermissionName = string

export type WorkspaceAccessGrant = {
  memberId: MemberId
  userId: UserId
  workspaceId: WorkspaceId
  role: EffectiveRole
}

export interface WorkspaceAccessPort {
  requireMember(input: {
    userId: UserId
    workspaceId: WorkspaceId
  }): Promise<WorkspaceAccessGrant>
  requirePermission(input: {
    userId: UserId
    workspaceId: WorkspaceId
    permission: PermissionName
  }): Promise<WorkspaceAccessGrant>
}

export interface IdGenerator {
  next(): string
}

export interface EmailPort {
  send(input: {
    to: string
    subject: string
    html: string
    text?: string
  }): Promise<{ ok: boolean; error?: string }>
}

export interface StoragePort {
  put(input: {
    key: string
    data: Uint8Array
    contentType: string
  }): Promise<{ url: string }>
}

export type PaymentStatus = 'pending' | 'succeeded' | 'failed'

export interface PaymentProviderPort {
  initialize(input: {
    reference: string
    amountMinor: number
    currency: string
    email: string
    metadata?: Record<string, string>
  }): Promise<{ providerReference: string; authorizationUrl: string }>
  verifySignature(input: { rawBody: string; signature: string | null }): boolean
  parseWebhook(input: { rawBody: string }): {
    providerReference: string
    status: PaymentStatus
    metadata: Record<string, string>
  }
}

export interface AuditPort {
  record(input: {
    actorUserId?: UserId | null
    workspaceId?: WorkspaceId | null
    action: string
    resourceType: string
    resourceId?: string | null
    requestId?: string | null
    metadata?: Record<string, unknown>
  }): Promise<void>
}

export interface EventPublisher {
  publish<TPayload>(event: EventEnvelope<TPayload>): Promise<void>
}

export type SharedPorts = {
  clock: Clock
  ids: IdGenerator
  auth: AuthContextPort
  email: EmailPort
  storage: StoragePort
  payments: PaymentProviderPort
  audit: AuditPort
  events: EventPublisher
}
