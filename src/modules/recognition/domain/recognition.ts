import { AppError } from '../../shared/errors'
import type { RecognitionId, UserId, WorkspaceId } from '../../shared/ids'

export type RecognitionStatus = 'draft' | 'published'
export type RecognitionMode = 'cash' | 'points' | 'hybrid'
export type RecognitionCustomization = {
  backgroundId?: string
  swatchId?: string
  fontId?: string
}

export type RecognitionAggregate = {
  id: RecognitionId
  workspaceId: WorkspaceId
  senderId: UserId
  recipientUserId: UserId
  status: RecognitionStatus
}

export function validatePublishedRecognition(input: {
  senderId: UserId
  recipientUserId: UserId
  message: string
  summary?: string
  points: number
}) {
  if (input.senderId === input.recipientUserId) {
    throw new AppError('VALIDATION', 'Cannot send a recognition to yourself')
  }
  if (!input.message.trim()) {
    throw new AppError('VALIDATION', 'Message is required to send a recognition')
  }
  if (input.message.length > 30000) {
    throw new AppError('VALIDATION', 'Recognition message is too long')
  }
  if (input.summary && input.summary.length > 150) {
    throw new AppError('VALIDATION', 'Recognition summary is too long')
  }
  if (!Number.isInteger(input.points) || input.points < 0 || input.points > 10000) {
    throw new AppError('VALIDATION', 'Recognition points are invalid')
  }
}
