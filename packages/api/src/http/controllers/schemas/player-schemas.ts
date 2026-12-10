import { z } from 'zod';
import {
  playerVillageWithPopulationDtoSchema,
  villageUnitCountDtoSchema,
  woundedTroopDtoSchema,
} from '@pillage-first/types/dtos/player';
import { tileIdSchema, tileTypeSchema } from '@pillage-first/types/models/tile';
import { troopSchema } from '@pillage-first/types/models/troop';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const getVillagesByPlayerSchema = z.strictObject({
  id: villageSchema.shape.id,
  tile_id: villageSchema.shape.tileId,
  coordinates_x: villageSchema.shape.coordinates.shape.x,
  coordinates_y: villageSchema.shape.coordinates.shape.y,
  name: villageSchema.shape.name,
  slug: villageSchema.shape.slug.nullable(),
  population: numberSchema,
  resource_field_composition: villageSchema.shape.resourceFieldComposition,
});

export const getPlayerVillagesWithPopulationSchema = z.strictObject({
  id: villageSchema.shape.id,
  tile_id: villageSchema.shape.tileId,
  coordinates_x: villageSchema.shape.coordinates.shape.x,
  coordinates_y: villageSchema.shape.coordinates.shape.y,
  name: villageSchema.shape.name,
  slug: villageSchema.shape.slug.nullable(),
  resource_field_composition: villageSchema.shape.resourceFieldComposition,
  population: numberSchema,
  occupied_oasis_json: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(playerVillageWithPopulationDtoSchema.shape.occupiedOasis),
});

export const getStationedTroopsByTileSchema = z.strictObject({
  can_relocate: z.union([z.literal(0), z.literal(1)]),
  unit_id: unitIdSchema,
  amount: numberSchema.min(1),
  tile_id: tileIdSchema,
  source_tile_id: tileIdSchema,
  source_tile_type: tileTypeSchema.nullable(),
});

export const getVillageUnitCountSchema = z.strictObject({
  at_home: villageUnitCountDtoSchema.shape.atHome.min(0),
  in_transit: villageUnitCountDtoSchema.shape.inTransit.min(0),
  stationed_away: villageUnitCountDtoSchema.shape.stationedAway.min(0),
});

export const getWoundedTroopsByVillageSchema = z.strictObject({
  unit_id: unitIdSchema,
  amount: numberSchema.min(1),
  updated_at: woundedTroopDtoSchema.shape.updatedAt,
});

export const getSentReinforcementsByTileSchema = z.strictObject({
  can_relocate: z.union([z.literal(0), z.literal(1)]),
  village_id: villageSchema.shape.id,
  target_type: z.enum(['village', 'oasis']),
  tile_id: villageSchema.shape.tileId,
  coordinates_x: villageSchema.shape.coordinates.shape.x,
  coordinates_y: villageSchema.shape.coordinates.shape.y,
  name: villageSchema.shape.name,
  slug: villageSchema.shape.slug.nullable(),
  resource_field_composition: villageSchema.shape.resourceFieldComposition,
  unit_id: unitIdSchema,
  amount: numberSchema.min(1),
  source_tile_id: tileIdSchema,
  source_tile_type: tileTypeSchema.nullable(),
});

export const sourceVillageRowSchema = z.strictObject({
  sourcePlayerId: villageSchema.shape.playerId.nullable(),
  currentPlayerId: villageSchema.shape.playerId,
  sourceVillageId: nullableVillageIdSchema,
  sourceTileType: tileTypeSchema.nullable(),
  currentVillageId: villageSchema.shape.id,
  currentTileId: villageSchema.shape.tileId,
});

export const stationedVillageRowSchema = z.strictObject({
  stationedPlayerId: villageSchema.shape.playerId.nullable(),
  currentPlayerId: villageSchema.shape.playerId,
  currentVillageId: villageSchema.shape.id,
  currentTileId: villageSchema.shape.tileId,
  stationedTileType: tileTypeSchema.nullable(),
  stationedVillageId: nullableVillageIdSchema,
});

export const troopAmountSchema = numberSchema.nullable();

const reinforcementTileIdSchema = z.coerce.number().pipe(tileIdSchema);

const reinforcementTroopsSchema = z
  .array(troopSchema.pick({ unitId: true, amount: true }))
  .min(1);

export const returnSentReinforcementsSchema = z.strictObject({
  stationedTileId: reinforcementTileIdSchema,
  troops: reinforcementTroopsSchema,
});

export const relocateReinforcementsSchema = z.strictObject({
  sourceTileId: reinforcementTileIdSchema,
  troops: reinforcementTroopsSchema,
});

export const returnReinforcementsSchema = z.strictObject({
  sourceTileId: reinforcementTileIdSchema,
  troops: reinforcementTroopsSchema,
});

export const relocateSentReinforcementsSchema = z.strictObject({
  stationedTileId: reinforcementTileIdSchema,
  troops: reinforcementTroopsSchema,
});
