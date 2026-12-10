import { z } from 'zod';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { villageSchema } from '@pillage-first/types/models/village';
import { playerSchema } from '../models/player';
import { tileTypeSchema } from '../models/tile';
import { playableTribeSchema } from '../models/tribe';
import { unitIdSchema } from '../models/unit';
import { oasisDtoSchema } from './oasis';

export const currentPlayerSchema = playerSchema.extend({
  tribe: playableTribeSchema,
});

export const playerVillageDtoSchema = z.strictObject({
  id: villageSchema.shape.id,
  tileId: villageSchema.shape.tileId,
  coordinates: villageSchema.shape.coordinates,
  name: villageSchema.shape.name,
  slug: villageSchema.shape.slug,
  resourceFieldComposition: villageSchema.shape.resourceFieldComposition,
});

export const playerVillageListingDtoSchema = z.strictObject({
  ...playerVillageDtoSchema.shape,
  population: z.number(),
});

export const playerVillageWithPopulationDtoSchema = z.strictObject({
  ...playerVillageDtoSchema.shape,
  population: z.number(),
  occupiedOasis: z.array(oasisDtoSchema),
});

export const villageTroopDtoSchema = z.strictObject({
  canRelocate: z.boolean(),
  unitId: unitIdSchema,
  amount: z.number(),
  tileId: tileIdSchema,
  sourceTileId: tileIdSchema,
  sourceTileType: tileTypeSchema.nullable(),
});

export const villageUnitCountDtoSchema = z.strictObject({
  atHome: z.number(),
  inTransit: z.number(),
  stationedAway: z.number(),
});

export const woundedTroopDtoSchema = z.strictObject({
  unitId: unitIdSchema,
  amount: z.number(),
  updatedAt: z.number(),
});

export const sentReinforcementDtoSchema = z.strictObject({
  canRelocate: z.boolean(),
  targetType: z.enum(['village', 'oasis']),
  village: playerVillageDtoSchema,
  troops: z.array(villageTroopDtoSchema),
});
