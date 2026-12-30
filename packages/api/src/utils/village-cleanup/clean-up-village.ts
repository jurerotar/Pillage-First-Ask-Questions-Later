import { z } from 'zod';
import { calculateTotalUnitWheatConsumption } from '@pillage-first/game-assets/utils/troops';
import {
  getUnitDefinition,
  getUnitWheatUpkeep,
} from '@pillage-first/game-assets/utils/units';
import { troopMovementTypeSchema } from '@pillage-first/types/models/game-event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { troopAmountsSchema } from '@pillage-first/types/models/troop';
import {
  natureUnitIdSchema,
  unitIdSchema,
} from '@pillage-first/types/models/unit';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { createEvents } from '../create-event';
import { onHeroDeath } from '../hero';
import { releaseOasis } from '../oasis';
import {
  moveTroopWheatConsumption,
  removeTroopWheatConsumption,
  returnStationedTroops,
} from '../reinforcements';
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

export const cancelCageProductionAndHunts = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: `
      DELETE FROM events
      WHERE village_id = $village_id
        AND type IN ('animalCageProduction', 'trapperCageProduction', 'huntersLodgeHunt')
    `,
    bind: { $village_id: villageId },
  });
};

export const clearConstructionQueues = (
  database: DbFacade,
  villageId: number,
) => {
  const bind = { $village_id: villageId };

  database.exec({
    sql: `
      DELETE FROM events
      WHERE village_id = $village_id
        AND type IN ('buildingConstruction', 'buildingLevelChange', 'buildingDestruction')
    `,
    bind,
  });

  database.exec({
    sql: 'DELETE FROM scheduled_building_upgrades WHERE village_id = $village_id',
    bind,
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

export const deleteVillageQuests = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM quests WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const clearCelebration = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: `
      UPDATE villages
      SET celebration_type = NULL, celebration_ends_at = NULL
      WHERE id = $village_id AND celebration_ends_at IS NOT NULL
    `,
    bind: { $village_id: villageId },
  });
};

export const deleteGatherersHutExpeditions = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: 'DELETE FROM gatherers_hut_expeditions WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const deleteFarmLists = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM farm_lists WHERE village_id = $village_id',
    bind: { $village_id: villageId },
  });
};

export const deleteBookmarks = (database: DbFacade, villageId: number) => {
  database.exec({
    sql: 'DELETE FROM bookmarks WHERE village_id = $village_id',
    bind: { $village_id: villageId },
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

const troopAmountsJsonSchema = z
  .string()
  .transform((value): unknown => JSON.parse(value))
  .pipe(troopAmountsSchema);

const movementTypes = [
  ...troopMovementTypeSchema.options,
  'gatherersHutGatheringTrip',
];

export const cancelTroopMovements = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  // The event belongs to the home village even on the return journey.
  const parties = database.selectValues({
    sql: `
      DELETE FROM events
      WHERE village_id = $village_id AND type IN (SELECT value FROM json_each($types))
      RETURNING meta -> '$.troops'
    `,
    bind: { $village_id: villageId, $types: JSON.stringify(movementTypes) },
    schema: troopAmountsJsonSchema,
  });

  let upkeep = 0;
  for (const troops of parties) {
    upkeep += calculateTotalUnitWheatConsumption(troops);
  }

  if (upkeep > 0) {
    removeTroopWheatConsumption(
      database,
      getVillageTileId(database, villageId),
      upkeep,
      timestamp,
    );
  }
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

export const handleHero = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const playerId = database.selectValue({
    sql: 'SELECT player_id FROM heroes WHERE village_id = $village',
    bind: { $village: villageId },
    schema: z.number(),
  });

  if (playerId != null) {
    // Settle production and remove effects before changing the hero's home.
    onHeroDeath(database, timestamp, playerId);

    database.exec({
      sql: `
        DELETE FROM events WHERE type = 'heroRevival'
          AND village_id IN (SELECT id FROM villages WHERE player_id = $player)
      `,
      bind: { $player: playerId },
    });

    database.exec({
      sql: `
        UPDATE heroes SET health = 0, village_id = (
          SELECT MIN(id) FROM villages WHERE player_id = $player AND id <> $village
        ) WHERE village_id = $village
      `,
      bind: { $player: playerId, $village: villageId },
    });
  }
};

export const releaseVillageOases = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const oases = database.selectValues({
    sql: 'SELECT tile_id FROM oasis WHERE village_id = $village_id',
    bind: { $village_id: villageId },
    schema: tileIdSchema,
  });
  const tileId = getVillageTileId(database, villageId);

  for (const oasis of oases) {
    releaseOasis(createEvents, database, villageId, tileId, oasis, timestamp);
  }
};

export const deleteCapturedAnimals = (
  database: DbFacade,
  villageId: number,
) => {
  database.exec({
    sql: `
      DELETE FROM troops
      WHERE tile_id = $tile AND unit_id IN (
        SELECT id FROM unit_ids WHERE unit IN (SELECT value FROM json_each($animals))
      )
    `,
    bind: {
      $tile: getVillageTileId(database, villageId),
      $animals: JSON.stringify(natureUnitIdSchema.options),
    },
  });
};

export const returnVillageReinforcements = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const tileId = getVillageTileId(database, villageId);
  const parties = database.selectObjects({
    sql: `
      SELECT t.source_tile_id AS homeTileId, json_group_object(u.unit, t.amount) AS troops
      FROM troops t
      JOIN unit_ids u ON u.id = t.unit_id
      JOIN villages home ON home.tile_id = t.source_tile_id
      WHERE t.tile_id = $tile AND t.source_tile_id <> $tile
      GROUP BY t.source_tile_id
    `,
    bind: { $tile: tileId },
    schema: z.object({
      homeTileId: tileIdSchema,
      troops: troopAmountsJsonSchema,
    }),
  });

  for (const { homeTileId, troops } of parties) {
    returnStationedTroops(
      createEvents,
      database,
      tileId,
      homeTileId,
      troops,
      timestamp,
    );

    moveTroopWheatConsumption(database, troops, tileId, homeTileId, timestamp);
  }
};

export const deleteTrappedTroops = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const bind = { $village: villageId };

  const prisoners = database.selectObjects({
    sql: `
      SELECT u.unit AS unitId, COUNT(*) AS amount
      FROM trapper_cages c
      JOIN unit_ids u ON u.id = c.unit_id
      WHERE c.source_village_id = $village
      GROUP BY c.unit_id
    `,
    bind,
    schema: z.object({ unitId: unitIdSchema, amount: z.number() }),
  });

  if (prisoners.length === 0) {
    return;
  }

  let upkeep = 0;
  for (const { unitId, amount } of prisoners) {
    upkeep += getUnitWheatUpkeep(getUnitDefinition(unitId)) * amount;
  }

  if (upkeep > 0) {
    removeTroopWheatConsumption(
      database,
      getVillageTileId(database, villageId),
      upkeep,
      timestamp,
    );
  }

  database.exec({
    sql: `
      UPDATE trapper_cages SET unit_id = NULL, source_village_id = NULL
      WHERE source_village_id = $village
    `,
    bind,
  });
};

export const releaseTrappedTroops = (
  database: DbFacade,
  villageId: number,
  timestamp: number,
) => {
  const bind = { $village: villageId };

  const parties = database.selectObjects({
    sql: `
      SELECT home.id AS homeId, home.tile_id AS homeTileId,
             json_group_object(units.unit, prisoners.amount) AS troops
      FROM (
        SELECT source_village_id, unit_id, COUNT(*) AS amount
        FROM trapper_cages
        WHERE village_id = $village AND source_village_id <> $village
        GROUP BY source_village_id, unit_id
      ) prisoners
      JOIN villages home ON home.id = prisoners.source_village_id
      JOIN unit_ids units ON units.id = prisoners.unit_id
      GROUP BY home.id
    `,
    bind,
    schema: z.object({
      homeId: z.number(),
      homeTileId: tileIdSchema,
      troops: troopAmountsJsonSchema,
    }),
  });

  // Older saves have no recorded home. Empty those cages without guessing a destination.
  database.exec({
    sql: `
      UPDATE trapper_cages SET unit_id = NULL, source_village_id = NULL
      WHERE village_id = $village AND unit_id IS NOT NULL
    `,
    bind,
  });

  // The home village feeds its troops both in captivity and on the way back.
  const tileId = getVillageTileId(database, villageId);

  for (const { homeId, homeTileId, troops } of parties) {
    createEvents<'troopMovementReturn'>(database, {
      type: 'troopMovementReturn',
      originalMovementType: 'troopMovementReturnReinforcements',
      villageId: homeId,
      startsAt: timestamp,
      originTileId: tileId,
      targetTileId: homeTileId,
      troops,
    });
  }
};

export const markIncomingTroopsForReturn = (
  database: DbFacade,
  villageId: number,
) => {
  // Mark the journeys themselves so resettling the tile cannot redirect them.
  database.exec({
    sql: `
      UPDATE events
      SET meta = json_set(meta, '$.onArrival', 'return')
      WHERE type IN (
        'troopMovementReinforcements', 'troopMovementRelocation',
        'troopMovementAttack', 'troopMovementRaid', 'troopMovementScouting'
      ) AND meta ->> '$.targetTileId' = $tile
    `,
    bind: { $tile: getVillageTileId(database, villageId) },
  });
};

export const deleteTradeRoutes = (database: DbFacade, villageId: number) => {
  const bind = { $village: villageId };

  database.exec({
    sql: `
      DELETE FROM events
      WHERE type = 'tradeRoute' AND meta ->> '$.tradeRouteId' IN (
        SELECT id FROM trade_routes
        WHERE village_id = $village OR target_village_id = $village
      )
    `,
    bind,
  });

  database.exec({
    sql: 'DELETE FROM trade_routes WHERE village_id = $village OR target_village_id = $village',
    bind,
  });
};

export const cancelMerchantRepeats = (
  database: DbFacade,
  villageId: number,
) => {
  // Return trips reverse the tiles and list the merchant's home as both villages.
  database.exec({
    sql: `
      UPDATE events
      SET meta = json_set(meta, '$.repeatRemaining', 0)
      WHERE type = 'resourceTransfer' AND meta ->> '$.repeatRemaining' > 0
        AND (meta ->> '$.originTileId' = $tile OR meta ->> '$.targetTileId' = $tile)
    `,
    bind: { $tile: getVillageTileId(database, villageId) },
  });
};

export const setMerchantArrivalActions = (
  database: DbFacade,
  villageId: number,
) => {
  // A return targets its own home. A second abandonment can also remove both endpoints.
  database.exec({
    sql: `
      UPDATE events
      SET meta = json_set(meta, '$.onArrival', CASE
        WHEN village_id = $village AND meta ->> '$.targetVillageId' = $village THEN 'disband'
        WHEN village_id = $village AND meta ->> '$.onArrival' = 'returnWithCargo' THEN 'disband'
        WHEN village_id = $village THEN 'deliverAndDisband'
        WHEN village_id IS NULL OR meta ->> '$.onArrival' IN ('deliverAndDisband', 'disband') THEN 'disband'
        ELSE 'returnWithCargo'
      END)
      WHERE type = 'resourceTransfer'
        AND (village_id = $village OR meta ->> '$.targetVillageId' = $village)
    `,
    bind: { $village: villageId },
  });
};

export const deleteVillageBuildingsAndResources = (
  database: DbFacade,
  villageId: number,
) => {
  const bind = { $tile: getVillageTileId(database, villageId) };

  database.exec({
    sql: 'DELETE FROM building_fields WHERE village_id = $village',
    bind: { $village: villageId },
  });

  database.exec({
    sql: 'DELETE FROM resource_sites WHERE tile_id = $tile',
    bind,
  });

  database.exec({ sql: 'DELETE FROM effects WHERE tile_id = $tile', bind });
};

export const deleteVillageHistory = (database: DbFacade, villageId: number) => {
  const bind = { $village: villageId };

  database.exec({
    sql: 'DELETE FROM building_level_change_history WHERE village_id = $village',
    bind,
  });

  database.exec({
    sql: 'DELETE FROM scheduled_building_construction_cancellation_history WHERE village_id = $village',
    bind,
  });

  database.exec({
    sql: 'DELETE FROM unit_training_history WHERE village_id = $village',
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
  cancelCageProductionAndHunts(database, villageId);
  clearConstructionQueues(database, villageId);
  deleteBookmarks(database, villageId);
  deleteFarmLists(database, villageId);
  deleteGatherersHutExpeditions(database, villageId);
  clearCelebration(database, villageId);
  deleteVillageQuests(database, villageId);
  deleteUnitResearch(database, villageId);
  deleteWoundedTroops(database, villageId);
  handleHero(database, villageId, timestamp);
  cancelTroopMovements(database, villageId, timestamp);
  deleteStationedTroops(database, villageId, timestamp);
  releaseVillageOases(database, villageId, timestamp);
  deleteTrappedTroops(database, villageId, timestamp);
  markIncomingTroopsForReturn(database, villageId);
  deleteCapturedAnimals(database, villageId);
  returnVillageReinforcements(database, villageId, timestamp);
  releaseTrappedTroops(database, villageId, timestamp);
  deleteTradeRoutes(database, villageId);
  cancelMerchantRepeats(database, villageId);
  setMerchantArrivalActions(database, villageId);
  deleteVillageBuildingsAndResources(database, villageId);
  // Deleting built fields records their final level changes.
  deleteVillageHistory(database, villageId);
};
