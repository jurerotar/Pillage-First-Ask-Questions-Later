import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { resourceSchema } from '@pillage-first/types/models/resource';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import {
  oasisBonusSchema,
  oasisBonusTypeSchema,
  tileIdSchema,
} from '@pillage-first/types/models/tile';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

const oasisBonusSlotSchema = z.array(oasisBonusSchema).max(2);

export const oasisBonusSearchSchema = z.strictObject({
  x: numberSchema,
  y: numberSchema,
  resourceFieldComposition: resourceFieldCompositionSchema.or(
    z.literal('any-cropper'),
  ),
  bonuses: z.strictObject({
    firstOasis: oasisBonusSlotSchema,
    secondOasis: oasisBonusSlotSchema,
    thirdOasis: oasisBonusSlotSchema,
  }),
  showOccupiedTiles: z.boolean(),
  onlyUseUnoccupiedOases: z.boolean(),
});

export const getTilesWithBonusesRowSchema = z.strictObject({
  tile_id: tileIdSchema,
  coordinates_x: coordinatesSchema.shape.x,
  coordinates_y: coordinatesSchema.shape.y,
  resource_field_composition: resourceFieldCompositionSchema,
  owner_village_id: nullableVillageIdSchema,
  owner_village_name: villageSchema.shape.name.nullable(),
  owner_village_slug: villageSchema.shape.slug.nullable(),
  owner_village_x: villageSchema.shape.coordinates.shape.x.nullable(),
  owner_village_y: villageSchema.shape.coordinates.shape.y.nullable(),
  distance_squared: numberSchema.nonnegative(),
});

export const nearbyOasisRowSchema = z.strictObject({
  oasis_tile_id: tileIdSchema,
  oasis_x: coordinatesSchema.shape.x,
  oasis_y: coordinatesSchema.shape.y,
  resource: resourceSchema,
  bonus_type: oasisBonusTypeSchema,
  is_occupied: numberSchema,
});
