import { expect } from 'vitest';
import { z } from 'zod';
import {
  createTestVillage,
  getTestVillage,
  setTestBuildingLevel,
  setTestIdleTroops,
} from '@pillage-first/api/testing';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import type { GameEvent } from '@pillage-first/types/models/game-event';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { selectWheatProductionEffectIdQuery } from '../../../../queries/effect-queries';
import {
  baseEventRowSchema,
  mapEventRowToTypedEvent,
} from '../../../../utils/zod/event-schemas';
import { resolveEvent } from '../../resolve-event';

// TODO: Review these helpers
export const getTroopWheatProductionEffectValue = (
  database: DbFacade,
  villageId: number,
) => {
  return database.selectValue({
    sql: `
      SELECT e.value
      FROM effects e
        JOIN effect_ids ei ON e.effect_id = ei.id
      WHERE
        e.tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        AND e.source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
        AND ei.effect = 'wheatProduction';
    `,
    bind: { $village_id: villageId },
    schema: z.number(),
  })!;
};

export const setTroopWheatProductionEffectValue = (
  database: DbFacade,
  villageId: number,
  value: number,
) => {
  const wheatEffectId = database.selectValue({
    sql: selectWheatProductionEffectIdQuery,
    schema: z.number(),
  })!;

  database.exec({
    sql: `
      UPDATE effects
      SET value = $value
      WHERE
        tile_id = (SELECT tile_id FROM villages WHERE id = $village_id)
        AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
        AND effect_id = $effect_id;
    `,
    bind: {
      $effect_id: wheatEffectId,
      $village_id: villageId,
      $value: value,
    },
  });
};

export const getTileIdByCoordinates = (
  database: DbFacade,
  coordinates: { x: number; y: number },
) => {
  return database.selectValue({
    sql: 'SELECT id FROM tiles WHERE x = $x AND y = $y;',
    bind: { $x: coordinates.x, $y: coordinates.y },
    schema: tileIdSchema,
  })!;
};

export const getReturnEvent = (database: DbFacade) => {
  const returnEventRow = database.selectObject({
    sql: "SELECT id, type, starts_at, duration, (starts_at + duration) AS resolves_at, meta, village_id FROM events WHERE type = 'troopMovementReturn' LIMIT 1;",
    schema: baseEventRowSchema,
  })!;

  return mapEventRowToTypedEvent(
    returnEventRow,
  ) as GameEvent<'troopMovementReturn'>;
};

export const resolveMission = (
  database: DbFacade,
  type: 'troopMovementAnimalCapture' | 'troopMovementScouting',
) => {
  const id = database.selectValue({
    sql: 'SELECT id FROM events WHERE type = $type',
    bind: { $type: type },
    schema: z.number(),
  })!;

  expect(id).toBeDefined();

  resolveEvent(database, id, null);

  const ret = getReturnEvent(database);

  expect(ret.originalMovementType).toBe(type);
  expect(ret.loot).toBeUndefined();

  return ret;
};

export const getRepopulationCount = (
  database: DbFacade,
  targetTileId: number,
) => {
  return database.selectValue({
    sql: `
      SELECT COUNT(*) FROM events
      WHERE type = 'oasisRepopulation' AND meta ->> '$.oasisTileId' = $tile
    `,
    bind: { $tile: targetTileId },
    schema: z.number(),
  });
};

export const prepareEmptyTarget = (database: DbFacade) => {
  database.exec({
    sql: 'DELETE FROM villages WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
  });

  database.exec({
    sql: 'DELETE FROM oasis WHERE tile_id = (SELECT id FROM tiles WHERE x = 2 AND y = 2)',
  });

  return getTileIdByCoordinates(database, { x: 2, y: 2 });
};

export const prepareOasisMovement = (database: DbFacade) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);

  setTestIdleTroops(database, 'LEGIONNAIRE', 10, originTileId);

  const targetTileId = database.selectValue({
    sql: 'SELECT tile_id FROM oasis WHERE village_id IS NULL LIMIT 1',
    schema: z.number(),
  })!;

  return { villageId, originTileId, targetTileId };
};

export const clearDefenders = (database: DbFacade, tile: number) => {
  database.exec({
    sql: 'DELETE FROM troops WHERE tile_id = $tile',
    bind: { $tile: tile },
  });
};

export const prepareTrapper = (database: DbFacade) => {
  const target = createTestVillage(database, 'Trapper', {
    resourceSite: { updatedAt: 5000 },
  });

  database.exec({
    sql: "UPDATE players SET tribe_id=(SELECT id FROM tribe_ids WHERE tribe='gauls') WHERE id=$player",
    bind: { $player: PLAYER_ID },
  });

  database.exec({
    sql: 'INSERT INTO trapper_cages(village_id) SELECT $target FROM tiles LIMIT 4',
    bind: { $target: target.id },
  });

  return target.tileId;
};

export const prepareSiegeMovement = (database: DbFacade) => {
  const { id: villageId, tileId: originTileId } = getTestVillage(database);
  const target = createTestVillage(database, 'Fort', {
    resourceSite: { updatedAt: 5500 },
  });

  setTestBuildingLevel(database, target.id, 'ROMAN_WALL', 3, 40);
  setTestBuildingLevel(database, villageId, 'RALLY_POINT', 20, 39);
  setTestBuildingLevel(database, target.id, 'WAREHOUSE', 3, 23);

  const args = {
    startsAt: 5000,
    duration: 500,
    villageId,
    originTileId,
    targetTileId: target.tileId,
    troops: { LEGIONNAIRE: 1000, ROMAN_RAM: 1000, ROMAN_CATAPULT: 1000 },
    catapultTargets: ['WAREHOUSE' as const],
  };

  return { args, target };
};
