import { z } from 'zod';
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

export const oasisBonusSchema = z.strictObject({
  bonus: z.union([z.literal(25), z.literal(50)]),
  resource: resourceSchema,
});

export const oasisBonusSlotSchema = z.array(oasisBonusSchema).max(2);

export const getTilesWithBonusesRowSchema = z.strictObject({
  tile_id: tileIdSchema,
  coordinates_x: z.number(),
  coordinates_y: z.number(),
  resource_field_composition: resourceFieldCompositionSchema,
  owner_village_id: nullableVillageIdSchema,
  owner_village_name: villageSchema.shape.name.nullable(),
  owner_village_slug: villageSchema.shape.slug.nullable(),
  owner_village_x: villageSchema.shape.coordinates.shape.x.nullable(),
  owner_village_y: villageSchema.shape.coordinates.shape.y.nullable(),
  distance_squared: z.number(),
});

export const nearbyOasisRowSchema = z.strictObject({
  oasis_tile_id: tileIdSchema,
  oasis_x: z.number(),
  oasis_y: z.number(),
  resource: resourceSchema,
  bonus_type: oasisBonusTypeSchema,
  is_occupied: z.number(),
});
