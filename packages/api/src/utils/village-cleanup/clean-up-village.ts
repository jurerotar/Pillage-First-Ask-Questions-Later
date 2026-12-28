import { z } from 'zod';
import {
  getUnitDefinition,
  getUnitWheatUpkeep,
} from '@pillage-first/game-assets/utils/units';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { unitIdSchema } from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { removeTroopWheatConsumption } from '../reinforcements';
import { getVillageTileId } from '../village';

export const cancelUnitResearchEvents = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: "DELETE FROM events WHERE village_id = $village_id AND type = 'unitResearch'",
    bind: { $village_id: villageId },
  });
};

export const cancelUnitImprovementEvents = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: "DELETE FROM events WHERE village_id = $village_id AND type = 'unitImprovement'",
    bind: { $village_id: villageId },
  });
};

export const cancelTroopTrainingEvents = (tx: DbFacade, villageId: number) => {
  const bind = { $village_id: villageId };

  // The history trigger counts every deleted troopTraining row as a completed unit.
  // Mark cancellations before deleting them in the same transaction.
  tx.exec({
    sql: `
      UPDATE events SET type = 'cancelledTroopTraining'
      WHERE village_id = $village_id AND type = 'troopTraining'
    `,
    bind,
  });

  tx.exec({
    sql: "DELETE FROM events WHERE village_id = $village_id AND type = 'cancelledTroopTraining'",
    bind,
  });
};

export const deleteUnitResearch = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM unit_research WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const deleteWoundedTroops = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM wounded_troops WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const deleteStationedTroops = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const bind = { $source: getVillageTileId(database, villageId) };
  // Villages feed their reinforcements. Troops stationed at oases still eat at home.
  const troops = database.selectObjects({
    sql: `
      SELECT COALESCE(v.tile_id, t.source_tile_id) AS upkeepTileId, u.unit AS unitId, t.amount
      FROM troops t
      JOIN unit_ids u ON u.id = t.unit_id
      LEFT JOIN villages v ON v.tile_id = t.tile_id
      WHERE t.source_tile_id = $source
    `,
    bind,
    schema: z.object({
      upkeepTileId: tileIdSchema,
      unitId: unitIdSchema,
      amount: z.number(),
    }),
  });

  const upkeepByTile = new Map<number, number>();

  for (const { upkeepTileId, unitId, amount } of troops) {
    const upkeep = getUnitWheatUpkeep(getUnitDefinition(unitId)) * amount;

    if (upkeep > 0) {
      upkeepByTile.set(
        upkeepTileId,
        (upkeepByTile.get(upkeepTileId) ?? 0) + upkeep,
      );
    }
  }

  for (const [tileId, upkeep] of upkeepByTile) {
    removeTroopWheatConsumption(database, tileId, upkeep, timestamp);
  }

  database.exec({
    sql: 'DELETE FROM troops WHERE source_tile_id = $source',
    bind,
  });
};

export const cleanUpVillage = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  cancelUnitResearchEvents(database, villageId);
  cancelUnitImprovementEvents(database, villageId);
  cancelTroopTrainingEvents(database, villageId);
  deleteUnitResearch(database, villageId);
  deleteWoundedTroops(database, villageId);
  deleteStationedTroops(database, villageId, timestamp);
};
