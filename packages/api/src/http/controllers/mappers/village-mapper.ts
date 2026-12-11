import type { z } from 'zod';
import type { occupiableOasisDtoSchema } from '@pillage-first/types/dtos/oasis';
import type { Village } from '@pillage-first/types/models/village';
import type {
  getOccupiableOasisInRangeRowSchema,
  getVillageBySlugSchema,
} from '../schemas/village-schemas';

export const mapVillageBySlug = (
  row: z.infer<typeof getVillageBySlugSchema>,
): Village => {
  return {
    id: row.id,
    tileId: row.tile_id,
    playerId: row.player_id,
    name: row.name,
    slug: row.slug,
    coordinates: {
      x: row.coordinates_x,
      y: row.coordinates_y,
    },
    lastUpdatedAt: row.last_updated_at,
    resources: {
      wood: row.wood,
      clay: row.clay,
      iron: row.iron,
      wheat: row.wheat,
    },
    resourceFieldComposition: row.resource_field_composition,
    buildingFields: row.building_fields.map((bf) => ({
      id: bf.field_id,
      buildingId: bf.building_id,
      level: bf.level,
    })),
  };
};

export const mapOccupiableOasisRowToDto = (
  row: z.infer<typeof getOccupiableOasisInRangeRowSchema>,
): z.infer<typeof occupiableOasisDtoSchema> => {
  return {
    oasis: {
      id: row.tile_id,
      coordinates: { x: row.tile_coordinates_x, y: row.tile_coordinates_y },
      resource: row.resource,
      bonusType: row.bonus_type,
    },
    player:
      row.occupying_player_id === null ||
      row.occupying_player_name === null ||
      row.occupying_player_slug === null
        ? null
        : {
            id: row.occupying_player_id,
            name: row.occupying_player_name,
            slug: row.occupying_player_slug,
          },
    village:
      row.occupying_village_id === null ||
      row.occupying_village_coordinates_x === null ||
      row.occupying_village_coordinates_y === null ||
      row.occupying_village_name === null ||
      row.occupying_village_slug === null
        ? null
        : {
            id: row.occupying_village_id,
            coordinates: {
              x: row.occupying_village_coordinates_x,
              y: row.occupying_village_coordinates_y,
            },
            name: row.occupying_village_name,
            slug: row.occupying_village_slug,
          },
  };
};
