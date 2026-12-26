import { z } from 'zod';
import { baseEventDtoSchema } from '@pillage-first/types/dtos/event';
import {
  tileTroopMovementDtoSchema,
  troopMovementCategorySchema,
  troopMovementStatsItemDtoSchema,
} from '@pillage-first/types/dtos/troop-movement';
import { jsonCoordinatesSchema } from '@pillage-first/types/models/coordinates';
import {
  scoutingTargetSchema,
  troopMovementTypeSchema,
} from '@pillage-first/types/models/game-event';
import { playerSchema } from '@pillage-first/types/models/player';
import { resourceBundleSchema } from '@pillage-first/types/models/resource';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { troopAmountsSchema } from '@pillage-first/types/models/troop';
import {
  positiveVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';

export const getTileTroopMovementsRowSchema = z.strictObject({
  ...tileTroopMovementDtoSchema.shape,
  originCoordinates: jsonCoordinatesSchema,
  targetCoordinates: jsonCoordinatesSchema,
});

export const troopMovementValidationBodySchema = z
  .discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('troopMovementScouting'),
      scoutingTarget: scoutingTargetSchema,
      originTileId: tileIdSchema,
      targetTileId: tileIdSchema,
      troops: troopAmountsSchema,
    }),
    z.strictObject({
      type: troopMovementTypeSchema.exclude(['troopMovementScouting']),
      originTileId: tileIdSchema,
      targetTileId: tileIdSchema,
      troops: troopAmountsSchema,
    }),
  ])
  .refine(
    ({ type, troops }) =>
      type === 'troopMovementReturn' || Object.keys(troops).length > 0,
    { message: 'At least 1 troop must be selected', path: ['troops'] },
  );

const troopMovementMetaSchema = z.object({
  troops: troopAmountsSchema,
  originalMovementType: z.string().optional(),
  loot: resourceBundleSchema.optional(),
});

export const getVillageTroopMovementsRowSchema = z.strictObject({
  id: z.int().positive(),
  type: troopMovementTypeSchema,
  category: troopMovementCategorySchema,
  starts_at: baseEventDtoSchema.shape.startsAt,
  duration: baseEventDtoSchema.shape.duration,
  resolves_at: baseEventDtoSchema.shape.resolvesAt,
  meta: z
    .string()
    .transform((value): unknown => JSON.parse(value))
    .pipe(troopMovementMetaSchema),
  originating_village_id: positiveVillageIdSchema.nullable(),
  originating_village_name: villageSchema.shape.name.nullable(),
  originating_tile_id: tileIdSchema,
  player_id: z.int().positive(),
  player_name: playerSchema.shape.name,
  player_tribe: tribeSchema,
  target_village_id: positiveVillageIdSchema.nullable(),
  target_village_name: villageSchema.shape.name.nullable(),
  target_tile_id: tileIdSchema,
});

export const getVillageTroopMovementStatsRowSchema = z.strictObject({
  movement_type: troopMovementStatsItemDtoSchema.shape.type,
  count: troopMovementStatsItemDtoSchema.shape.count,
  earliest_resolves_at:
    troopMovementStatsItemDtoSchema.shape.earliestResolvesAt,
});
