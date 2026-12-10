import type { z } from 'zod';
import type {
  playerVillageDtoSchema,
  playerVillageListingDtoSchema,
  playerVillageWithPopulationDtoSchema,
  sentReinforcementDtoSchema,
  villageTroopDtoSchema,
  villageUnitCountDtoSchema,
  woundedTroopDtoSchema,
} from '@pillage-first/types/dtos/player';
import type {
  getPlayerVillagesWithPopulationSchema,
  getSentReinforcementsByTileSchema,
  getStationedTroopsByTileSchema,
  getVillagesByPlayerSchema,
  getVillageUnitCountSchema,
  getWoundedTroopsByVillageSchema,
} from '../schemas/player-schemas';

export const mapPlayerVillage = (
  row: Pick<
    z.infer<typeof getVillagesByPlayerSchema>,
    | 'id'
    | 'tile_id'
    | 'coordinates_x'
    | 'coordinates_y'
    | 'name'
    | 'slug'
    | 'resource_field_composition'
  >,
): z.infer<typeof playerVillageDtoSchema> => {
  return {
    id: row.id,
    tileId: row.tile_id,
    coordinates: { x: row.coordinates_x, y: row.coordinates_y },
    name: row.name,
    slug: row.slug ?? `v-${row.id}`,
    resourceFieldComposition: row.resource_field_composition,
  };
};

export const mapPlayerVillageListing = (
  row: z.infer<typeof getVillagesByPlayerSchema>,
): z.infer<typeof playerVillageListingDtoSchema> => {
  return {
    ...mapPlayerVillage(row),
    population: row.population,
  };
};

export const mapPlayerVillageWithPopulation = (
  row: z.infer<typeof getPlayerVillagesWithPopulationSchema>,
): z.infer<typeof playerVillageWithPopulationDtoSchema> => {
  return {
    ...mapPlayerVillage(row),
    population: row.population,
    occupiedOasis: row.occupied_oasis_json,
  };
};

export const mapVillageTroop = (
  row: z.infer<typeof getStationedTroopsByTileSchema>,
): z.infer<typeof villageTroopDtoSchema> => {
  return {
    canRelocate: row.can_relocate === 1,
    unitId: row.unit_id,
    amount: row.amount,
    tileId: row.tile_id,
    sourceTileId: row.source_tile_id,
    sourceTileType: row.source_tile_type,
  };
};

export const mapVillageUnitCount = (
  row: z.infer<typeof getVillageUnitCountSchema>,
): z.infer<typeof villageUnitCountDtoSchema> => {
  return {
    atHome: row.at_home,
    inTransit: row.in_transit,
    stationedAway: row.stationed_away,
  };
};

export const mapWoundedTroop = (
  row: z.infer<typeof getWoundedTroopsByVillageSchema>,
): z.infer<typeof woundedTroopDtoSchema> => {
  return {
    unitId: row.unit_id,
    amount: row.amount,
    updatedAt: row.updated_at,
  };
};

const mapSentReinforcement = (
  row: z.infer<typeof getSentReinforcementsByTileSchema>,
): z.infer<typeof sentReinforcementDtoSchema> => {
  return {
    canRelocate: row.can_relocate === 1,
    targetType: row.target_type,
    village: mapPlayerVillage({ ...row, id: row.village_id }),
    troops: [mapVillageTroop(row)],
  };
};

export const mapSentReinforcements = (
  rows: z.infer<typeof getSentReinforcementsByTileSchema>[],
): z.infer<typeof sentReinforcementDtoSchema>[] => {
  const groupedReinforcements = new Map<
    number,
    z.infer<typeof sentReinforcementDtoSchema>
  >();

  for (const row of rows) {
    const existing = groupedReinforcements.get(row.tile_id);

    if (existing) {
      existing.troops.push(mapVillageTroop(row));
      continue;
    }

    groupedReinforcements.set(row.tile_id, mapSentReinforcement(row));
  }

  return [...groupedReinforcements.values()];
};
