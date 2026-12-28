import { z } from 'zod';
import { villageSchema } from '@pillage-first/types/models/village';
import { playerSchema } from '../models/player';
import { occupiedTileTypeSchema, tileTypeSchema } from '../models/tile';
import { playableTribeSchema } from '../models/tribe';
import { oasisDtoSchema } from './oasis';
import { troopDtoSchema } from './troop';

export const currentPlayerSchema = playerSchema.extend({
  tribe: playableTribeSchema,
});

export const playerVillageDtoSchema = villageSchema.pick({
  id: true,
  tileId: true,
  coordinates: true,
  name: true,
  slug: true,
  resourceFieldComposition: true,
});

export const playerVillageListingDtoSchema = z.strictObject({
  ...playerVillageDtoSchema.shape,
  population: z.number(),
});

export const playerVillageWithPopulationDtoSchema =
  playerVillageListingDtoSchema.extend({
    occupiedOasis: z.array(oasisDtoSchema),
  });

export const villageTroopDtoSchema = troopDtoSchema.extend({
  canRelocate: z.boolean(),
  sourceTileType: tileTypeSchema.nullable(),
});

export const villageUnitCountDtoSchema = z.strictObject({
  atHome: z.number(),
  inTransit: z.number(),
  stationedAway: z.number(),
});

export const woundedTroopDtoSchema = troopDtoSchema
  .pick({ unitId: true, amount: true })
  .extend({
    updatedAt: z.number(),
  });

export const sentReinforcementDtoSchema = z.strictObject({
  canRelocate: z.boolean(),
  targetType: occupiedTileTypeSchema,
  village: playerVillageDtoSchema,
  troops: z.array(villageTroopDtoSchema),
});
