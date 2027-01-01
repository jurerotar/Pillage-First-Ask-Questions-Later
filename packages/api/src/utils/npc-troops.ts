import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { createNpcTroopGenerator } from '@pillage-first/game-assets/utils/npc-troops';
import type { Server } from '@pillage-first/types/models/server';
import { tribeSchema } from '@pillage-first/types/models/tribe';
import { villageSchema } from '@pillage-first/types/models/village';
import type { DbFacade } from '@pillage-first/utils/facades/database';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { getVillageEffects } from './effects';
import { updateResourceSiteResourcesAt } from './resource-site';
import { addTroops } from './troops';

export const getAvailableWheat = (database: DbFacade, tileId: number) => {
  const effects = getVillageEffects(database, tileId, 'wheatProduction');
  const { total } = calculateComputedEffect(
    'wheatProduction',
    effects.filter(({ source }) => source !== 'troops'),
    tileId,
  );

  return total;
};

export const insertTroopUpkeep = (
  database: DbFacade,
  upkeepByTile: Record<number, number>,
) => {
  database.exec({
    sql: `
      INSERT INTO
        effects (effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier)
      SELECT
        (SELECT id FROM effect_ids WHERE effect = 'wheatProduction'),
        value,
        (SELECT id FROM effect_type_ids WHERE type = 'base'),
        (SELECT id FROM effect_scope_ids WHERE scope = 'village'),
        (SELECT id FROM effect_source_ids WHERE source = 'troops'),
        CAST(key AS INTEGER),
        NULL
      FROM json_each($upkeep);
    `,
    bind: { $upkeep: JSON.stringify(upkeepByTile) },
  });
};

export const respawnEmptyNpcVillages = (database: DbFacade, server: Server) => {
  const villages = database.selectObjects({
    sql: `
      SELECT
        ti.tribe,
        tiles.id AS tile_id,
        tiles.x,
        tiles.y
      FROM
        villages
          INNER JOIN players ON villages.player_id = players.id
          JOIN tribe_ids ti ON players.tribe_id = ti.id
          INNER JOIN tiles ON villages.tile_id = tiles.id
      WHERE players.id <> $player_id
        AND NOT EXISTS (SELECT 1 FROM troops WHERE tile_id = tiles.id)
        AND NOT EXISTS (
          SELECT 1 FROM events
          WHERE village_id = villages.id AND type IN ('troopMovementRaid', 'troopMovementScouting', 'troopMovementReturn')
        );
    `,
    bind: { $player_id: PLAYER_ID },
    schema: z.strictObject({
      tribe: tribeSchema,
      tile_id: villageSchema.shape.tileId,
      ...villageSchema.shape.coordinates.shape,
    }),
  });

  const generate = createNpcTroopGenerator(server);
  const upkeepByTile: Record<number, number> = {};
  const now = Date.now();

  for (const { tribe, tile_id, x, y } of villages) {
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
    updateResourceSiteResourcesAt(database, tile_id, now);
    addTroops(database, tile_id, tile_id, troops);
  }

  const restored = Object.keys(upkeepByTile).length;
  if (!restored) {
    return 0;
  }

  // Defeated garrisons can leave a zero-valued upkeep effect.
  database.exec({
    sql: `DELETE FROM effects
        WHERE tile_id IN (SELECT CAST(key AS INTEGER) FROM json_each($upkeep))
          AND source_id = (SELECT id FROM effect_source_ids WHERE source = 'troops')
          AND effect_id = (SELECT id FROM effect_ids WHERE effect = 'wheatProduction')`,
    bind: { $upkeep: JSON.stringify(upkeepByTile) },
  });

  insertTroopUpkeep(database, upkeepByTile);
  return restored;
};
