import { z } from 'zod';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import {
  deleteDueOasisAnimalReturnByTileIdQuery,
  deleteDueOasisAnimalReturnsQuery,
  deleteOasisEffectsByTileIdQuery,
  insertOasisEffectsForVillageQuery,
  occupyOasisQuery,
  selectOasisOccupationContextQuery,
  updateOasisEffectsForVillageQuery,
} from '../queries/oasis-queries';
import { updateResourceSiteResourcesAt } from './resource-site';

type OccupyOasisForVillageResult = {
  previousOwnerVillageId: number | null;
};

const oasisOccupationContextSchema = z.strictObject({
  village_tile_id: villageSchema.shape.tileId,
  previous_owner_village_id: nullableVillageIdSchema,
  previous_owner_tile_id: villageSchema.shape.tileId.nullable(),
});

export const updateOasisEffectsForVillage = (
  db: DbFacade,
  villageId: number,
): void => {
  db.exec({
    sql: updateOasisEffectsForVillageQuery,
    bind: {
      $village_id: villageId,
    },
  });
};

export const occupyOasisForVillage = (
  db: DbFacade,
  villageId: number,
  oasisTileId: number,
  timestamp: number,
): OccupyOasisForVillageResult => {
  const {
    village_tile_id: villageTileId,
    previous_owner_village_id: previousOwnerVillageId,
    previous_owner_tile_id: previousOwnerTileId,
  } = db.selectObject({
    sql: selectOasisOccupationContextQuery,
    bind: {
      $village_id: villageId,
      $oasis_tile_id: oasisTileId,
    },
    schema: oasisOccupationContextSchema,
  })!;

  if (previousOwnerVillageId === villageId) {
    return { previousOwnerVillageId };
  }

  if (previousOwnerVillageId !== null) {
    updateResourceSiteResourcesAt(db, previousOwnerTileId!, timestamp);

    db.exec({
      sql: deleteOasisEffectsByTileIdQuery,
      bind: {
        $tile_id: previousOwnerTileId,
        $source_specifier: oasisTileId,
      },
    });
  }

  updateResourceSiteResourcesAt(db, villageTileId, timestamp);

  db.exec({
    sql: insertOasisEffectsForVillageQuery,
    bind: {
      $village_tile_id: villageTileId,
      $oasis_tile_id: oasisTileId,
    },
  });

  db.exec({
    sql: occupyOasisQuery,
    bind: {
      $oasis_tile_id: oasisTileId,
      $village_id: villageId,
    },
  });

  return { previousOwnerVillageId };
};

export const replenishOasisAnimals = (
  database: DbFacade,
  timestamp: number,
  tileId: number,
) => {
  database.exec({
    sql: deleteDueOasisAnimalReturnByTileIdQuery,
    bind: { $timestamp: timestamp, $tile_id: tileId },
  });
};

export const replenishAllOasisAnimals = (
  database: DbFacade,
  timestamp: number,
) => {
  database.exec({
    sql: deleteDueOasisAnimalReturnsQuery,
    bind: { $timestamp: timestamp },
  });
};
