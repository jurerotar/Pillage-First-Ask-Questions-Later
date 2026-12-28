import type { z } from 'zod';
import type {
  mapTileDtoSchema,
  mapTileOasisBonusDtoSchema,
} from '@pillage-first/types/dtos/map';
import type { troopDtoSchema } from '@pillage-first/types/dtos/troop';
import type { mapMarkerSchema } from '@pillage-first/types/models/map-marker';
import type {
  getMapMarkersSchema,
  getTilesSchema,
  getTileTroopsSchema,
} from '../schemas/map-schemas';

export const mapTile = (
  row: z.infer<typeof getTilesSchema>,
): z.infer<typeof mapTileDtoSchema> => {
  const owner =
    row.player_id !== null &&
    row.player_name !== null &&
    row.player_tribe !== null &&
    row.player_faction !== null
      ? {
          id: row.player_id,
          name: row.player_name,
          slug: row.player_slug ?? '',
          tribe: row.player_tribe,
          faction: row.player_faction,
        }
      : null;

  const ownerVillage =
    row.player_id !== null &&
    row.village_id !== null &&
    row.village_name !== null &&
    row.population !== null
      ? {
          id: row.village_id,
          name: row.village_name,
          slug: row.village_slug ?? '',
          population: row.population,
        }
      : null;

  const base = {
    id: row.id,
    coordinates: { x: row.coordinates_x, y: row.coordinates_y },
    owner,
    ownerVillage,
  };

  if (row.type === 'free') {
    return {
      ...base,
      type: 'free',
      attributes: { resourceFieldComposition: row.rfc ?? '4446' },
    };
  }

  return {
    ...base,
    type: 'oasis',
    attributes: {
      oasisGraphics: row.oasis_graphics ?? 0,
      bonusType: row.oasis_bonus_type,
    },
  };
};

export const mapTileTroop = (
  row: z.infer<typeof getTileTroopsSchema>,
): z.infer<typeof troopDtoSchema> => {
  return {
    unitId: row.unit_id,
    amount: row.amount,
    tileId: row.tile_id,
    sourceTileId: row.source_tile_id,
  };
};

export const mapTileOasisBonus = (
  row: z.infer<typeof mapTileOasisBonusDtoSchema>,
): z.infer<typeof mapTileOasisBonusDtoSchema> => {
  return {
    resource: row.resource,
    bonus: row.bonus,
  };
};

export const mapMarker = (
  row: z.infer<typeof getMapMarkersSchema>,
): z.infer<typeof mapMarkerSchema> => {
  return {
    icon: row.icon,
    tileId: row.tile_id,
    description: row.description,
    color: row.color,
  };
};
