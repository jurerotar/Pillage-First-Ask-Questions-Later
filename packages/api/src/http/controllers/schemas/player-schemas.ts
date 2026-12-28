import { z } from 'zod';
import {
  playerVillageWithPopulationDtoSchema,
  villageUnitCountDtoSchema,
  woundedTroopDtoSchema,
} from '@pillage-first/types/dtos/player';
import {
  occupiedTileTypeSchema,
  tileIdSchema,
  tileTypeSchema,
} from '@pillage-first/types/models/tile';
import { nonEmptyTroopAmountsSchema } from '@pillage-first/types/models/troop';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import {
  coercedBooleanSchema,
  numberSchema,
  sqliteBooleanSchema,
} from '../../../utils/zod/primitive-schemas';
import { getTileTroopsSchema } from './map-schemas';
import { getVillageBySlugSchema } from './village-schemas';

export const getVillagesByPlayerSchema = getVillageBySlugSchema
  .pick({
    id: true,
    tile_id: true,
    coordinates_x: true,
    coordinates_y: true,
    name: true,
    resource_field_composition: true,
  })
  .extend({
    slug: villageSchema.shape.slug.nullable(),
    population: numberSchema,
  });

export const getPlayerVillagesWithPopulationSchema =
  getVillagesByPlayerSchema.extend({
    occupied_oasis_json: z
      .string()
      .transform((value): unknown => JSON.parse(value))
      .pipe(playerVillageWithPopulationDtoSchema.shape.occupiedOasis),
  });

export const getStationedTroopsByTileSchema = getTileTroopsSchema.extend({
  can_relocate: sqliteBooleanSchema,
  amount: getTileTroopsSchema.shape.amount.min(1),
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

export const getSentReinforcementsByTileSchema =
  getStationedTroopsByTileSchema.extend({
    ...getVillagesByPlayerSchema.omit({ id: true, population: true }).shape,
    village_id: getVillagesByPlayerSchema.shape.id,
    target_type: occupiedTileTypeSchema,
  });

export const reinforcementVillageRowSchema = z.strictObject({
  sameOwner: coercedBooleanSchema,
  currentVillageId: villageSchema.shape.id,
  otherTileType: tileTypeSchema.nullable(),
  otherVillageId: nullableVillageIdSchema,
});

export const availableTroopAmountSchema = numberSchema.nullable();

const coercedTileIdSchema = z.coerce.number().pipe(tileIdSchema);
export const returnSentReinforcementsSchema = z.strictObject({
  stationedTileId: coercedTileIdSchema,
  troops: nonEmptyTroopAmountsSchema,
});

export const relocateReinforcementsSchema = z.strictObject({
  sourceTileId: coercedTileIdSchema,
  troops: nonEmptyTroopAmountsSchema,
});

export const returnReinforcementsSchema = relocateReinforcementsSchema;
export const relocateSentReinforcementsSchema = returnSentReinforcementsSchema;
