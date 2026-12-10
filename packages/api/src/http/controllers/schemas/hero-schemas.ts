import { z } from 'zod';
import { baseHeroAuctionListingDtoSchema } from '@pillage-first/types/dtos/hero';
import { heroResourceToProduceSchema } from '@pillage-first/types/models/hero';
import { heroLoadoutSlotSchema } from '@pillage-first/types/models/hero-loadout';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';

export const getHeroSchema = z.strictObject({
  id: z.number(),
  health: z.number(),
  next_health_regeneration_at: z.number().nullable(),
  world_speed: z.number(),
  experience: z.number(),
  attack_power: z.number(),
  resource_production: z.number(),
  attack_bonus: z.number(),
  defence_bonus: z.number(),
  base_attack_power: z.number(),
  health_regeneration: z.number(),
  damage_reduction: z.number(),
  experience_modifier: z.number(),
  speed: z.number(),
  village_id: villageSchema.shape.id,
  natarian_attack_bonus: z.number(),
  resource_to_produce: heroResourceToProduceSchema,
  home_tile_id: villageSchema.shape.tileId,
  stationed_tile_id: tileIdSchema.nullable(),
  movement_type: z.enum(['adventure', 'travel']).nullable(),
  movement_ends_at: z.number().nullable(),
});

export const getHeroLoadoutSchema = z.strictObject({
  item_id: z.number(),
  slot: heroLoadoutSlotSchema,
  amount: z.number().min(1),
});

export const getHeroInventorySchema = z.strictObject({
  item_id: z.number(),
  amount: z.number().int().positive(),
});

const baseHeroAuctionListingRowSchema = z.strictObject({
  ...baseHeroAuctionListingDtoSchema.omit({ itemId: true }).shape,
  item_id: baseHeroAuctionListingDtoSchema.shape.itemId,
});

export const getHeroAuctionBuyListingSchema = z.strictObject({
  ...baseHeroAuctionListingRowSchema.shape,
  expires_at: z.number(),
});

export const getHeroAuctionSellListingSchema = z.strictObject({
  ...baseHeroAuctionListingRowSchema.shape,
  sells_at: z.number(),
});

export const getHeroAuctionHistoryEntrySchema = z.strictObject({
  ...baseHeroAuctionListingRowSchema.shape,
  type: z.enum(['buy', 'sell']),
  completed_at: z.number(),
});
