import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc } from 'drizzle-orm'
import { db } from './db'
import { workspaceValues } from './db/schema'
import {
  requireWorkspaceMember,
  requirePermission,
} from './workspace-auth'

const listValuesInput = z.object({ slug: z.string().min(1), activeOnly: z.boolean().optional() })

export const listValues = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => listValuesInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const conditions = [eq(workspaceValues.workspaceId, workspace.id)]
    if (data.activeOnly !== false) {
      conditions.push(eq(workspaceValues.isActive, true))
    }

    return db
      .select({
        id: workspaceValues.id,
        name: workspaceValues.name,
        description: workspaceValues.description,
        emoji: workspaceValues.emoji,
        color: workspaceValues.color,
        displayOrder: workspaceValues.displayOrder,
        isActive: workspaceValues.isActive,
      })
      .from(workspaceValues)
      .where(and(...conditions))
      .orderBy(asc(workspaceValues.displayOrder), asc(workspaceValues.name))
  })

const createValueSchema = z.object({
  slug: z.string(),
  name: z.string().min(1).max(60),
  description: z.string().max(500).optional(),
  emoji: z.string().max(10).optional(),
  color: z.string().max(7).optional(),
})

export const createValue = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createValueSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'values.manage')

    const [value] = await db
      .insert(workspaceValues)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description ?? null,
        emoji: data.emoji ?? null,
        color: data.color ?? null,
      })
      .returning()

    return value!
  })

const updateValueSchema = z.object({
  slug: z.string(),
  valueId: z.uuid(),
  name: z.string().min(1).max(60).optional(),
  description: z.string().max(500).optional(),
  emoji: z.string().max(10).optional(),
  color: z.string().max(7).optional(),
})

export const updateValue = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateValueSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'values.manage')

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description
    if (data.emoji !== undefined) updates.emoji = data.emoji
    if (data.color !== undefined) updates.color = data.color

    await db
      .update(workspaceValues)
      .set(updates)
      .where(
        and(
          eq(workspaceValues.id, data.valueId),
          eq(workspaceValues.workspaceId, workspace.id),
        ),
      )

    return { updated: true }
  })

const archiveValueSchema = z.object({
  slug: z.string(),
  valueId: z.uuid(),
})

export const archiveValue = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => archiveValueSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'values.manage')

    await db
      .update(workspaceValues)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(workspaceValues.id, data.valueId),
          eq(workspaceValues.workspaceId, workspace.id),
        ),
      )

    return { archived: true }
  })

const reorderValuesSchema = z.object({
  slug: z.string(),
  valueIds: z.array(z.uuid()),
})

export const reorderValues = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => reorderValuesSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'values.manage')

    await Promise.all(
      data.valueIds.map((id, i) =>
        db
          .update(workspaceValues)
          .set({ displayOrder: i, updatedAt: new Date() })
          .where(
            and(
              eq(workspaceValues.id, id),
              eq(workspaceValues.workspaceId, workspace.id),
            ),
          ),
      ),
    )

    return { reordered: true }
  })
