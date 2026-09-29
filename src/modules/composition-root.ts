import { db } from '@/lib/db'
import { createRecognitionApplication } from './recognition/application/recognition-application'
import { createDrizzleRecognitionRepository } from './recognition/infrastructure/drizzle-recognition-repository'
import { createPlatformAdapters, nextEventId, type PlatformAdapterOverrides } from './platform/infrastructure/adapters'
import type { RecognitionApplication } from './recognition/application/contracts'

export type ApplicationComposition = {
  recognition: RecognitionApplication
  platform: ReturnType<typeof createPlatformAdapters>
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
  }
}

let composition: ApplicationComposition | undefined

export function getApplicationComposition() {
  composition ??= createApplicationComposition()
  return composition
}
