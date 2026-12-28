import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { heroLoadoutSchema } from '../models/hero-loadout';

export const heroProductionUpdateDtoSchema = z.strictObject({
  tileId: villageSchema.shape.tileId,
  villageSlug: villageSchema.shape.slug,
});

export const heroLoadoutEntryDtoSchema = heroLoadoutSchema.extend({
  amount: z.number(),
});

export const heroInventoryEntryDtoSchema = z.strictObject({
  id: z.number(),
  amount: z.number(),
});

export const baseHeroAuctionListingDtoSchema = z.strictObject({
  id: z.number(),
  itemId: z.number(),
  amount: z.number().int().positive(),
  price: z.number().int().positive(),
});

export const heroAuctionBuyListingDtoSchema = z.strictObject({
  ...baseHeroAuctionListingDtoSchema.shape,
  expiresAt: z.number(),
});

export const heroAuctionSellListingDtoSchema = z.strictObject({
  ...baseHeroAuctionListingDtoSchema.shape,
  sellsAt: z.number(),
});

export const heroAuctionHistoryEntryDtoSchema = z.strictObject({
  ...baseHeroAuctionListingDtoSchema.shape,
  type: z.enum(['buy', 'sell']),
  completedAt: z.number(),
});
