import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { playerSchema } from '@pillage-first/types/models/player';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import { resourceSchema } from './resource';

export const tileIdSchema = z.int().positive();

const tileVillageSchema = z.strictObject({
  id: z.number(),
  name: z.string(),
  // TODO: NPC villages don't have a village slug. Should this be changed?
  slug: z.string().nullable(),
  population: z.number(),
});

export const occupiedTileTypeSchema = z.enum(['village', 'oasis']);

export const tileTypeSchema = z.enum(['free', 'oasis']);

// 1 = 25%, 2 = 25% + 25%, 3 = 50%, null = no oasis bonus.
export const oasisBonusTypeSchema = z
  .union([z.literal(1), z.literal(2), z.literal(3)])
  .nullable();

export const oasisBonusSchema = z.strictObject({
  bonus: z.union([z.literal(25), z.literal(50)]),
  resource: resourceSchema,
});

export type OasisResourceBonus = z.infer<typeof oasisBonusSchema>;

export const baseTileSchema = z.strictObject({
  id: tileIdSchema,
  coordinates: coordinatesSchema,
  type: tileTypeSchema,
  owner: playerSchema.nullable(),
  ownerVillage: tileVillageSchema.nullable(),
});

export const baseOccupiableTileSchema = z.strictObject({
  ...baseTileSchema.shape,
  type: z.literal('free'),
  attributes: z.strictObject({
    resourceFieldComposition: resourceFieldCompositionSchema,
  }),
});

const occupiedOccupiableTileSchema = z.strictObject({
  ...baseOccupiableTileSchema.shape,
  owner: playerSchema,
  ownerVillage: tileVillageSchema,
});

const unoccupiedOccupiableTileSchema = z.strictObject({
  ...baseOccupiableTileSchema.shape,
  owner: z.literal(null),
  ownerVillage: z.literal(null),
});

export const baseOasisTileSchema = z.strictObject({
  ...baseTileSchema.shape,
  type: z.literal('oasis'),
  attributes: z.strictObject({
    oasisGraphics: z.number(),
    bonusType: oasisBonusTypeSchema,
  }),
});

const occupiedOasisTileSchema = z.strictObject({
  ...baseOasisTileSchema.shape,
  owner: playerSchema,
  ownerVillage: tileVillageSchema,
});

const unoccupiedOasisTileSchema = z.strictObject({
  ...baseOasisTileSchema.shape,
  owner: z.literal(null),
  ownerVillage: z.literal(null),
});

export const tileSchema = z.discriminatedUnion('type', [
  baseOccupiableTileSchema,
  baseOasisTileSchema,
]);

export const occupiableTileSchema = z.union([
  occupiedOccupiableTileSchema,
  unoccupiedOccupiableTileSchema,
]);

export const oasisTileSchema = z.union([
  occupiedOasisTileSchema,
  unoccupiedOasisTileSchema,
]);

export type OccupiedOccupiableTile = z.infer<
  typeof occupiedOccupiableTileSchema
>;
export type OccupiableTile = z.infer<typeof occupiableTileSchema>;

export type OccupiedOasisTile = z.infer<typeof occupiedOasisTileSchema>;
export type UnoccupiedOasisTile = z.infer<typeof unoccupiedOasisTileSchema>;
export type OasisTile = z.infer<typeof oasisTileSchema>;
export type OasisBonusType = z.infer<typeof oasisBonusTypeSchema>;

export type Tile = z.infer<typeof tileSchema>;
