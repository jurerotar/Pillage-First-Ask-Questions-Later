import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createNpcTroopGenerator } from '@pillage-first/game-assets/utils/npc-troops';
import {
  getUnitByTribeAndTier,
  getUnitDefinition,
  getUnitWheatUpkeep,
} from '@pillage-first/game-assets/utils/units';
import { resourceSchema } from '@pillage-first/types/models/resource';
import type { Server } from '@pillage-first/types/models/server';
import { tileIdSchema } from '@pillage-first/types/models/tile';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { troopEntries } from '@pillage-first/types/models/troop';
import { type UnitId, unitIdSchema } from '@pillage-first/types/models/unit';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { getAvailableWheat, insertTroopUpkeep } from '../../utils/npc-troops';
import { getOasisBaselineTroops } from '../../utils/oasis-animals';
import { numberSchema } from '../../utils/zod/primitive-schemas';
import { batchInsert } from './utils/batch-insert';

const getUnitIdMap = (database: DbFacade) => {
  const unitIdRows = database.selectObjects({
    sql: 'SELECT id, unit FROM unit_ids',
    schema: z.strictObject({ id: numberSchema, unit: unitIdSchema }),
  });

  return new Map<UnitId, number>(unitIdRows.map((u) => [u.unit, u.id]));
};

export const oasisTroopSeeder = (
  database: DbFacade,
  seed: string,
  unitIdMap = getUnitIdMap(database),
): void => {
  const results: [number, number, number, number][] = [];

  const oasis = database.selectObjects({
    sql: `
      SELECT
        o.tile_id AS tile_id,
        COALESCE(MAX(CASE WHEN ri.resource <> 'wheat' THEN ri.resource END), 'wheat') AS resource
      FROM
        oasis o
          JOIN resource_ids ri ON ri.id = o.resource_id
      WHERE
        o.bonus > 0
      GROUP BY
        o.tile_id
      HAVING MAX(o.village_id) IS NULL;
    `,
    schema: z.strictObject({
      tile_id: tileIdSchema,
      resource: resourceSchema,
    }),
  });

  for (const { tile_id, resource } of oasis) {
    const baseline = getOasisBaselineTroops(seed, tile_id, resource);

    for (const [unitId, amount] of troopEntries(baseline)) {
      results.push([unitIdMap.get(unitId)!, amount, tile_id, tile_id]);
    }
  }

  batchInsert(
    database,
    'troops',
    ['unit_id', 'amount', 'tile_id', 'source_tile_id'],
    results,
  );
};

export const troopSeeder = (database: DbFacade, server: Server): void => {
  const unitIdMap = getUnitIdMap(database);
  const generate = createNpcTroopGenerator(server);
  const results: [number, number, number, number][] = [];
  const upkeepByTile: Record<number, number> = {};

  const villages = database.selectObjects({
    sql: `
      SELECT
        players.id AS player_id,
        ti.tribe,
        tiles.id AS tile_id,
        tiles.x,
        tiles.y
      FROM
        villages
          INNER JOIN players ON villages.player_id = players.id
          JOIN tribe_ids ti ON players.tribe_id = ti.id
          INNER JOIN tiles ON villages.tile_id = tiles.id;
    `,
    schema: z.strictObject({
      player_id: villageSchema.shape.playerId,
      tribe: tribeSchema,
      tile_id: villageSchema.shape.tileId,
      ...villageSchema.shape.coordinates.shape,
    }),
  });

  for (const { tribe, tile_id, player_id, x, y } of villages) {
    if (player_id === PLAYER_ID) {
      const tier1UnitIt = getUnitByTribeAndTier(tribe, 'tier-1');

      upkeepByTile[tile_id] =
        3 * getUnitWheatUpkeep(tier1UnitIt) +
        getUnitWheatUpkeep(getUnitDefinition('HERO'));

      // Player starts with 3 tier-1 units and a hero
      results.push(
        [unitIdMap.get(tier1UnitIt.id)!, 3, tile_id, tile_id],
        [unitIdMap.get('HERO')!, 1, tile_id, tile_id],
      );
      continue;
    }

    const { troops, wheatUpkeep } = generate(
      tribe,
      x,
      y,
      getAvailableWheat(database, tile_id),
    );
    if (!wheatUpkeep) {
      continue;
    }

    upkeepByTile[tile_id] = wheatUpkeep;
    for (const [unitId, amount] of troopEntries(troops)) {
      results.push([unitIdMap.get(unitId)!, amount, tile_id, tile_id]);
    }
  }

  batchInsert(
    database,
    'troops',
    ['unit_id', 'amount', 'tile_id', 'source_tile_id'],
    results,
  );

  insertTroopUpkeep(database, upkeepByTile);
  oasisTroopSeeder(database, server.seed, unitIdMap);
};
