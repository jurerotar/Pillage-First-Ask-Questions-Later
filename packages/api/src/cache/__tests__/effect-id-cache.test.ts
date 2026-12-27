import { expect, test } from 'vitest';
import {
  getTestVillage,
  prepareTestDatabase,
} from '@pillage-first/api/testing';
import { calculateResourceSiteResourcesAt } from '../../utils/resource-site';
import { getEffectIds } from '../effect-id-cache';

test('increasing wood production immediately raises hourly output', async () => {
  using database = await prepareTestDatabase();
  const { tileId } = getTestVillage(database);
  const now = Date.now();

  const before = calculateResourceSiteResourcesAt(database, tileId, now);

  database.transaction((tx) => {
    tx.exec({
      sql: `UPDATE effects SET value = value + 100
            WHERE tile_id = $tile AND effect_id = $effect`,
      bind: { $tile: tileId, $effect: getEffectIds(tx).woodProduction },
    });
    const after = calculateResourceSiteResourcesAt(tx, tileId, now);
    expect(after.hourlyProduction.wood).toBeGreaterThan(
      before.hourlyProduction.wood,
    );
  });
});

test('resource production is independent of the effect IDs assigned to each world', async () => {
  using first = await prepareTestDatabase();
  using second = await prepareTestDatabase();

  second.execMulti({
    sql: `
    CREATE TEMP TABLE effect_ids AS SELECT id + 1000 AS id, effect FROM main.effect_ids;
    CREATE TEMP VIEW effects AS
      SELECT id, effect_id + 1000 AS effect_id, value, type_id, scope_id, source_id, tile_id, source_specifier
      FROM main.effects;
  `,
  });

  const { tileId } = getTestVillage(first);
  const now = Date.now();
  expect(calculateResourceSiteResourcesAt(second, tileId, now)).toEqual(
    calculateResourceSiteResourcesAt(first, tileId, now),
  );
});
