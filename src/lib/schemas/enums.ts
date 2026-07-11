import { z } from 'zod/v4'
import {
  workspaceRoleEnum,
  productStatusEnum,
  assetTypeEnum,
  storeFulfillmentModeEnum,
  storeRedemptionStatusEnum,
  pointsBalanceTypeEnum,
  recognitionModeEnum,
  voteCostModeEnum,
  physicalDeliveryTypeEnum,
} from '@/lib/db/schema/enums'

// ── Workspace ────────────────────────────────────────────────────────────────

export const workspaceRoleSchema = z.enum(workspaceRoleEnum.enumValues)
export type WorkspaceRole = z.infer<typeof workspaceRoleSchema>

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

// ── Nods ────────────────────────────────────────────────────────────────────

export const physicalDeliveryTypeSchema = z.enum(physicalDeliveryTypeEnum.enumValues)
export type PhysicalDeliveryType = z.infer<typeof physicalDeliveryTypeSchema>
