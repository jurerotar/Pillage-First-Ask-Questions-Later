import { z } from 'zod';
import {
  farmListDetailsDtoSchema,
  farmListDtoSchema,
  updateFarmListDtoSchema,
} from '@pillage-first/types/dtos/farm-list';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { nonEmptyTroopAmountsSchema } from '@pillage-first/types/models/troop';
import {
  deleteFarmListQuery,
  deleteFarmListTileQuery,
  deletePlayerFarmListTileQuery,
  insertClonedFarmListTilesQuery,
  insertFarmListQuery,
  insertFarmListTileQuery,
  selectFarmListNameQuery,
  selectFarmListQuery,
  selectFarmListTargetsQuery,
  selectFarmListTileCountQuery,
  selectIsTileInFarmListQuery,
  selectLastInsertedRowIdQuery,
  selectPlayerFarmListsQuery,
  selectVillageFarmListsQuery,
  updateFarmListNameQuery,
  updateFarmListVillageQuery,
} from '../../queries/farm-list-queries';
import {
  coercedBooleanSchema,
  numberSchema,
} from '../../utils/zod/primitive-schemas';
import { createController } from '../controller';
import { mapFarmListTarget } from './mappers/farm-list-mapper';
import {
  farmListSchema,
  farmListTargetRowSchema,
} from './schemas/farm-list-schemas';

export const getMeFarmLists = createController('/me/farm-lists', {
  summary: 'Get player farm lists',
  response: z.array(farmListDtoSchema),
})(({ database, context: { playerId } }) => {
  return database.selectObjects({
    sql: selectPlayerFarmListsQuery,
    bind: { $player_id: playerId },
    schema: farmListSchema,
  });
});

export const getFarmLists = createController(
  '/villages/:villageId/farm-lists',
  {
    summary: 'Get farm lists',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    response: z.array(farmListDtoSchema),
  },
)(({ database, path: { villageId } }) => {
  return database.selectObjects({
    sql: selectVillageFarmListsQuery,
    bind: { $village_id: villageId },
    schema: farmListSchema,
  });
});

export const createFarmList = createController(
  '/villages/:villageId/farm-lists',
  'post',
  {
    summary: 'Create farm list',
    requestParams: {
      path: z.strictObject({
        villageId: z.coerce.number(),
      }),
    },
    requestBody: z.strictObject({
      name: z.string(),
    }),
  },
)(({ database, path: { villageId }, body: { name } }) => {
  database.exec({
    sql: insertFarmListQuery,
    bind: { $village_id: villageId, $name: name },
  });
});

export const getFarmList = createController('/farm-lists/:farmListId', {
  summary: 'Get farm list details',
  requestParams: {
    path: z.strictObject({
      farmListId: z.coerce.number(),
    }),
  },
  response: farmListDetailsDtoSchema,
})(({ database, path: { farmListId } }) => {
  const farmList = database.selectObject({
    sql: selectFarmListQuery,
    bind: { $farm_list_id: farmListId },
    schema: farmListSchema,
  })!;

  const targetRows = database.selectObjects({
    sql: selectFarmListTargetsQuery,
    bind: { $farm_list_id: farmListId },
    schema: farmListTargetRowSchema,
  });

  return {
    ...farmList,
    targets: targetRows.map(mapFarmListTarget),
  };
});

export const deleteFarmList = createController(
  '/farm-lists/:farmListId',
  'delete',
  {
    summary: 'Delete farm list',
    requestParams: {
      path: z.strictObject({
        farmListId: z.coerce.number(),
      }),
    },
  },
)(({ database, path: { farmListId } }) => {
  database.exec({
    sql: deleteFarmListQuery,
    bind: { $farm_list_id: farmListId },
  });
});

export const addTileToFarmList = createController(
  '/farm-lists/:farmListId/tiles',
  'post',
  {
    summary: 'Add tile to farm list',
    requestParams: {
      path: z.strictObject({
        farmListId: z.coerce.number(),
      }),
    },
    requestBody: z.strictObject({
      tileId: tileIdSchema,
      troops: nonEmptyTroopAmountsSchema,
    }),
  },
)(({ database, path: { farmListId }, body: { tileId, troops } }) => {
  database.transaction(() => {
    const isAlreadyInFarmList = database.selectValue({
      sql: selectIsTileInFarmListQuery,
      bind: { $farm_list_id: farmListId, $tile_id: tileId },
      schema: coercedBooleanSchema,
    })!;

    if (isAlreadyInFarmList) {
      throw new Error('Target is already in this farm list');
    }

    const count = database.selectValue({
      sql: selectFarmListTileCountQuery,
      bind: { $farm_list_id: farmListId },
      schema: farmListDtoSchema.shape.targetCount,
    })!;

    if (count >= 100) {
      throw new Error('Farm list cannot have more than 100 tiles');
    }

    database.exec({
      sql: insertFarmListTileQuery,
      bind: {
        $farm_list_id: farmListId,
        $tile_id: tileId,
        $troops: JSON.stringify(troops),
      },
    });
  });
});

export const updateFarmListTile = createController(
  '/farm-lists/:farmListId/tiles/:tileId',
  'patch',
  {
    summary: 'Update troops of a farm list tile',
    requestParams: {
      path: z.strictObject({
        farmListId: z.coerce.number(),
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
    requestBody: z.strictObject({
      troops: nonEmptyTroopAmountsSchema,
    }),
  },
)(({ database, path: { farmListId, tileId }, body: { troops } }) => {
  database.transaction(() => {
    const isInFarmList = database.selectValue({
      sql: selectIsTileInFarmListQuery,
      bind: { $farm_list_id: farmListId, $tile_id: tileId },
      schema: coercedBooleanSchema,
    })!;

    if (!isInFarmList) {
      throw new Error('Target is not in this farm list');
    }

    database.exec({
      sql: deleteFarmListTileQuery,
      bind: { $farm_list_id: farmListId, $tile_id: tileId },
    });

    database.exec({
      sql: insertFarmListTileQuery,
      bind: {
        $farm_list_id: farmListId,
        $tile_id: tileId,
        $troops: JSON.stringify(troops),
      },
    });
  });
});

export const removeTileFromFarmList = createController(
  '/farm-lists/:farmListId/tiles/:tileId',
  'delete',
  {
    summary: 'Remove tile from farm list',
    requestParams: {
      path: z.strictObject({
        farmListId: z.coerce.number(),
        tileId: z.coerce.number().pipe(tileIdSchema),
      }),
    },
  },
)(({ database, path: { farmListId, tileId } }) => {
  database.exec({
    sql: deleteFarmListTileQuery,
    bind: { $farm_list_id: farmListId, $tile_id: tileId },
  });
});

export const removeTileFromAllPlayerFarmLists = createController(
  '/me/farm-lists/tiles/:tileId',
  'delete',
  {
    summary: 'Remove tile from all player farm lists',
    requestParams: {
      path: z.strictObject({ tileId: z.coerce.number().pipe(tileIdSchema) }),
    },
  },
)(({ database, context: { playerId }, path: { tileId } }) => {
  database.exec({
    sql: deletePlayerFarmListTileQuery,
    bind: { $tile_id: tileId, $player_id: playerId },
  });
});

export const cloneFarmList = createController(
  '/farm-lists/:farmListId/clone',
  'post',
  {
    summary: 'Clone farm list to another village',
    requestParams: {
      path: z.strictObject({
        farmListId: z.coerce.number(),
      }),
    },
    requestBody: z.strictObject({
      villageId: numberSchema,
    }),
  },
)(({ database, path: { farmListId }, body: { villageId } }) => {
  database.transaction(() => {
    const sourceFarmList = database.selectValue({
      sql: selectFarmListNameQuery,
      bind: { $farm_list_id: farmListId },
      schema: farmListDtoSchema.shape.name,
    })!;

    database.exec({
      sql: insertFarmListQuery,
      bind: { $village_id: villageId, $name: sourceFarmList },
    });

    const clonedFarmListId = database.selectValue({
      sql: selectLastInsertedRowIdQuery,
      schema: farmListDtoSchema.shape.id,
    })!;

    database.exec({
      sql: insertClonedFarmListTilesQuery,
      bind: {
        $cloned_farm_list_id: clonedFarmListId,
        $farm_list_id: farmListId,
      },
    });
  });
});

export const updateFarmList = createController(
  '/farm-lists/:farmListId',
  'patch',
  {
    summary: 'Update farm list',
    requestParams: {
      path: z.strictObject({
        farmListId: z.coerce.number(),
      }),
    },
    requestBody: updateFarmListDtoSchema,
  },
)(({ database, path: { farmListId }, body: { name, villageId } }) => {
  database.transaction(() => {
    if (name !== undefined) {
      database.exec({
        sql: updateFarmListNameQuery,
        bind: { $name: name, $farm_list_id: farmListId },
      });
    }
    if (villageId !== undefined) {
      database.exec({
        sql: updateFarmListVillageQuery,
        bind: { $village_id: villageId, $farm_list_id: farmListId },
      });
    }
  });
});
