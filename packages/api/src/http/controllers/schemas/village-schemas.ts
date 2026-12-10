import { z } from 'zod';
import { buildingIdSchema } from '@pillage-first/types/models/building';
import { resourceSchema } from '@pillage-first/types/models/resource';
import {
  oasisBonusTypeSchema,
  tileIdSchema,
} from '@pillage-first/types/models/tile';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';

export const buildingFieldRowSchema = z.strictObject({
  field_id: z.number(),
  building_id: buildingIdSchema,
  level: z.number(),
});

// Note: response schemas have moved to @pillage-first/types/dtos. This file should
// define only raw DB/result-set validation for controllers.

export const getVillageBySlugSchema = z.strictObject({
  id: villageSchema.shape.id,
  tile_id: villageSchema.shape.tileId,
  player_id: villageSchema.shape.playerId,
  coordinates_x: villageSchema.shape.coordinates.shape.x,
  coordinates_y: villageSchema.shape.coordinates.shape.y,
  name: villageSchema.shape.name,
  slug: villageSchema.shape.slug,
  resource_field_composition: villageSchema.shape.resourceFieldComposition,
  last_updated_at: villageSchema.shape.lastUpdatedAt,
  ...villageSchema.shape.resources.shape,
  // JSON string aggregated in SQL, mapping is handled in controller mapper
  building_fields: z.string(),
});

export const getOccupiableOasisInRangeRowSchema = z.strictObject({
  tile_id: tileIdSchema,
  tile_coordinates_x: z.number(),
  tile_coordinates_y: z.number(),
  resource: resourceSchema,
  bonus_type: oasisBonusTypeSchema,
  occupying_village_id: nullableVillageIdSchema,
  occupying_village_coordinates_x:
    villageSchema.shape.coordinates.shape.x.nullable(),
  occupying_village_coordinates_y:
    villageSchema.shape.coordinates.shape.y.nullable(),
  occupying_village_name: villageSchema.shape.name.nullable(),
  occupying_village_slug: villageSchema.shape.slug.nullable(),
  occupying_player_id: z.number().nullable(),
  occupying_player_name: z.string().nullable(),
  occupying_player_slug: z.string().nullable(),
});
