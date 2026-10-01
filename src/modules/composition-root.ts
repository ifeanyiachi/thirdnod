import { db } from '@/lib/db'
import { createRecognitionApplication } from './recognition/application/recognition-application'
import { createDrizzleRecognitionRepository } from './recognition/infrastructure/drizzle-recognition-repository'
import { createPlatformAdapters, nextEventId, type PlatformAdapterOverrides } from './platform/infrastructure/adapters'
import {
  createBetterAuthAuthContext,
  type HeaderSource,
} from './identity/infrastructure/better-auth-auth-context'
import { createWorkspaceAccess } from './workspaces/application/workspace-access'
import { createWorkspaceDirectory } from './workspaces/application/workspace-directory'
import {
  createDrizzleMembershipRepository,
  createDrizzleWorkspaceDirectoryRepository,
} from './workspaces/infrastructure/drizzle-workspace-repository'
import { rolePermissionPolicy } from './workspaces/infrastructure/permission-policy'
import { createNotificationApplication } from './notifications/application/notification-application'
import { createDrizzleNotificationRepository } from './notifications/infrastructure/drizzle-notification-repository'
import { createInAppChannel } from './notifications/infrastructure/in-app-channel'
import { createAnalyticsApplication } from './analytics/application/analytics-application'
import { createCommerceApplication } from './commerce/application/commerce-application'
import { createDrizzleCommerceRepository } from './commerce/infrastructure/drizzle-commerce-repository'
import {
  createDrizzleAnalyticsSourcePort,
  createDrizzleAnalyticsWritePort,
} from './analytics/infrastructure/drizzle-analytics-ports'
import type { AuthContextPort } from './shared/ports'
import type { RecognitionApplication } from './recognition/application/contracts'
import type { NotificationApplication } from './notifications/application/contracts'
import type { AnalyticsApplication } from './analytics/application/contracts'
import type { CommerceApplication } from './commerce/application/contracts'
import type {
  WorkspaceAccessApplication,
  WorkspaceDirectory,
} from './workspaces/application/contracts'

export type ApplicationComposition = {
  recognition: RecognitionApplication
  platform: ReturnType<typeof createPlatformAdapters>
  identity: {
    createAuthContext: (getHeaders: HeaderSource) => AuthContextPort
  }
  workspaces: {
    access: WorkspaceAccessApplication
    directory: WorkspaceDirectory
  }
  notifications: NotificationApplication
  analytics: AnalyticsApplication
  commerce: CommerceApplication
}

export function createApplicationComposition(
  overrides: PlatformAdapterOverrides = {},
): ApplicationComposition {
  const platform = createPlatformAdapters(overrides)
  const repository = createDrizzleRecognitionRepository(db)

  return {
    platform,
    recognition: createRecognitionApplication({
      repository,
      now: () => platform.clock.now(),
      nextEventId,
      events: platform.events,
    }),
    identity: {
      createAuthContext: (getHeaders) => createBetterAuthAuthContext(getHeaders),
    },
    workspaces: {
      access: createWorkspaceAccess({
        repository: createDrizzleMembershipRepository(db),
        policy: rolePermissionPolicy,
      }),
      directory: createWorkspaceDirectory({
        repository: createDrizzleWorkspaceDirectoryRepository(db),
      }),
    },
    notifications: createNotificationApplication({
      repository: createDrizzleNotificationRepository(db),
      channels: [createInAppChannel(db)],
      events: platform.events,
      now: () => platform.clock.now(),
      nextEventId,
    }),
    analytics: createAnalyticsApplication({
      source: createDrizzleAnalyticsSourcePort(db),
      write: createDrizzleAnalyticsWritePort(),
    }),
    commerce: createCommerceApplication({
      repository: createDrizzleCommerceRepository(db),
    }),
  }
}

let composition: ApplicationComposition | undefined

export function getApplicationComposition() {
  composition ??= createApplicationComposition()
  return composition
}
