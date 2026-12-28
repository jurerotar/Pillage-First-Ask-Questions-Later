import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import {
  type Troop,
  type TroopAmounts,
  troopEntries,
} from '@pillage-first/types/models/troop';
import { nullableVillageIdSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { availableTroopAmountSchema } from '../http/controllers/schemas/player-schemas';
import type { CreateEvents } from '../http/events/resolver';
import { updateWheatProductionByTroopsAndTileIdEffectQuery } from '../queries/effect-queries';
import { selectTroopAmountQuery } from '../queries/player-queries';
import { selectVillageIdByTileIdQuery } from '../queries/village-queries';
import { updateResourceSiteResourcesAt } from './resource-site';
import { addTroops, getTroopBindings, removeTroops } from './troops';
import { coercedBooleanSchema } from './zod/primitive-schemas';

export const removeTroopWheatConsumption = (
  database: DbFacade,
  sourceTileId: number,
  troopsConsumption: number,
  timestamp: number,
) => {
  updateResourceSiteResourcesAt(database, sourceTileId, timestamp);

  database.exec({
    sql: updateWheatProductionByTroopsAndTileIdEffectQuery,
    bind: {
      $tile_id: sourceTileId,
      $increase_amount: -troopsConsumption,
    },
  });
};

export const moveTroopWheatConsumption = (
  database: DbFacade,
  troops: TroopAmounts,
  sourceTileId: number,
  targetTileId: number,
  timestamp: number,
) => {
  const troopsConsumption = calculateTotalUnitWheatConsumption(troops);

  removeTroopWheatConsumption(
    database,
    sourceTileId,
    troopsConsumption,
    timestamp,
  );

  updateResourceSiteResourcesAt(database, targetTileId, timestamp);

  database.exec({
    sql: updateWheatProductionByTroopsAndTileIdEffectQuery,
    bind: {
      $tile_id: targetTileId,
      $increase_amount: troopsConsumption,
    },
  });
};

export const hasAvailableTroops = (
  database: DbFacade,
  tileId: number,
  sourceTileId: number,
  troops: TroopAmounts,
) => {
  const entries = troopEntries(troops);

  if (entries.length === 1) {
    const [[unitId, amount]] = entries;
    const availableAmount = database.selectValue({
      sql: selectTroopAmountQuery,
      bind: {
        $unit_id: unitId,
        $tile_id: tileId,
        $source_tile_id: sourceTileId,
      },
      schema: availableTroopAmountSchema,
    });

    return (availableAmount ?? 0) >= amount;
  }

  const bind = getTroopBindings(tileId, sourceTileId, troops);

  const hasUnavailableTroops = database.selectValue({
    sql: `
      SELECT EXISTS (
        SELECT 1
        FROM json_each($amounts) AS requested
          JOIN unit_ids u ON u.unit = requested.key
          LEFT JOIN troops t ON t.unit_id = u.id
            AND t.tile_id = $tile_id
            AND t.source_tile_id = $source_tile_id
        WHERE COALESCE(t.amount, 0) < requested.value
      );
    `,
    bind,
    schema: coercedBooleanSchema,
  })!;

  return !hasUnavailableTroops;
};

const assertTroopsAvailable = (
  database: DbFacade,
  tileId: number,
  sourceTileId: number,
  troops: TroopAmounts,
) => {
  if (!hasAvailableTroops(database, tileId, sourceTileId, troops)) {
    throw new Error('Not enough troops available');
  }
};

export const moveStationedTroops = (
  database: DbFacade,
  troops: TroopAmounts,
  source: Pick<Troop, 'tileId' | 'sourceTileId'>,
  target: Pick<Troop, 'tileId' | 'sourceTileId'>,
) => {
  assertTroopsAvailable(database, source.tileId, source.sourceTileId, troops);
  removeTroops(database, source.tileId, source.sourceTileId, troops);
  addTroops(database, target.tileId, target.sourceTileId, troops);
};

export const returnStationedTroops = (
  createEvents: CreateEvents,
  database: DbFacade,
  originTileId: number,
  targetTileId: number,
  troops: TroopAmounts,
  startsAt?: number,
) => {
  assertTroopsAvailable(database, originTileId, targetTileId, troops);
  removeTroops(database, originTileId, targetTileId, troops);

  const eventVillageId = database.selectValue({
    sql: selectVillageIdByTileIdQuery,
    bind: { $tile_id: targetTileId },
    schema: nullableVillageIdSchema,
  })!;

  if (eventVillageId === null) {
    throw new Error('Target village not found');
  }

  createEvents<'troopMovementReturn'>(database, {
    type: 'troopMovementReturn',
    villageId: eventVillageId,
    startsAt,
    originTileId,
    targetTileId,
    originalMovementType: 'troopMovementReturnReinforcements',
    troops,
  });
};

export const removeStationedTroops = (
  database: DbFacade,
  troops: TroopAmounts,
  source: Pick<Troop, 'tileId' | 'sourceTileId'>,
) => {
  assertTroopsAvailable(database, source.tileId, source.sourceTileId, troops);
  removeTroops(database, source.tileId, source.sourceTileId, troops);
};
