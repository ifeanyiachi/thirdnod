import { db } from './db'
import { auditLogs } from './db/schema'

type AuditDatabase = Pick<typeof db, 'insert'>

export async function writeAuditLog(
  input: {
    actorUserId?: string | null
    workspaceId?: string | null
    action: string
    resourceType: string
    resourceId?: string | null
    requestId?: string | null
    metadata?: Record<string, unknown>
  },
  database: AuditDatabase = db,
) {
  const [row] = await database
    .insert(auditLogs)
    .values({
      actorUserId: input.actorUserId ?? null,
      workspaceId: input.workspaceId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      requestId: input.requestId ?? null,
      metadata: input.metadata ?? {},
    })
    .returning({ id: auditLogs.id })

  return row?.id ?? null
}
