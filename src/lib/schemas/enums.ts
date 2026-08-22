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
  cardOccasionTypeEnum,
  cardStatusEnum,
} from '@/lib/db/schema/enums'

// ── Workspace ────────────────────────────────────────────────────────────────

export const workspaceRoleSchema = z.enum(workspaceRoleEnum.enumValues)
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>

// 'team_lead' was removed as a workspace access level (2026-08-22). Team leadership
// lives on orgTeamMembers.role instead. Assignable roles below exclude 'owner'.
export const assignableRoleSchema = z.enum(['workspace_admin', 'manager', 'member'])
export type AssignableRole = z.infer<typeof assignableRoleSchema>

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

// ── Cards ───────────────────────────────────────────────────────────────────

export const cardOccasionTypeSchema = z.enum(cardOccasionTypeEnum.enumValues)
export type CardOccasionType = z.infer<typeof cardOccasionTypeSchema>

export const cardStatusSchema = z.enum(cardStatusEnum.enumValues)
export type CardStatus = z.infer<typeof cardStatusSchema>

