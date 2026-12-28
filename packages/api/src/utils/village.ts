import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  selectPlayerIdByVillageIdQuery,
  selectTribeByVillageId,
} from '../queries/village-queries';

export const demolishBuilding = (
  database: DbFacade,
  villageId: number,
  buildingFieldId: number,
): void => {
  // If buildingFieldId is 1-18 (resource fields) or 39 (rally point) or 40 (wall),
  // we just set it to level 1, since these buildings can't be destroyed
  database.exec({
    sql: `
      UPDATE building_fields
      SET
        level = 0
      WHERE
        village_id = $village_id
        AND field_id = $building_field_id
        AND (field_id BETWEEN 1 AND 18 OR field_id IN (39, 40));
    `,
    bind: {
      $village_id: villageId,
      $building_field_id: buildingFieldId,
    },
  });

  database.exec({
    sql: `
      DELETE
      FROM
        building_fields
      WHERE
        village_id = $village_id
        AND field_id = $building_field_id
        AND field_id BETWEEN 19 AND 38;
    `,
    bind: {
      $village_id: villageId,
      $building_field_id: buildingFieldId,
    },
  });
};

export const getVillageTileId = (
  database: DbFacade,
  villageId: number,
): number => {
  return database.selectValue({
    sql: 'SELECT tile_id FROM villages WHERE id = $village_id;',
    bind: { $village_id: villageId },
    schema: villageSchema.shape.tileId,
  })!;
};

export const getVillagePlayerId = (
  database: DbFacade,
  villageId: number,
): number => {
  return database.selectValue({
    sql: selectPlayerIdByVillageIdQuery,
    bind: { $village_id: villageId },
    schema: villageSchema.shape.playerId,
  })!;
};

export const getVillageTribe = (database: DbFacade, villageId: number) => {
  return database.selectValue({
    sql: selectTribeByVillageId,
    bind: { $village_id: villageId },
    schema: tribeSchema,
  })!;
};
