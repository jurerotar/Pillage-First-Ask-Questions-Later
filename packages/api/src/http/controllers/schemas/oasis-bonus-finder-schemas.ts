import { z } from 'zod';
import { coordinatesSchema } from '@pillage-first/types/models/coordinates';
import { resourceSchema } from '@pillage-first/types/models/resource';
import { resourceFieldCompositionSchema } from '@pillage-first/types/models/resource-field-composition';
import {
  oasisBonusTypeSchema,
  tileIdSchema,
} from '@pillage-first/types/models/tile';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import { numberSchema } from '../../../utils/zod/primitive-schemas';

export const oasisBonusSchema = z.strictObject({
  bonus: z.union([z.literal(25), z.literal(50)]),
  resource: resourceSchema,
});

export const oasisBonusSlotSchema = z.array(oasisBonusSchema).max(2);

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
