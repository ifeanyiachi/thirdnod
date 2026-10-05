import type { AuthContext, EventPublisher } from '../../shared/ports'
import type { MemberId, RecognitionId, UserId, WorkspaceId } from '../../shared/ids'
import type { RecognitionCustomization, RecognitionMode } from '../domain/recognition'

export type CreatePublishedRecognitionCommand = {
  actor: AuthContext
  workspaceId: WorkspaceId
  recognitionMode: RecognitionMode
  recipientUserId: UserId
  message: string
  summary?: string
  valueIds?: readonly string[]
  points: number
  requestId?: string
}

export type PersistPublishedRecognitionInput = CreatePublishedRecognitionCommand & {
  occurredAt: Date
}

export type CreatedRecognition = {
  id: RecognitionId
  slug: string | null
  recipientUserId: UserId
  recipientMemberId: MemberId
  recipientEmail: string | null
  recipientName: string
  senderName: string
  status: 'published'
  /** Whether a points ledger transfer was committed with this recognition. */
  pointsTransferred: boolean
}

export type PublishedRecognitionDetails = {
  id: RecognitionId
  slug: string | null
  messageBody: string
  summary: string | null
  customization: RecognitionCustomization
  audioUrl: string | null
  audioDurationSecs: number | null
  publishedAt: Date | null
  senderId: UserId | null
  senderImage: string | null
  senderName: string | null
  recipientName: string | null
  backgroundColorHex: string | null
  backgroundFileUrl: string | null
}

export interface RecognitionRepository {
  createPublished(input: PersistPublishedRecognitionInput): Promise<CreatedRecognition>
  getPublishedById(input: {
    workspaceId: WorkspaceId
    recognitionId: RecognitionId
  }): Promise<PublishedRecognitionDetails | null>
}

export type RecognitionApplication = {
  createPublished(command: CreatePublishedRecognitionCommand): Promise<CreatedRecognition>
  getPublished(input: {
    workspaceId: WorkspaceId
    recognitionId: RecognitionId
  }): Promise<PublishedRecognitionDetails>
}

export type RecognitionApplicationDependencies = {
  repository: RecognitionRepository
  now: () => Date
  nextEventId: () => import('../../shared/ids').EventId
  events: EventPublisher
}
