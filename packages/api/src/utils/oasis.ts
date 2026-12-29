import { z } from 'zod';
import type { TroopAmounts } from '@pillage-first/types/models/troop';
import {
  nullableVillageIdSchema,
  villageSchema,
} from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { oasisReinforcementToReturnSchema } from '../http/controllers/schemas/oasis-schemas';
import type { CreateEvents } from '../http/events/resolver';
import { deletePlayerFarmListTileQuery } from '../queries/farm-list-queries';
import {
  deleteOasisEffectsByTileIdQuery,
  incrementEligibleOasisClearCountQuery,
  insertOasisEffectsForVillageQuery,
  occupyOasisQuery,
  selectEligibleOasisForRepopulationQuery,
  selectOasisOccupationContextQuery,
  selectOasisReinforcementsToReturnQuery,
  updateOasisEffectsForVillageQuery,
} from '../queries/oasis-queries';
import { returnStationedTroops } from './reinforcements';
import { updateResourceSiteResourcesAt } from './resource-site';
import { numberSchema } from './zod/primitive-schemas';

type OccupyOasisForVillageResult = {
  previousOwnerVillageId: number | null;
};

const oasisOccupationContextSchema = z.strictObject({
  player_id: villageSchema.shape.playerId,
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
    player_id: playerId,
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

  applyOasisOccupation(db, villageId, oasisTileId, timestamp, {
    playerId,
    originTileId: villageTileId,
    ownerTileId: previousOwnerTileId,
  });

  return { previousOwnerVillageId };
};

export const applyOasisOccupation = (
  db: DbFacade,
  villageId: number,
  oasisTileId: number,
  timestamp: number,
  {
    playerId,
    originTileId: villageTileId,
    ownerTileId: previousOwnerTileId,
  }: {
    playerId: number;
    originTileId: number;
    ownerTileId: number | null;
  },
) => {
  if (previousOwnerTileId !== null) {
    updateResourceSiteResourcesAt(db, previousOwnerTileId, timestamp);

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
    sql: deletePlayerFarmListTileQuery,
    bind: {
      $player_id: playerId,
      $tile_id: oasisTileId,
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

  const troopsBySourceTileId = new Map<number, TroopAmounts>();

  for (const troop of troopsToReturn) {
    if (troop.source_village_id === null) {
      throw new Error('Source village not found');
    }

    const troops: TroopAmounts =
      troopsBySourceTileId.get(troop.source_tile_id) ?? {};
    troops[troop.unit_id] = (troops[troop.unit_id] ?? 0) + troop.amount;
    troopsBySourceTileId.set(troop.source_tile_id, troops);
  }

  for (const [sourceTileId, troops] of troopsBySourceTileId) {
    returnStationedTroops(createEvents, db, oasisId, sourceTileId, troops, now);
  }
};

export const scheduleOasisRepopulationIfEligible = (
  createEvents: CreateEvents,
  db: DbFacade,
  oasisTileId: number,
  startsAt: number,
  reason: 'clear' | 'abandonment',
): void => {
  const eligible = db.selectValue({
    sql:
      reason === 'clear'
        ? incrementEligibleOasisClearCountQuery
        : selectEligibleOasisForRepopulationQuery,
    bind: { $tile: oasisTileId },
    schema: numberSchema,
  });

  if (!eligible) {
    return;
  }

  createEvents<'oasisRepopulation'>(db, {
    type: 'oasisRepopulation',
    villageId: null,
    oasisTileId,
    startsAt,
  });
};
