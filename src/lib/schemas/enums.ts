import { z } from 'zod/v4'
import {
  workspaceRoleEnum,
  teamMemberRoleEnum,
  productStatusEnum,
  assetTypeEnum,
  storeFulfillmentModeEnum,
  storeRedemptionStatusEnum,
  pointsBalanceTypeEnum,
  recognitionModeEnum,
  voteCostModeEnum,
  physicalDeliveryTypeEnum,
  pointsRequirementEnum,
  challengeTypeEnum,
  challengeStatusEnum,
  challengeTrackingModeEnum,
  challengeParticipantStatusEnum,
} from '@/lib/db/schema/enums'

// ── Workspace ────────────────────────────────────────────────────────────────

export const workspaceRoleSchema = z.enum(workspaceRoleEnum.enumValues)
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>

export const teamMemberRoleSchema = z.enum(teamMemberRoleEnum.enumValues)
export type TeamMemberRole = z.infer<typeof teamMemberRoleSchema>

// ── Products ─────────────────────────────────────────────────────────────────

export const productStatusSchema = z.enum(productStatusEnum.enumValues)
export type ProductStatus = z.infer<typeof productStatusSchema>

// ── Assets ───────────────────────────────────────────────────────────────────

export const assetTypeSchema = z.enum(assetTypeEnum.enumValues)
export type AssetType = z.infer<typeof assetTypeSchema>

// ── Store ────────────────────────────────────────────────────────────────────

export const storeFulfillmentModeSchema = z.enum(storeFulfillmentModeEnum.enumValues)
export type StoreFulfillmentMode = z.infer<typeof storeFulfillmentModeSchema>

export const storeRedemptionStatusSchema = z.enum(storeRedemptionStatusEnum.enumValues)
export type StoreRedemptionStatus = z.infer<typeof storeRedemptionStatusSchema>

// ── Points ───────────────────────────────────────────────────────────────────

export const pointsBalanceTypeSchema = z.enum(pointsBalanceTypeEnum.enumValues)
export type PointsBalanceType = z.infer<typeof pointsBalanceTypeSchema>

export const recognitionModeSchema = z.enum(recognitionModeEnum.enumValues)
export type RecognitionMode = z.infer<typeof recognitionModeSchema>

export const voteCostModeSchema = z.enum(voteCostModeEnum.enumValues)
export type VoteCostMode = z.infer<typeof voteCostModeSchema>

export const pointsRequirementSchema = z.enum(pointsRequirementEnum.enumValues)
export type PointsRequirement = z.infer<typeof pointsRequirementSchema>

// ── Nods ────────────────────────────────────────────────────────────────────

export const physicalDeliveryTypeSchema = z.enum(physicalDeliveryTypeEnum.enumValues)
export type PhysicalDeliveryType = z.infer<typeof physicalDeliveryTypeSchema>

// ── Challenges ─────────────────────────────────────────────────────────────

export const challengeTypeSchema = z.enum(challengeTypeEnum.enumValues)
export type ChallengeType = z.infer<typeof challengeTypeSchema>

export const challengeStatusSchema = z.enum(challengeStatusEnum.enumValues)
export type ChallengeStatus = z.infer<typeof challengeStatusSchema>

export const challengeTrackingModeSchema = z.enum(challengeTrackingModeEnum.enumValues)
export type ChallengeTrackingMode = z.infer<typeof challengeTrackingModeSchema>

export const challengeParticipantStatusSchema = z.enum(challengeParticipantStatusEnum.enumValues)
export type ChallengeParticipantStatus = z.infer<typeof challengeParticipantStatusSchema>
