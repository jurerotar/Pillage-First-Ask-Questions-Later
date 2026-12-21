import { z } from 'zod';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { oasisReinforcementToReturnSchema } from '../http/controllers/schemas/oasis-schemas';
import type { CreateEvents } from '../http/events/resolver';
import {
  deleteOasisEffectsByTileIdQuery,
  insertOasisEffectsForVillageQuery,
  occupyOasisQuery,
  selectOasisOccupationContextQuery,
  selectOasisReinforcementsToReturnQuery,
  updateOasisEffectsForVillageQuery,
} from '../queries/oasis-queries';
import {
  type ReinforcementTroopSelection,
  returnStationedTroops,
} from './reinforcements';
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

  db.exec({
    sql: "DELETE FROM events WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile",
    bind: { $tile: oasisTileId },
  });

  db.exec({
    sql: 'DELETE FROM troops WHERE tile_id = $tile AND source_tile_id = $tile',
    bind: { $tile: oasisTileId },
  });

  return { previousOwnerVillageId };
};

export const returnOasisReinforcements = (
  createEvents: CreateEvents,
  db: DbFacade,
  oasisId: number,
  owningVillageId: number,
  now: number,
) => {
  const troopsToReturn = db.selectObjects({
    sql: selectOasisReinforcementsToReturnQuery,
    bind: {
      $oasis_tile_id: oasisId,
      $village_id: owningVillageId,
    },
    schema: oasisReinforcementToReturnSchema,
  });

  const troopsBySourceTileId = new Map<
    number,
    {
      troops: ReinforcementTroopSelection[];
    }
  >();

  for (const troop of troopsToReturn) {
    if (troop.source_village_id === null) {
      throw new Error('Source village not found');
    }

    const sourceGroup = troopsBySourceTileId.get(troop.source_tile_id) ?? {
      troops: [],
    };

    sourceGroup.troops.push({
      amount: troop.amount,
      unitId: troop.unit_id,
    });

    troopsBySourceTileId.set(troop.source_tile_id, sourceGroup);
  }

  for (const [sourceTileId, { troops }] of troopsBySourceTileId) {
    returnStationedTroops(
      createEvents,
      db,
      oasisId,
      sourceTileId,
      sourceTileId,
      troops,
      now,
    );
  }
};

export const scheduleOasisRepopulation = (
  createEvents: CreateEvents,
  db: DbFacade,
  oasisTileId: number,
  startsAt: number,
  reason: 'clear' | 'abandonment',
): void => {
  const bind = { $tile: oasisTileId };

  const eligible = db.selectValue({
    sql: `
      SELECT EXISTS (
          SELECT 1 FROM oasis
          WHERE tile_id = $tile AND bonus > 0 AND village_id IS NULL
        )
        AND NOT EXISTS (SELECT 1 FROM troops WHERE tile_id = $tile AND source_tile_id = $tile)
        AND NOT EXISTS (
          SELECT 1 FROM events WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
        )
    `,
    bind,
    schema: z.number(),
  });

  if (!eligible) {
    return;
  }

  if (reason === 'clear') {
    db.exec({
      sql: `
        INSERT INTO oasis_clear_counts (tile_id, clear_count) VALUES ($tile, 1)
        ON CONFLICT(tile_id) DO UPDATE SET clear_count = clear_count + 1
      `,
      bind,
    });
  }

  createEvents<'oasisRepopulation'>(db, {
    type: 'oasisRepopulation',
    villageId: null,
    oasisTileId,
    startsAt,
  });
};
