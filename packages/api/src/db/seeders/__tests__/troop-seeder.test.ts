import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { PLAYER_ID } from '@pillage-first/game-assets/player';
import { natureUnits } from '@pillage-first/game-assets/units';
import { getVillageSize } from '@pillage-first/game-assets/utils/get-village-size';
import { serverMock } from '@pillage-first/mocks/server';
import { calculateComputedEffect } from '@pillage-first/utils/game/calculate-computed-effect';
import { getVillageEffects } from '../../../utils/effects';
import { prepareTestDatabase } from '../../testing';

describe('troopSeeder', () => {
  test('NPC garrisons only consume wheat left after population', async () => {
    using database = await prepareTestDatabase();

    const villages = database.selectObjects({
      sql: `
        SELECT tile_id, x, y
        FROM villages
        JOIN tiles ON tiles.id = villages.tile_id
        WHERE player_id <> $player
      `,
      bind: { $player: PLAYER_ID },
      schema: z.object({ tile_id: z.number(), x: z.number(), y: z.number() }),
    });

    let defended = 0;

    for (const { tile_id, x, y } of villages) {
      const effects = getVillageEffects(database, tile_id, 'wheatProduction');
      const production = calculateComputedEffect(
        'wheatProduction',
        effects.filter(({ source }) => source !== 'troops'),
        tile_id,
      ).total;
      const upkeep =
        effects.find(({ source }) => source === 'troops')?.value ?? 0;

      if (upkeep > 0) {
        defended++;
      }

      const size = getVillageSize(serverMock.configuration.mapSize, x, y);

      if (size !== 'xxs') {
        expect(upkeep).toBeGreaterThanOrEqual(production * 0.85);
        expect(upkeep).toBeLessThanOrEqual(production * 0.95);
      }

      expect(upkeep).toBeLessThanOrEqual(Math.max(0, production));
    }

    expect(defended).toBeGreaterThan(0);
  });

  test('unoccupied oasis tiles have troops', async () => {
    using database = await prepareTestDatabase();

    const withoutTroops = database.selectValue({
      sql: `
        WITH unoccupied_oases AS (
          SELECT tile_id
          FROM oasis
          GROUP BY tile_id
          HAVING MAX(village_id) IS NULL
        )
        SELECT COUNT(*)
        FROM unoccupied_oases u
        LEFT JOIN troops tr ON tr.tile_id = u.tile_id
        WHERE tr.tile_id IS NULL;
      `,
      schema: z.number(),
    });

    expect(withoutTroops).toBe(0);
  });

  test('unoccupied oasis tiles only have nature troops', async () => {
    using database = await prepareTestDatabase();

    const natureUnitIds = natureUnits.map(({ id }) => id);

    const invalid = database.selectValue({
      sql: `
        WITH unoccupied_oases AS (
          SELECT tile_id
          FROM oasis
          GROUP BY tile_id
          HAVING MAX(village_id) IS NULL
        )
        SELECT COUNT(*)
        FROM troops tr
        JOIN unoccupied_oases u ON u.tile_id = tr.tile_id
        JOIN unit_ids ui ON ui.id = tr.unit_id
        WHERE
          ui.unit NOT IN (SELECT value FROM JSON_EACH($nature_unit_ids));
      `,
      bind: { $nature_unit_ids: JSON.stringify(natureUnitIds) },
      schema: z.number(),
    });

    expect(invalid).toBe(0);
  });
});
