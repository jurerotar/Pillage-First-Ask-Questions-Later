import { z } from 'zod';
import {
  baseHeroAuctionListingDtoSchema,
  heroAuctionBuyListingDtoSchema,
  heroAuctionHistoryEntryDtoSchema,
  heroAuctionSellListingDtoSchema,
  heroInventoryEntryDtoSchema,
  heroProductionUpdateDtoSchema,
} from '@pillage-first/types/dtos/hero';
import {
  heroResourceToProduceSchema,
  heroSchema,
} from '@pillage-first/types/models/hero';
import { heroLoadoutSchema } from '@pillage-first/types/models/hero-loadout';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import {
  coercedBooleanSchema,
  numberSchema,
} from '../../../utils/zod/primitive-schemas';

export const getHeroSchema = z.strictObject({
  id: heroSchema.shape.id,
  health: heroSchema.shape.stats.shape.health,
  next_health_regeneration_at: heroSchema.shape.nextHealthRegenerationAt,
  world_speed: numberSchema,
  experience: heroSchema.shape.stats.shape.experience,
  attack_power: heroSchema.shape.selectableAttributes.shape.attackPower,
  resource_production:
    heroSchema.shape.selectableAttributes.shape.resourceProduction,
  attack_bonus: heroSchema.shape.selectableAttributes.shape.attackBonus,
  defence_bonus: heroSchema.shape.selectableAttributes.shape.defenceBonus,
  base_attack_power: heroSchema.shape.stats.shape.attackPower,
  health_regeneration: heroSchema.shape.stats.shape.healthRegeneration,
  damage_reduction: heroSchema.shape.stats.shape.damageReduction,
  experience_modifier: heroSchema.shape.stats.shape.experienceModifier,
  speed: heroSchema.shape.stats.shape.speed,
  village_id: villageSchema.shape.id,
  natarian_attack_bonus: heroSchema.shape.stats.shape.natarianAttackBonus,
  resource_to_produce: heroResourceToProduceSchema,
  home_tile_id: villageSchema.shape.tileId,
  stationed_tile_id: tileIdSchema.nullable(),
  movement_type: z.enum(['adventure', 'travel']).nullable(),
  movement_ends_at: numberSchema.nullable(),
});

export const getHeroLoadoutSchema = z.strictObject({
  item_id: heroLoadoutSchema.shape.itemId,
  slot: heroLoadoutSchema.shape.slot,
  amount: heroLoadoutSchema.shape.amount,
});

export const getHeroInventorySchema = z.strictObject({
  item_id: heroInventoryEntryDtoSchema.shape.id,
  amount: numberSchema.int().positive(),
});

const baseHeroAuctionListingRowSchema = z.strictObject({
  ...baseHeroAuctionListingDtoSchema.omit({ itemId: true }).shape,
  item_id: baseHeroAuctionListingDtoSchema.shape.itemId,
});

export const heroAuctionPurchaseSchema = baseHeroAuctionListingRowSchema.omit({
  id: true,
});

export const getHeroAuctionBuyListingSchema = z.strictObject({
  ...baseHeroAuctionListingRowSchema.shape,
  expires_at: heroAuctionBuyListingDtoSchema.shape.expiresAt,
});

export const getHeroAuctionSellListingSchema = z.strictObject({
  ...baseHeroAuctionListingRowSchema.shape,
  sells_at: heroAuctionSellListingDtoSchema.shape.sellsAt,
});

export const getHeroAuctionHistoryEntrySchema = z.strictObject({
  ...baseHeroAuctionListingRowSchema.shape,
  type: heroAuctionHistoryEntryDtoSchema.shape.type,
  completed_at: heroAuctionHistoryEntryDtoSchema.shape.completedAt,
});

export const heroResourceProductionRowSchema = z.strictObject({
  resource_production:
    heroSchema.shape.selectableAttributes.shape.resourceProduction,
  tribe: tribeSchema,
});

export const heroSelectableAttributesRowSchema = z.strictObject({
  id: heroSchema.shape.id,
  tribe: tribeSchema,
  experience: heroSchema.shape.stats.shape.experience,
  attackPower: heroSchema.shape.selectableAttributes.shape.attackPower,
  resourceProduction:
    heroSchema.shape.selectableAttributes.shape.resourceProduction,
  attackBonus: heroSchema.shape.selectableAttributes.shape.attackBonus,
  defenceBonus: heroSchema.shape.selectableAttributes.shape.defenceBonus,
});

export const equippedHeroItemRowSchema = z.strictObject({
  item_id: heroInventoryEntryDtoSchema.shape.id,
  amount: heroInventoryEntryDtoSchema.shape.amount,
});

export const heroAdventureVillageRowSchema = z.strictObject({
  health: heroSchema.shape.stats.shape.health,
  isHeroStationedInOwnVillage: coercedBooleanSchema,
  tileId: tileIdSchema,
  villageId: villageSchema.shape.id,
});

export const heroVillageRowSchema = z.strictObject({
  ...heroProductionUpdateDtoSchema.shape,
  villageId: villageSchema.shape.id,
});
